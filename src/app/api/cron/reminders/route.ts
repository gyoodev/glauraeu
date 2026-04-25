import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebaseAdmin';
import { sendEmail } from '@/lib/email-service';
import { format, addDays } from 'date-fns';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  // 1. Authorization check (simple token from env)
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  const secretToken = process.env.CRON_SECRET_TOKEN || 'fallback-secret-token';

  if (token !== secretToken) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!adminDb) {
    return NextResponse.json({ error: 'Firebase Admin not initialized' }, { status: 500 });
  }

  try {
    // 2. Identify "Tomorrow" date string
    const tomorrow = addDays(new Date(), 1);
    const tomorrowStr = format(tomorrow, 'yyyy-MM-dd'); // Bookings are stored as ISO or specific date strings

    console.log(`Checking reminders for date: ${tomorrowStr}`);

    // 3. Query bookings for tomorrow that haven't sent reminders
    const bookingsSnapshot = await adminDb.collection('bookings')
      .where('reminderSent', '!=', true)
      .where('status', 'in', ['pending', 'confirmed'])
      .get();

    const bookings = bookingsSnapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));
    
    // Filter by date (since firestore doesn't support inequality on one field and equality on another easily without index)
    // Actually, we can just filter in JS if the volume is manageable
    const tomorrowBookings = bookings.filter((b: any) => {
        try {
            const bDate = new Date(b.date);
            return format(bDate, 'yyyy-MM-dd') === tomorrowStr;
        } catch (e) { return false; }
    });

    if (tomorrowBookings.length === 0) {
      return NextResponse.json({ message: 'No bookings found for tomorrow.' });
    }

    let sentCount = 0;
    let skipCount = 0;

    for (const booking of tomorrowBookings) {
      // 4. Check if salon is Business+
      const salonSnap = await adminDb.collection('salons').doc(booking.salonId).get();
      if (!salonSnap.exists) continue;
      
      const salon = salonSnap.data();
      if (!salon?.isBusinessPlus) {
        skipCount++;
        // We still mark it as true so we don't check it again? 
        // Or leave it false in case they upgrade? 
        // Let's mark as true to prevent reprocessing.
        await adminDb.collection('bookings').doc(booking.id).update({ reminderSent: true });
        continue;
      }

      // 5. Send Email
      if (booking.clientEmail) {
        const emailContent = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 10px;">
            <h2 style="color: #6d28d9; text-align: center;">Напомняне за Вашата резервация</h2>
            <p>Здравейте, <strong>${booking.clientName}</strong>,</p>
            <p>Това е приятелско напомняне за Вашия час в <strong>${booking.salonName}</strong> утре:</p>
            
            <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px; margin: 20px 0;">
                <p style="margin: 5px 0;"><strong>Услуга:</strong> ${booking.serviceName}</p>
                ${booking.staffName ? `<p style="margin: 5px 0;"><strong>Служител:</strong> ${booking.staffName}</p>` : ''}
                <p style="margin: 5px 0;"><strong>Дата:</strong> ${new Date(booking.date).toLocaleDateString('bg-BG')}</p>
                <p style="margin: 5px 0;"><strong>Час:</strong> ${booking.time}</p>
                <p style="margin: 5px 0;"><strong>Адрес:</strong> ${booking.salonAddress || 'Вижте в профила на салона'}</p>
            </div>

            <p>Очакваме Ви! Ако се налага да промените часа си, моля свържете се със салона на телефон: ${booking.salonPhoneNumber || 'посочения в сайта'}.</p>
            
            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="font-size: 12px; color: #666; text-align: center;">Този имейл е изпратен автоматично от Glaura.</p>
          </div>
        `;

        const result = await sendEmail({
          to: booking.clientEmail,
          subject: `Напомняне: Вашият час в ${booking.salonName}`,
          html: emailContent,
        });

        if (result.success) {
          sentCount++;
          await adminDb.collection('bookings').doc(booking.id).update({ reminderSent: true });
        }
      } else {
        await adminDb.collection('bookings').doc(booking.id).update({ reminderSent: true });
      }
    }

    return NextResponse.json({ 
      message: 'Reminder processing complete.', 
      stats: { 
        found: tomorrowBookings.length, 
        sent: sentCount, 
        skippedNonPlus: skipCount 
      } 
    });

  } catch (error: any) {
    console.error('Error in reminders cron:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

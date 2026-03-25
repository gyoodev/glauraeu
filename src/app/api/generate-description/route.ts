
import { NextRequest, NextResponse } from 'next/server';
import { GenerateSalonDescriptionInputSchema } from '@/ai/schemas/generate-salon-description-schemas';
import { generateSalonDescription } from '@/ai/flows/generate-salon-description';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const rawData = await request.json();
    const parseResult = GenerateSalonDescriptionInputSchema.safeParse(rawData);

    if (!parseResult.success) {
        return NextResponse.json({ 
          success: false, 
          error: "Invalid input for description generation." 
        }, { status: 400 });
    }
    
    // Pass data directly using any to avoid ReferenceError with types in some bundlers
    const result = await generateSalonDescription(parseResult.data as any);

    if (result && 'error' in result && result.error) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      salonDescription: (result as any).salonDescription 
    }, { status: 200 });

  } catch (e: any) {
    console.error('API Route Error /api/generate-description:', e);
    return NextResponse.json({ 
      success: false, 
      error: "An unexpected error occurred." 
    }, { status: 500 });
  }
}

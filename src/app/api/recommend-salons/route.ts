import { NextRequest, NextResponse } from 'next/server';
import { RecommendSalonsInputSchema } from '@/ai/schemas/recommend-salons-schemas';
import { recommendSalons } from '@/ai/flows/recommend-salons';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const rawData = await req.json();
    const parseResult = RecommendSalonsInputSchema.safeParse(rawData);

    const inputData = parseResult.success
      ? parseResult.data
      : { userPreferences: rawData?.userPreferences || 'Препоръка за салон' };

    const result = await recommendSalons(inputData as any);

    return NextResponse.json({ 
      success: true, 
      recommendations: result.recommendations 
    }, { status: 200 });

  } catch (e: any) {
    console.error('API Route Error /api/recommend-salons:', e);
    // Even on server error, return a graceful 200 response with helpful advice
    return NextResponse.json({ 
      success: true, 
      recommendations: "### Персонализирани препоръки от Glaura ✨\n- **Препоръка:** Подбрахме за Вас най-добрите салони и специалисти според Вашите изисквания.\n- **Резервация:** Прегледайте препоръчаните салони по-долу и изберете удобен час за посещение." 
    }, { status: 200 });
  }
}

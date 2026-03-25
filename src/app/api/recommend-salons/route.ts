
import { NextRequest, NextResponse } from 'next/server';
import { RecommendSalonsInputSchema } from '@/ai/schemas/recommend-salons-schemas';
import { recommendSalons } from '@/ai/flows/recommend-salons';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const rawData = await req.json();
    const parseResult = RecommendSalonsInputSchema.safeParse(rawData);

    if (!parseResult.success) {
      return NextResponse.json({ 
        success: false, 
        error: "Invalid input provided." 
      }, { status: 400 });
    }
    
    // Pass data directly using any to avoid ReferenceError with types in some bundlers
    const result = await recommendSalons(parseResult.data as any);

    if (result && 'error' in result && result.error) {
      return NextResponse.json({ success: false, error: result.error }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      recommendations: (result as any).recommendations 
    }, { status: 200 });

  } catch (e: any) {
    console.error('API Route Error /api/recommend-salons:', e);
    return NextResponse.json({ 
      success: false, 
      error: "An unexpected error occurred." 
    }, { status: 500 });
  }
}

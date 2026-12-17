
import { getAIInsightsAction } from '@/lib/actions';
import { NextResponse } from 'next/server';

// Gemini can take 25 s or more when it is busy and the request is retried.
export const maxDuration = 60;

export async function POST() {
  try {
    const result = await getAIInsightsAction();
    return NextResponse.json(result);
  } catch (error) {
    console.error('API route error for AI insights:', error);
    return NextResponse.json({ error: 'An internal server error occurred.' }, { status: 500 });
  }
}

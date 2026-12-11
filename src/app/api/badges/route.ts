import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { BadgeModel } from '@/lib/models/schemas';
import { cached, PUBLIC_CACHE_HEADERS } from '@/lib/memo-cache';

export async function GET() {
  try {
    const badges = await cached('badges', 10 * 60_000, async () => {
      await connectToDatabase();
      const docs = await BadgeModel.find({}).lean();
      return docs.map((badge) => ({
        id: badge.id || badge._id.toString(),
        title: badge.title,
        description: badge.description,
        icon: badge.icon,
        unlockedIcon: badge.unlockedIcon,
        rarity: badge.rarity,
      }));
    });
    return NextResponse.json(badges, { headers: PUBLIC_CACHE_HEADERS });
  } catch (error) {
    console.error('Error fetching badges:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

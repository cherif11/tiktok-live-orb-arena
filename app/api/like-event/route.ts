import { broadcastLiveLike, type LiveLikeEvent } from '@/lib/tiktok/gift-hub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/like-event — ingest one real TikTok tap/like from the phone
 * connector (tiktok-live-connector 'like' event, throttled to one per
 * user per 2s in the connector). Broadcasts it to every
 * /api/gift-stream subscriber so the game page can show the tapper's
 * profile as an orb.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const p = (body ?? {}) as Record<string, unknown>;
  const senderName =
    typeof p.senderName === 'string' && p.senderName
      ? p.senderName
      : typeof p.username === 'string'
        ? p.username
        : typeof p.uniqueId === 'string'
          ? p.uniqueId
          : '';

  if (!senderName) {
    return Response.json(
      { error: 'Invalid LikeEvent payload. Expected senderName.' },
      { status: 400 },
    );
  }

  const event: LiveLikeEvent = {
    type: 'like',
    senderName,
    senderAvatarUrl:
      typeof p.senderAvatarUrl === 'string'
        ? p.senderAvatarUrl
        : typeof p.profilePictureUrl === 'string'
          ? p.profilePictureUrl
          : undefined,
    likeCount: Math.max(1, Number(p.likeCount ?? 1) || 1),
    timestamp: Date.now(),
  };

  const deliveredTo = broadcastLiveLike(event);
  return Response.json({ ok: true, deliveredTo, event });
}

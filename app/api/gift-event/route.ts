import { broadcastLiveGift, type LiveGiftEvent } from '@/lib/tiktok/gift-hub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/gift-event — ingest one real TikTok gift from the phone
 * connector (tiktok-live-connector 2.5.0, same payload shape as Chronicle:
 * giftName, giftId, quantity, senderName, senderAvatarUrl, giftValue).
 * Broadcasts it to every /api/gift-stream subscriber.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const p = (body ?? {}) as Record<string, unknown>;
  const giftName =
    typeof p.giftName === 'string' && p.giftName
      ? p.giftName
      : typeof p.giftId === 'string'
        ? p.giftId
        : '';
  const senderName =
    typeof p.senderName === 'string' && p.senderName
      ? p.senderName
      : typeof p.username === 'string'
        ? p.username
        : typeof p.uniqueId === 'string'
          ? p.uniqueId
          : '';

  if (!giftName || !senderName) {
    return Response.json(
      { error: 'Invalid GiftEvent payload. Expected giftName/giftId and senderName.' },
      { status: 400 },
    );
  }

  const event: LiveGiftEvent = {
    giftName,
    giftId: String(p.giftId ?? giftName),
    quantity: Math.max(1, Number(p.quantity ?? p.repeatCount ?? 1) || 1),
    senderName,
    senderAvatarUrl:
      typeof p.senderAvatarUrl === 'string'
        ? p.senderAvatarUrl
        : typeof p.profilePictureUrl === 'string'
          ? p.profilePictureUrl
          : undefined,
    giftValue:
      typeof p.giftValue === 'number'
        ? p.giftValue
        : typeof p.diamondCount === 'number'
          ? p.diamondCount
          : undefined,
    timestamp: Date.now(),
  };

  const deliveredTo = broadcastLiveGift(event);
  return Response.json({ ok: true, deliveredTo, event });
}

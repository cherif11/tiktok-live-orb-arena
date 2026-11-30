/**
 * Live gift hub (server-side only).
 *
 * Single-process pub/sub: POST /api/gift-event broadcasts one SSE frame to
 * every GET /api/gift-stream subscriber. Same pattern as Chronicle Scroll
 * Live's server.ts — the phone connector POSTs here, browsers listen here.
 * Works because the Render web service runs a single Node instance.
 */

export interface LiveGiftEvent {
  giftName: string;
  giftId: string;
  quantity: number;
  senderName: string;
  senderAvatarUrl?: string;
  giftValue?: number;
  timestamp: number;
}

type Listener = (frame: string) => void;

const listeners = new Set<Listener>();

export function subscribeLiveGifts(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function broadcastLiveGift(event: LiveGiftEvent): number {
  const frame = `data: ${JSON.stringify(event)}\n\n`;
  for (const fn of listeners) {
    try {
      fn(frame);
    } catch {
      // A dead subscriber must not break delivery to the rest.
    }
  }
  return listeners.size;
}

export function liveGiftClientCount(): number {
  return listeners.size;
}

import { subscribeLiveGifts } from '@/lib/tiktok/gift-hub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/gift-stream — Server-Sent Events feed of real TikTok gifts.
 * The game page auto-connects on load (see TikTokOrbGame).
 * The phone connector POSTs gifts to /api/gift-event, which fans out here.
 */
export async function GET() {
  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let unsubscribe: (() => void) | undefined;

  const stream = new ReadableStream({
    start(controller) {
      const send = (frame: string) => {
        try {
          controller.enqueue(encoder.encode(frame));
        } catch {
          // Client already gone.
        }
      };
      unsubscribe = subscribeLiveGifts(send);
      send(`event: connected\ndata: ${JSON.stringify({ status: 'ready' })}\n\n`);
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          // Client already gone.
        }
      }, 25000);
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}

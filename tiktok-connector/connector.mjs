// TikTok Live -> TikTok LIVE Orb Arena connector (v2)
// Uses tiktok-live-connector 2.x (TikTokLiveConnection) + Euler sign API.
// Same connector as Chronicle Scroll Live, only the GAME_URL changed.
// Env vars (all optional):
//   TIKTOK_USERNAME (default lemoon091)
//   GAME_URL (default https://tiktok-live-orb-arena.onrender.com)
//   EULER_API_KEY (free key from https://www.eulerstream.com — only needed
//   if anonymous signing is blocked from your network; without it the
//   connector tries anonymous signing first)
//
// Phone use (already running as a root daemon): change GAME_URL in the
// connector on the phone to the Orb Arena URL, restart it, and gifts
// from @lemoon091's live will grow orbs in the arena.

import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';

const TIKTOK_USERNAME = process.env['TIKTOK_USERNAME'] || 'lemoon091';
const GAME_URL = process.env['GAME_URL'] || 'https://tiktok-live-orb-arena.onrender.com';
const EULER_API_KEY = process.env['EULER_API_KEY'] || undefined;

const GIFT_NAMES = { '5655': 'Rose' };

const tiktok = new TikTokLiveConnection(TIKTOK_USERNAME, {
  ...(EULER_API_KEY ? { signApiKey: EULER_API_KEY } : {}),
});

let connected = false;
let retryTimer = null;

function scheduleRetry() {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connectWithRetry();
  }, 30000);
}

async function connectWithRetry() {
  if (connected) return;
  try {
    await tiktok.connect();
    connected = true;
    console.log(`Connected to @${TIKTOK_USERNAME} live. Waiting for gifts...`);
  } catch (err) {
    console.log(`Not live yet (@${TIKTOK_USERNAME}): ${err.message} — retrying in 30s...`);
    scheduleRetry();
  }
}

tiktok.on(ControlEvent.CONNECTED, () => {
  connected = true;
  console.log(`Connected to @${TIKTOK_USERNAME} live. Waiting for gifts...`);
});

tiktok.on(ControlEvent.DISCONNECTED, () => {
  connected = false;
  console.log('Disconnected from TikTok Live — retrying in 30s...');
  scheduleRetry();
});

tiktok.on(ControlEvent.ERROR, (err) => {
  console.log('Connector error:', err?.message || err);
});

tiktok.on(WebcastEvent.GIFT, async (data) => {
  // Skip incomplete repeated gifts, only send the final one
  const giftType = data.giftDetails?.giftType ?? data.gift?.type;
  if (giftType === 1 && !data.repeatEnd) return;

  const avatarUrl =
    data.user?.avatarThumb?.urlList?.[0] ||
    data.user?.avatarMedium?.urlList?.[0] ||
    data.user?.avatarLarge?.urlList?.[0] ||
    undefined;

  const event = {
    giftName: data.giftDetails?.giftName || data.gift?.name || GIFT_NAMES[String(data.giftId)] || String(data.giftId),
    giftId: String(data.giftId),
    quantity: data.repeatCount || 1,
    senderName: data.user?.nickname || data.user?.uniqueId || 'Someone',
    senderAvatarUrl: avatarUrl,
    giftValue: data.giftDetails?.diamondCount || data.gift?.diamondCount || 1,
  };

  console.log(`Gift: ${event.senderName} sent ${event.giftName} x${event.quantity}`);

  try {
    const res = await fetch(`${GAME_URL}/api/gift-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
    });
    if (!res.ok) console.error('Game rejected the gift:', res.status);
  } catch (err) {
    console.error('Cannot reach the game at', GAME_URL, '-', err.message);
  }
});

// Likes (taps): show the tapper's profile in the arena.
// Throttled to one event per user per 2s so a tapping frenzy can't
// flood the game server. Fire-and-forget: a failed POST must never
// block the gift path. String event name on purpose ('like' is what
// the library emits; the WebcastEvent.LIKE member is unverified).
const lastLikeAt = new Map();
tiktok.on('like', (data) => {
  const userKey = data.user?.uniqueId || data.user?.nickname || String(data.userId || '');
  if (!userKey) return;
  const now = Date.now();
  if (now - (lastLikeAt.get(userKey) || 0) < 2000) return;
  lastLikeAt.set(userKey, now);

  const avatarUrl =
    data.user?.avatarThumb?.urlList?.[0] ||
    data.user?.avatarMedium?.urlList?.[0] ||
    data.user?.avatarLarge?.urlList?.[0] ||
    undefined;

  const event = {
    senderName: data.user?.nickname || data.user?.uniqueId || 'Someone',
    senderAvatarUrl: avatarUrl,
    likeCount: data.likeCount || 1,
  };

  fetch(`${GAME_URL}/api/like-event`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
  })
    .then((res) => {
      if (!res.ok) console.error('Game rejected the like:', res.status);
    })
    .catch((err) => {
      console.error('Cannot reach the game at', GAME_URL, '-', err.message);
    });
});

connectWithRetry();

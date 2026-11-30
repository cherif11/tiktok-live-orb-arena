# TikTok LIVE Orb Arena

9:16 TikTok LIVE orb battle game (Next.js 15 + HTML5 Canvas). Three teams
(Red / Cyan / Gold); a gift grows the sender's orb, adds score, and big
gifts grant spikes / shield / halo. Replaces Chronicle Scroll Live, which
kept getting TikTok gift-solicitation restrictions.

Live URL (Render): https://tiktok-live-orb-arena.onrender.com

## How real gifts reach the game

Same pattern as Chronicle Scroll Live:

1. The game page auto-connects on load to `GET /api/gift-stream` (SSE).
   When the stream opens, the built-in gift simulator stops, so only real
   gifts move the arena.
2. The phone connector (`tiktok-connector/connector.mjs`,
   tiktok-live-connector 2.5.0, account `@lemoon091`) listens to the live
   and POSTs each gift to `POST /api/gift-event`, which fans out over SSE.
3. The connector on the phone only needs its `GAME_URL` pointed at this
   game's URL (it currently points at the Chronicle URL).

No gift-asking text is shown anywhere in the game: the simulator's
sample comments were stripped of "send a rose" lines. The game still
rewards gifts with size/score (that is the game itself), so the
restriction risk is lower, not zero — if TikTok restricts again, the
next step is decoupling gifts from points entirely.

## Run locally

```bash
npm install
npm run dev      # http://localhost:3000
```

Press `D` (or the corner button) for the developer panel: simulator
toggle, teams, gift values, players, test gifts, WebSocket bridge.

## Test the live feed without TikTok

```bash
# In one terminal, with the game running:
curl -N http://localhost:3000/api/gift-stream
# In another:
curl -X POST http://localhost:3000/api/gift-event \
  -H 'Content-Type: application/json' \
  -d '{"giftName":"Rose","giftId":"5655","quantity":1,"senderName":"TestUser"}'
```

The orb for TestUser should grow on the page.

## Deploy (Render)

Repo: `cherif11/tiktok-live-orb-arena`. `render.yaml` defines the free web
service (`npm install && npm run build` / `npm start`). No secrets needed;
no Gemini key is used at runtime (the `@google/genai` dependency is an
unused AI Studio template leftover).

## Switch the phone connector to this game

On the phone, in `~/conn-phone/connector.mjs`, change the `GAME_URL`
default from `https://chronicle-scroll-live.onrender.com` to
`https://tiktok-live-orb-arena.onrender.com`, then restart the connector.

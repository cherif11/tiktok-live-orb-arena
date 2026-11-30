'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import DeveloperPanel from '@/components/DeveloperPanel';
import { DEFAULT_GIFTS, DEFAULT_TEAMS, WORLD_CONFIG } from '@/config/gameConfig';
import { GameEngine } from '@/lib/game/GameEngine';
import { soundFX } from '@/lib/game/SoundFX';
import { TikTokLiveAdapter } from '@/lib/tiktok/TikTokLiveAdapter';
import {
  EngineSnapshot,
  GameSettings,
  GiftConfig,
  PlayerOrb,
  TeamConfig,
  TikTokAdapterMode,
} from '@/types/game';

const INITIAL_SETTINGS: GameSettings = {
  gameSpeed: 1.0,
  targetOrbCount: WORLD_CONFIG.defaultTargetOrbs,
  autoDemoEnabled: true,
  cameraAutoFollow: true,
  soundEnabled: true,
  paused: false,
};

// TikTok gift names (from the phone connector) -> Orb Arena gift ids.
// Unknown gifts fall back to a Rose so a real gift is never dropped.
const GIFT_NAME_TO_ID: Record<string, string> = {
  rose: 'rose',
  tiktok: 'tiktok',
  'finger heart': 'finger_heart',
  perfume: 'perfume',
  doughnut: 'doughnut',
  donut: 'doughnut',
  galaxy: 'galaxy',
  lion: 'lion',
};

function mapLiveGiftToId(giftName: string, giftId: string): string {
  const byName = GIFT_NAME_TO_ID[giftName.trim().toLowerCase()];
  if (byName) return byName;
  const known = ['rose', 'tiktok', 'finger_heart', 'perfume', 'doughnut', 'galaxy', 'lion'];
  const byId = giftId.trim().toLowerCase();
  if (known.includes(byId)) return byId;
  return 'rose';
}

export default function TikTokOrbGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const adapterRef = useRef<TikTokLiveAdapter | null>(null);

  const [teams, setTeams] = useState<TeamConfig[]>(DEFAULT_TEAMS);
  const [gifts, setGifts] = useState<GiftConfig[]>(DEFAULT_GIFTS);
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);

  const [snapshot, setSnapshot] = useState<EngineSnapshot>({
    playerCount: WORLD_CONFIG.defaultTargetOrbs,
    teamStandings: [],
    topPlayers: [],
    fps: 60,
  });

  const [devOpen, setDevOpen] = useState(false);
  const [devPlayers, setDevPlayers] = useState<PlayerOrb[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [wsUrl, setWsUrl] = useState('ws://localhost:8081');
  const [adapterStatus, setAdapterStatus] = useState<{
    mode: TikTokAdapterMode;
    connected: boolean;
    label: string;
  }>({
    mode: 'simulator',
    connected: true,
    label: 'Live Simulation Active',
  });

  const teamsRef = useRef(teams);
  const giftsRef = useRef(gifts);
  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);
  useEffect(() => {
    giftsRef.current = gifts;
  }, [gifts]);

  // Pointer drag state for panning the canvas camera
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  // Initialize GameEngine + TikTokLiveAdapter once
  useEffect(() => {
    const engine = new GameEngine(DEFAULT_TEAMS, DEFAULT_GIFTS, INITIAL_SETTINGS, (snap) => {
      setSnapshot(snap);
    });
    engineRef.current = engine;

    if (canvasRef.current) {
      engine.attachCanvas(canvasRef.current);
    }
    engine.start();

    const adapter = new TikTokLiveAdapter();
    adapterRef.current = adapter;

    adapter.configureProviders({
      getGifts: () => giftsRef.current,
      getTeams: () => teamsRef.current,
      getRoster: () => engine.getRosterForSimulator(),
    });

    const unsubGift = adapter.on('gift', (payload) => {
      engine.handleGift(payload);
    });

    const unsubJoin = adapter.on('join', (payload) => {
      engine.upsertPlayer({
        userId: payload.userId,
        username: payload.username,
        profilePicture: payload.profilePicture,
        teamId: payload.teamId,
        initialScore: 1,
      });
    });

    const unsubStatus = adapter.on('status', (status) => {
      setAdapterStatus(status);
    });

    if (INITIAL_SETTINGS.autoDemoEnabled) {
      adapter.startSimulator();
    }

    const handleResize = () => {
      engine.resizeCanvas();
    };
    window.addEventListener('resize', handleResize);

    // Browsers suspend audio until the first tap — unlock on any pointer
    // press so teeth-clash and gift sounds can play during the live.
    // One test clack on the very first tap proves the audio path works.
    let audioUnlocked = false;
    const unlockAudio = () => {
      soundFX.unlock();
      if (!audioUnlocked) {
        audioUnlocked = true;
        soundFX.playCollisionSound();
      }
    };
    window.addEventListener('pointerdown', unlockAudio);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointerdown', unlockAudio);
      unsubGift();
      unsubJoin();
      unsubStatus();
      adapter.destroy();
      engine.stop();
    };
  }, []);

  // Real TikTok gifts over SSE (/api/gift-stream) — same pattern as
  // Chronicle Scroll Live: the phone connector POSTs gifts to
  // /api/gift-event and this page receives them live. When the stream
  // opens, the simulator stops so live gifts are the only ones.
  // (Re-enable the simulator from the developer panel with the D key
  // when testing without a live.)
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/gift-stream');
    es.onopen = () => {
      adapterRef.current?.stopSimulator();
      setAdapterStatus({ mode: 'websocket', connected: true, label: 'Live SSE Connected' });
    };
    es.onmessage = (msg) => {
      try {
        const data = JSON.parse(msg.data) as {
          giftName?: string;
          giftId?: string;
          senderName?: string;
          senderAvatarUrl?: string;
          quantity?: number;
        };
        if (!data || !data.giftName || !data.senderName) return;
        adapterRef.current?.emitGift({
          userId: `tt_${data.senderName}`,
          username: data.senderName,
          profilePicture: data.senderAvatarUrl,
          giftId: mapLiveGiftToId(data.giftName, data.giftId ?? ''),
          giftName: data.giftName,
          repeatCount: Math.max(1, Number(data.quantity) || 1),
        });
      } catch {
        // Ignore heartbeat / non-JSON frames.
      }
    };
    es.onerror = () => {
      // EventSource retries automatically.
    };
    return () => {
      es.close();
    };
  }, []);

  // Keep Dev Panel player roster synced when open
  useEffect(() => {
    if (!devOpen) return;
    const sync = () => {
      if (engineRef.current) {
        setDevPlayers(engineRef.current.getAllPlayers());
      }
    };
    sync();
    const id = setInterval(sync, 400);
    return () => clearInterval(id);
  }, [devOpen]);

  // Keyboard shortcut (D) to toggle hidden developer panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isInput) return;

      if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setDevOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(next);
      if (partial.autoDemoEnabled !== undefined && adapterRef.current) {
        if (partial.autoDemoEnabled) {
          adapterRef.current.startSimulator();
        } else {
          adapterRef.current.stopSimulator();
        }
      }
      return next;
    });
  }, []);

  const handleUpdateTeam = useCallback((teamId: string, patch: Partial<TeamConfig>) => {
    setTeams((prev) => {
      const next = prev.map((t) => (t.id === teamId ? { ...t, ...patch } : t));
      engineRef.current?.setTeams(next);
      return next;
    });
  }, []);

  const handleUpdateGift = useCallback((giftId: string, patch: Partial<GiftConfig>) => {
    setGifts((prev) => {
      const next = prev.map((g) => (g.id === giftId ? { ...g, ...patch } : g));
      engineRef.current?.setGifts(next);
      return next;
    });
  }, []);

  const handleAddPlayer = useCallback(
    (params: { username: string; teamId: string; initialScore: number; profilePicture?: string }) => {
      const cleanId = `custom_${params.username.toLowerCase().replace(/[^a-z0-9_]/g, '')}_${Date.now()}`;
      const orb = engineRef.current?.upsertPlayer({
        userId: cleanId,
        username: params.username,
        teamId: params.teamId,
        initialScore: params.initialScore,
        profilePicture: params.profilePicture,
        isBot: false,
      });
      if (orb) {
        setSelectedPlayerId(orb.userId);
        setDevPlayers(engineRef.current?.getAllPlayers() || []);
      }
    },
    []
  );

  const handleRemovePlayer = useCallback((userId: string) => {
    engineRef.current?.removePlayer(userId);
    setDevPlayers(engineRef.current?.getAllPlayers() || []);
  }, []);

  const handleSendTestGift = useCallback((userId: string, giftId: string, repeatCount: number) => {
    const player = engineRef.current?.getAllPlayers().find((p) => p.userId === userId);
    if (!player) return;
    adapterRef.current?.emitGift({
      userId: player.userId,
      username: player.username,
      profilePicture: player.profilePicture,
      giftId,
      repeatCount,
      teamId: player.team,
    });
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.hypot(e.clientX - dragRef.current.startX, e.clientY - dragRef.current.startY) > 4) {
      dragRef.current.moved = true;
    }
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    engineRef.current?.panCamera(dx, dy);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active) return;
    const wasTap = !dragRef.current.moved;
    dragRef.current.active = false;

    if (wasTap && canvasRef.current && engineRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const hit = engineRef.current.findOrbAtScreenPoint(
        e.clientX - rect.left,
        e.clientY - rect.top
      );
      if (hit) {
        setSelectedPlayerId(hit.userId);
        // Tapping an orb grants a reward pulse (increasing size & spin speed)
        adapterRef.current?.emitGift({
          userId: hit.userId,
          username: hit.username,
          profilePicture: hit.profilePicture,
          giftId: 'rose',
          repeatCount: 1,
          teamId: hit.team,
        });
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    engineRef.current?.zoomCamera(factor);
  };

  return (
    <main className="relative flex h-dvh w-screen items-center justify-center bg-[#050507] overflow-hidden">
      {/* Pure 9:16 Game Canvas without LIVE UI Overlay */}
      <div className="relative h-dvh w-full sm:h-[min(96dvh,940px)] sm:w-auto sm:aspect-[9/16] bg-black sm:rounded-[28px] overflow-hidden sm:ring-1 sm:ring-white/12 sm:shadow-[0_24px_90px_rgba(0,0,0,0.9)]">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={() => engineRef.current?.resetCameraView()}
          onWheel={handleWheel}
          className="block h-full w-full touch-none cursor-grab active:cursor-grabbing"
        />
      </div>

      {/* Sound on/off (teeth-clash + gift sounds) — bottom-left, always visible */}
      <button
        type="button"
        onClick={() => {
          const next = !settings.soundEnabled;
          handleUpdateSettings({ soundEnabled: next });
          if (next) {
            soundFX.unlock();
            // Audible proof the sound works: one teeth-clack right away.
            // (Browsers block all page audio until the first tap, so the
            // tap on this button is also what unlocks it.)
            soundFX.playCollisionSound();
          }
        }}
        title={settings.soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
        aria-label={settings.soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
        className="fixed bottom-3 left-3 z-40 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-zinc-900/80 hover:bg-zinc-800 text-white/60 hover:text-white border border-white/10 backdrop-blur-md transition-colors opacity-45 hover:opacity-100"
      >
        {settings.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>

      {/* Discreet Hidden Developer Panel Trigger (Press D or click corner trigger) */}
      <button
        type="button"
        onClick={() => setDevOpen((v) => !v)}
        title="لوحة المطور (D)"
        aria-label="فتح لوحة المطور"
        className="fixed bottom-3 right-3 z-40 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-zinc-900/80 hover:bg-zinc-800 text-white/60 hover:text-white border border-white/10 backdrop-blur-md transition-colors opacity-45 hover:opacity-100"
      >
        <SlidersHorizontal className="h-4 w-4" />
      </button>

      {/* Hidden Developer Control Panel */}
      <DeveloperPanel
        isOpen={devOpen}
        onClose={() => setDevOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onResetArena={() => engineRef.current?.resetArena()}
        players={devPlayers}
        selectedPlayerId={selectedPlayerId}
        onSelectPlayerId={setSelectedPlayerId}
        teams={teams}
        onUpdateTeam={handleUpdateTeam}
        gifts={gifts}
        onUpdateGift={handleUpdateGift}
        onAddPlayer={handleAddPlayer}
        onRemovePlayer={handleRemovePlayer}
        onSendTestGift={handleSendTestGift}
        onBoostPlayer={(id, amount) => engineRef.current?.boostPlayer(id, amount)}
        onToggleShield={(id) => engineRef.current?.togglePlayerShield(id)}
        onToggleSpikes={(id) => engineRef.current?.togglePlayerSpikes(id)}
        onToggleHalo={(id) => engineRef.current?.togglePlayerHalo(id)}
        adapterStatus={adapterStatus}
        wsUrl={wsUrl}
        onChangeWsUrl={setWsUrl}
        onConnectWs={() => adapterRef.current?.connectWebSocket(wsUrl)}
        onUseSimulator={() => adapterRef.current?.startSimulator()}
        fps={snapshot.fps}
      />
    </main>
  );
}

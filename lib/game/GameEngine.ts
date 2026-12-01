import { AVATAR_ALBUM, AvatarParticipant } from '@/config/avatarAlbum';
import { SAMPLE_USERNAMES, WORLD_CONFIG } from '@/config/gameConfig';
import { AvatarCache } from '@/lib/game/AvatarCache';
import { soundFX } from '@/lib/game/SoundFX';
import { SpatialGrid } from '@/lib/game/SpatialGrid';
import { SimulatorPlayerSeed } from '@/lib/tiktok/TikTokLiveAdapter';
import {
  BurstRing,
  EngineSnapshot,
  FloatingScoreText,
  GameSettings,
  GiftConfig,
  PlayerOrb,
  TeamConfig,
  TeamStanding,
  TikTokGiftPayload,
  TikTokLikePayload,
} from '@/types/game';

export function formatOrbScore(score: number): string {
  if (score >= 1_000_000) {
    const m = score / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (score >= 1000) {
    const k = score / 1000;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  if (score >= 10) {
    return Math.round(score).toString();
  }
  if (Math.abs(score - Math.round(score)) < 0.01) {
    return Math.round(score).toString();
  }
  return score.toFixed(2);
}

export function formatDeltaScore(delta: number): string {
  if (delta >= 1000) {
    return `+${(delta / 1000).toFixed(1)}K`;
  }
  if (Number.isInteger(delta) || delta >= 10) {
    return `+${Math.round(delta)}`;
  }
  return `+${delta.toFixed(2)}`;
}

function massToRadius(mass: number): number {
  // Power curve tuned so 1..4500 mass produces crisp 14px..142px circles
  const clamped = Math.max(1, mass);
  const r = 11.5 + Math.pow(clamped, 0.365) * 5.95;
  return Math.min(WORLD_CONFIG.maxRadius, Math.max(WORLD_CONFIG.minRadius, r));
}

function scoreToInitialMass(score: number): number {
  return Math.max(1, score);
}

export class GameEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private lastTime = 0;

  private playersMap = new Map<string, PlayerOrb>();
  private playersList: PlayerOrb[] = [];
  private popups: FloatingScoreText[] = [];
  private burstRings: BurstRing[] = [];
  private spatialGrid: SpatialGrid;
  private neighborScratch: number[] = [];
  private avatarCache = new AvatarCache();

  private teams: TeamConfig[] = [];
  private teamMap = new Map<string, TeamConfig>();
  private teamWins = new Map<string, number>();
  private gifts: GiftConfig[] = [];
  private giftMap = new Map<string, GiftConfig>();
  private settings: GameSettings;

  // Camera state in world coordinates
  private cam = {
    x: WORLD_CONFIG.width / 2,
    y: WORLD_CONFIG.height / 2,
    zoom: 1,
    targetX: WORLD_CONFIG.width / 2,
    targetY: WORLD_CONFIG.height / 2,
    targetZoom: 1,
    manualOffsetX: 0,
    manualOffsetY: 0,
    manualZoomMult: 1,
  };

  private focusPoint: { x: number; y: number; until: number } | null = null;
  private fpsAccumulator = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private lastSnapshotTime = 0;
  private onSnapshot: ((snapshot: EngineSnapshot) => void) | null = null;
  private botIdCounter = 0;
  // Shuffled deck of Chronicle album avatars: each bot draws the next
  // card, no repeats until all 74 have been used, then it reshuffles.
  private avatarDeck: number[] = [];

  // Draw the next album participant (name + real photo) for a bot orb.
  private drawAlbumAvatar(): AvatarParticipant | null {
    if (AVATAR_ALBUM.length === 0) return null;
    if (this.avatarDeck.length === 0) {
      this.avatarDeck = AVATAR_ALBUM.map((_, i) => i);
      for (let i = this.avatarDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.avatarDeck[i], this.avatarDeck[j]] = [this.avatarDeck[j], this.avatarDeck[i]];
      }
    }
    const idx = this.avatarDeck.pop();
    return idx === undefined ? null : AVATAR_ALBUM[idx];
  }

  constructor(
    initialTeams: TeamConfig[],
    initialGifts: GiftConfig[],
    initialSettings: GameSettings,
    onSnapshot?: (snapshot: EngineSnapshot) => void
  ) {
    this.spatialGrid = new SpatialGrid(
      WORLD_CONFIG.width,
      WORLD_CONFIG.height,
      WORLD_CONFIG.gridCellSize
    );
    this.settings = { ...initialSettings };
    this.onSnapshot = onSnapshot ?? null;
    this.setTeams(initialTeams);
    this.setGifts(initialGifts);
    this.seedInitialArena(initialSettings.targetOrbCount);
  }

  public setTeams(teams: TeamConfig[]): void {
    this.teams = teams.map((t) => ({ ...t }));
    this.teamMap.clear();
    for (const t of this.teams) {
      this.teamMap.set(t.id, t);
      if (!this.teamWins.has(t.id)) {
        // Seed initial authentic match rounds like 10 / 7 / 5
        const idx = this.teams.indexOf(t);
        this.teamWins.set(t.id, idx === 0 ? 10 : idx === 1 ? 7 : 5);
      }
    }
  }

  public setGifts(gifts: GiftConfig[]): void {
    this.gifts = gifts.map((g) => ({ ...g }));
    this.giftMap.clear();
    for (const g of this.gifts) {
      this.giftMap.set(g.id, g);
    }
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...partial };
    soundFX.setEnabled(this.settings.soundEnabled);
    this.reconcileOrbCount();
  }

  public attachCanvas(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.resizeCanvas();
  }

  public resizeCanvas(): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      this.fpsAccumulator += rawDt;
      this.fpsFrames++;
      if (this.fpsAccumulator >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccumulator);
        this.fpsAccumulator = 0;
        this.fpsFrames = 0;
      }

      if (!this.settings.paused) {
        this.stepPhysics(rawDt, now);
      }
      this.render(now);

      if (now - this.lastSnapshotTime >= 220) {
        this.lastSnapshotTime = now;
        this.emitSnapshot();
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resetArena(): void {
    this.playersMap.clear();
    this.playersList = [];
    this.popups = [];
    this.burstRings = [];
    this.botIdCounter = 0;
    this.cam.manualOffsetX = 0;
    this.cam.manualOffsetY = 0;
    this.cam.manualZoomMult = 1;
    this.seedInitialArena(this.settings.targetOrbCount);
    this.emitSnapshot();
  }

  public panCamera(dxScreen: number, dyScreen: number): void {
    const scale = this.getEffectiveScale();
    if (scale <= 0) return;
    this.cam.manualOffsetX -= dxScreen / scale;
    this.cam.manualOffsetY -= dyScreen / scale;
  }

  public zoomCamera(deltaFactor: number): void {
    this.cam.manualZoomMult = Math.max(0.55, Math.min(2.2, this.cam.manualZoomMult * deltaFactor));
  }

  public resetCameraView(): void {
    this.cam.manualOffsetX = 0;
    this.cam.manualOffsetY = 0;
    this.cam.manualZoomMult = 1;
  }

  public getAvatarUrl(orb: PlayerOrb): string {
    return this.avatarCache.getAvatarDataUrl(orb.avatarKey, orb.username, orb.profilePicture);
  }

  public getRosterForSimulator(): SimulatorPlayerSeed[] {
    return this.playersList.map((p) => ({
      userId: p.userId,
      username: p.username,
      profilePicture: p.profilePicture,
      teamId: p.team,
    }));
  }

  public getAllPlayers(): PlayerOrb[] {
    return [...this.playersList].sort((a, b) => b.score - a.score);
  }

  public findOrbAtScreenPoint(screenX: number, screenY: number): PlayerOrb | null {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = this.canvas.width / Math.max(1, rect.width);
    const canvasX = screenX * dpr;
    const canvasY = screenY * dpr;

    const scale = this.getEffectiveScale();
    const worldX = (canvasX - this.canvas.width / 2) / scale + this.cam.x;
    const worldY = (canvasY - this.canvas.height / 2) / scale + this.cam.y;

    for (let i = this.playersList.length - 1; i >= 0; i--) {
      const p = this.playersList[i];
      const dx = worldX - p.position.x;
      const dy = worldY - p.position.y;
      if (dx * dx + dy * dy <= p.radius * p.radius) {
        return p;
      }
    }
    return null;
  }

  /**
   * Adds a new player or returns the existing one by userId.
   * Never duplicates an existing userId.
   */
  public upsertPlayer(params: {
    userId: string;
    username: string;
    profilePicture?: string;
    teamId?: string;
    initialScore?: number;
    initialGiftCount?: number;
    isBot?: boolean;
    effects?: Partial<PlayerOrb['effects']>;
  }): PlayerOrb {
    const existing = this.playersMap.get(params.userId);
    if (existing) {
      if (params.profilePicture && params.profilePicture !== existing.profilePicture) {
        existing.profilePicture = params.profilePicture;
        this.avatarCache.getAvatarCanvas(existing.avatarKey, existing.username, existing.profilePicture);
      }
      if (params.username) existing.username = params.username;
      return existing;
    }

    const team =
      (params.teamId && this.teamMap.has(params.teamId) ? params.teamId : null) ||
      this.teams[Math.floor(Math.random() * this.teams.length)]?.id ||
      'red';

    const score = Math.max(0.5, params.initialScore ?? 1.5);
    const mass = scoreToInitialMass(score);
    const radius = massToRadius(mass);
    // ONE number is size and survival together: health mirrors mass.
    // A bigger number means a bigger orb and more survival; gifts raise
    // it, tooth clashes drain it, and at ~0 the orb dies.
    const maxHealth = Math.max(1, Math.round(mass));
    const health = maxHealth;

    // Spawn near center-ish or distributed across the arena avoiding direct center overlap
    const margin = radius + 40;
    const x = margin + Math.random() * Math.max(100, WORLD_CONFIG.width - margin * 2);
    const y = margin + Math.random() * Math.max(100, WORLD_CONFIG.height - margin * 2);
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 45;

    const avatarKey = params.userId;
    this.avatarCache.getAvatarCanvas(avatarKey, params.username, params.profilePicture);

    const giftCount = Math.max(0, params.initialGiftCount ?? 0);
    const spinSpeed = giftCount > 0 ? Math.min(22, 0.75 + giftCount * 0.55) : 0;

    const orb: PlayerOrb = {
      userId: params.userId,
      username: params.username,
      profilePicture: params.profilePicture || '',
      score,
      mass,
      targetMass: mass,
      radius,
      giftCount,
      health,
      maxHealth,
      team,
      position: { x, y },
      velocity: {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
      },
      effects: {
        spikes: params.effects?.spikes ?? true,
        spikeCount: params.effects?.spikeCount ?? 14,
        spikeAngle: Math.random() * Math.PI * 2,
        spinAngle: Math.random() * Math.PI * 2,
        spinSpeed,
        spikeStyle: params.effects?.spikeStyle ?? 'star',
        shield: params.effects?.shield ?? false,
        shieldUntil: params.effects?.shieldUntil ?? 0,
        halo: params.effects?.halo ?? false,
        haloColor: params.effects?.haloColor,
        flashType: null,
        flashTimer: 0,
        flashDuration: 0.65,
      },
      isBot: params.isBot,
      avatarKey,
      wanderAngle: angle,
      wanderTimer: Math.random() * 2,
    };

    this.playersMap.set(orb.userId, orb);
    this.playersList.push(orb);
    return orb;
  }

  public removePlayer(userId: string): boolean {
    const existing = this.playersMap.get(userId);
    if (!existing) return false;
    this.playersMap.delete(userId);
    const idx = this.playersList.indexOf(existing);
    if (idx !== -1) {
      this.playersList.splice(idx, 1);
    }
    this.emitSnapshot();
    return true;
  }

  public boostPlayer(userId: string, scoreAdd: number, massAdd?: number): PlayerOrb | null {
    const orb = this.playersMap.get(userId);
    if (!orb) return null;
    orb.score += scoreAdd;
    orb.targetMass = Math.min(8500, orb.targetMass + (massAdd ?? scoreAdd));
    orb.effects.flashType = 'green';
    orb.effects.flashDuration = 0.7;
    orb.effects.flashTimer = 0.7;

    this.spawnFloatingPopup(orb, formatDeltaScore(scoreAdd), '#4ADE80');
    this.spawnBurstRing(orb, '#4ADE80');
    this.emitSnapshot();
    return orb;
  }

  public togglePlayerShield(userId: string, durationMs = 15000): boolean {
    const orb = this.playersMap.get(userId);
    if (!orb) return false;
    if (orb.effects.shield && orb.effects.shieldUntil > performance.now()) {
      orb.effects.shield = false;
      orb.effects.shieldUntil = 0;
    } else {
      orb.effects.shield = true;
      orb.effects.shieldUntil = performance.now() + durationMs;
      this.spawnBurstRing(orb, '#38BDF8');
    }
    this.emitSnapshot();
    return orb.effects.shield;
  }

  public togglePlayerSpikes(userId: string): boolean {
    const orb = this.playersMap.get(userId);
    if (!orb) return false;
    orb.effects.spikes = !orb.effects.spikes;
    this.emitSnapshot();
    return orb.effects.spikes;
  }

  public togglePlayerHalo(userId: string): boolean {
    const orb = this.playersMap.get(userId);
    if (!orb) return false;
    orb.effects.halo = !orb.effects.halo;
    this.emitSnapshot();
    return orb.effects.halo;
  }

  /**
   * Core TikTok LIVE gift handler:
   * 1. Identifies player by userId
   * 2. Creates orb only if missing (otherwise updates existing orb)
   * 3. Increments score & targetMass smoothly
   * 4. Triggers green/red flash, burst ring, spikes/shield/halo, and +X popup
   */
  public handleGift(payload: TikTokGiftPayload): {
    orb: PlayerOrb;
    gift: GiftConfig;
    totalScoreAdded: number;
    teamColor: string;
  } {
    const repeat = Math.max(1, payload.repeatCount ?? 1);
    const gift =
      this.giftMap.get(payload.giftId) ||
      this.gifts.find((g) => g.name.toLowerCase() === (payload.giftName || '').toLowerCase()) ||
      this.gifts[0];

    const orb = this.upsertPlayer({
      userId: payload.userId,
      username: payload.username,
      profilePicture: payload.profilePicture,
      teamId: payload.teamId,
      initialScore: 1,
      isBot: false,
    });

    orb.giftCount += repeat;
    const giftBonusScale = 1 + Math.min(2.0, orb.giftCount * 0.06);
    const totalScoreAdded = gift.scoreDelta * repeat;
    const totalMassAdded = gift.massDelta * repeat * giftBonusScale;

    orb.score += totalScoreAdded;
    orb.targetMass = Math.min(9000, orb.targetMass + totalMassAdded);
    orb.effects.spinSpeed = Math.min(22, 0.75 + orb.giftCount * 0.55);
    orb.lastGiftAt = performance.now();

    const flashColor = gift.effectType === 'red' ? '#FB7185' : '#4ADE80';
    orb.effects.flashType = gift.effectType;
    orb.effects.flashDuration = gift.coins >= 100 ? 1.15 : 0.7;
    orb.effects.flashTimer = orb.effects.flashDuration;

    if (gift.grantsSpikes || true) {
      orb.effects.spikes = true;
      if (gift.id === 'galaxy' || gift.id === 'lion') {
        orb.effects.spikeStyle = 'glow';
      } else if (gift.id === 'perfume' || gift.id === 'doughnut') {
        orb.effects.spikeStyle = 'geometric';
      } else if (gift.id === 'finger_heart' || gift.id === 'tiktok') {
        orb.effects.spikeStyle = 'dots';
      } else {
        orb.effects.spikeStyle = 'star';
      }
    }
    if (gift.grantsHalo || orb.score >= 800) {
      orb.effects.halo = true;
    }
    if (gift.grantsShieldMs) {
      orb.effects.shield = true;
      orb.effects.shieldUntil = Math.max(
        orb.effects.shieldUntil,
        performance.now() + gift.grantsShieldMs
      );
    }

    // Subtle nudge toward center when gifted so action stays lively
    const cx = WORLD_CONFIG.width / 2;
    const cy = WORLD_CONFIG.height / 2;
    const dx = cx - orb.position.x;
    const dy = cy - orb.position.y;
    const dist = Math.hypot(dx, dy) || 1;
    orb.velocity.vx += (dx / dist) * 28;
    orb.velocity.vy += (dy / dist) * 28;

    if (gift.coins >= 20) {
      this.focusPoint = {
        x: orb.position.x,
        y: orb.position.y,
        until: performance.now() + 2400,
      };
    }

    this.spawnFloatingPopup(orb, formatDeltaScore(totalScoreAdded), flashColor, gift.coins >= 100 ? 1.35 : 1);
    this.spawnBurstRing(orb, flashColor, gift.coins >= 100 ? 1.8 : 1.35);
    soundFX.playGiftSound(gift.coins);

    const teamColor = this.teamMap.get(orb.team)?.color || '#FE2C55';
    return { orb, gift, totalScoreAdded, teamColor };
  }

  /**
   * TikTok tap/like handler: a tap shows the tapper's profile in the
   * arena as a small orb. Newcomers join with enough mass to survive a
   * few clashes plus a short shield so the profile is actually seen;
   * repeat taps only add a tiny boost so tapping can't farm power.
   */
  public handleLike(payload: TikTokLikePayload): PlayerOrb {
    const existing = this.playersMap.get(payload.userId);
    const orb = this.upsertPlayer({
      userId: payload.userId,
      username: payload.username,
      profilePicture: payload.profilePicture,
      initialScore: 8,
      isBot: false,
    });
    // Cap a batched like event so tapping can't farm huge mass.
    const likes = Math.min(5, Math.max(1, payload.likeCount ?? 1));
    if (!existing) {
      // Fresh profile: short shield so it isn't eaten instantly.
      orb.effects.shield = true;
      orb.effects.shieldUntil = performance.now() + 12000;
      this.spawnBurstRing(orb, '#4ADE80', 1.4);
    } else {
      orb.targetMass = Math.min(9000, orb.targetMass + 1 * likes);
      orb.score += 0.5 * likes;
    }
    // Number popup on the picture with every tap so the tapper
    // recognizes their own orb by the reacting number.
    this.spawnFloatingPopup(orb, `+${likes}`, '#FB7185', 1);
    return orb;
  }

  private spawnFloatingPopup(orb: PlayerOrb, text: string, color: string, scale = 1): void {
    if (this.popups.length > 90) {
      this.popups.shift();
    }
    this.popups.push({
      id: `${Date.now()}_${Math.random()}`,
      x: orb.position.x + (Math.random() - 0.5) * orb.radius * 0.4,
      y: orb.position.y - orb.radius - 8,
      text,
      color,
      age: 0,
      duration: 1.25,
      scale,
    });
  }

  private spawnBurstRing(orb: PlayerOrb, color: string, multiplier = 1.4): void {
    if (this.burstRings.length > 60) {
      this.burstRings.shift();
    }
    this.burstRings.push({
      id: `${Date.now()}_${Math.random()}`,
      x: orb.position.x,
      y: orb.position.y,
      startRadius: orb.radius * 0.9,
      endRadius: orb.radius * multiplier + 18,
      color,
      age: 0,
      duration: 0.55,
    });
  }

  private seedInitialArena(count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnProceduralPlayer(i, count);
    }
    // Pre-settle positions cleanly so initial frame has zero overlap
    for (let pass = 0; pass < 8; pass++) {
      this.resolveCollisions(0.016, false);
    }
  }

  private spawnProceduralPlayer(index: number, total: number): void {
    this.botIdCounter++;
    // Bots use the Chronicle avatar album (real photos + names) instead
    // of the old generated default portraits.
    const albumAvatar = this.drawAlbumAvatar();
    const baseName = albumAvatar?.name ?? SAMPLE_USERNAMES[index % SAMPLE_USERNAMES.length];
    const username = albumAvatar ? baseName : index < SAMPLE_USERNAMES.length ? baseName : `${baseName}_${this.botIdCounter}`;
    const userId = `arena_${this.botIdCounter}_${baseName}`;
    const profilePicture = albumAvatar?.avatarUrl;
    const team = this.teams[index % this.teams.length]?.id || 'red';

    // Realistic power-law size distribution matching the reference (several giant 4.5K orbs, medium cluster, hundreds of small orbs)
    let score: number;
    let spikes = false;
    let halo = false;
    let shield = false;

    if (index === 0) {
      score = 4520;
      spikes = true;
      halo = true;
    } else if (index === 1) {
      score = 3480;
      spikes = true;
      halo = true;
    } else if (index === 2) {
      score = 2190;
      halo = true;
    } else if (index < Math.max(6, Math.floor(total * 0.03))) {
      score = 650 + Math.random() * 1150;
      spikes = Math.random() < 0.55;
      halo = Math.random() < 0.6;
    } else if (index < Math.floor(total * 0.14)) {
      score = 120 + Math.random() * 420;
      spikes = Math.random() < 0.25;
      halo = Math.random() < 0.2;
    } else if (index < Math.floor(total * 0.36)) {
      score = 22 + Math.random() * 85;
      spikes = Math.random() < 0.1;
    } else {
      score = Number((1 + Math.random() * 18).toFixed(2));
      spikes = Math.random() < 0.04;
    }

    if (index < 5 && Math.random() < 0.4) {
      shield = true;
    }

    const initialGiftCount =
      index < 3
        ? 8 - index * 2
        : index < Math.floor(total * 0.1)
          ? 2 + (index % 3)
          : Math.floor(Math.random() * 3);

    const spikeStyles: Array<'star' | 'geometric' | 'dots' | 'glow'> = ['star', 'geometric', 'dots', 'glow'];
    const spikeStyle = spikeStyles[(index + Math.floor(score)) % spikeStyles.length];

    this.upsertPlayer({
      userId,
      username,
      profilePicture,
      teamId: team,
      initialScore: score,
      initialGiftCount,
      isBot: true,
      effects: {
        spikes: true,
        spikeStyle,
        halo,
        shield,
        shieldUntil: shield ? performance.now() + 20000 + Math.random() * 25000 : 0,
      },
    });
  }

  private reconcileOrbCount(): void {
    const target = Math.max(20, Math.min(550, Math.round(this.settings.targetOrbCount)));
    while (this.playersList.length < target) {
      this.spawnProceduralPlayer(this.playersList.length, target);
    }
    if (this.playersList.length > target) {
      // Remove smallest bot orbs first so gifted/giant players remain
      const bots = this.playersList
        .filter((p) => p.isBot)
        .sort((a, b) => a.score - b.score);
      let toRemove = this.playersList.length - target;
      for (let i = 0; i < bots.length && toRemove > 0; i++) {
        this.removePlayer(bots[i].userId);
        toRemove--;
      }
    }
  }

  private stepPhysics(dt: number, now: number): void {
    const speedScale = this.settings.gameSpeed;
    const effectiveDt = dt * speedScale;
    const list = this.playersList;
    const count = list.length;

    const worldW = WORLD_CONFIG.width;
    const worldH = WORLD_CONFIG.height;
    const centerX = worldW / 2;
    const centerY = worldH / 2;

    for (let i = 0; i < count; i++) {
      const p = list[i];

      // Smooth mass/radius growth
      if (Math.abs(p.targetMass - p.mass) > 0.05) {
        p.mass += (p.targetMass - p.mass) * Math.min(1, dt * 5.5);
        p.radius = massToRadius(p.mass);
      }
      // Health is the same single number as mass (size = survival).
      p.health = Math.max(0, Math.round(p.mass));

      // Rotation & effect timers (spin speed increases with giftCount)
      if (p.effects.spinSpeed > 0) {
        p.effects.spinAngle += effectiveDt * p.effects.spinSpeed;
        p.effects.spikeAngle += effectiveDt * p.effects.spinSpeed;
      } else if (p.effects.spikes) {
        p.effects.spikeAngle += effectiveDt * 0.45;
      }
      if (p.effects.shield && p.effects.shieldUntil > 0 && now > p.effects.shieldUntil) {
        p.effects.shield = false;
        p.effects.shieldUntil = 0;
      }
      if (p.effects.flashTimer > 0) {
        p.effects.flashTimer = Math.max(0, p.effects.flashTimer - dt);
        if (p.effects.flashTimer === 0) {
          p.effects.flashType = null;
        }
      }

      // Organic wandering steering (smaller orbs dart quicker, huge orbs glide smoothly)
      p.wanderTimer -= effectiveDt;
      if (p.wanderTimer <= 0) {
        p.wanderTimer = 0.8 + Math.random() * 2.2;
        p.wanderAngle += (Math.random() - 0.5) * 1.9;
      }

      const sizeFactor = Math.pow(16 / Math.max(13, p.radius), 0.58);
      const desiredSpeed = WORLD_CONFIG.baseSpeed * sizeFactor;

      // Gentle pull toward arena middle so orbs stay densely clustered with black breathing room
      const toCenterX = centerX - p.position.x;
      const toCenterY = centerY - p.position.y;
      const distCenter = Math.hypot(toCenterX, toCenterY) || 1;
      const centerPull = distCenter > worldW * 0.35 ? 0.22 : 0.05;

      const targetVx =
        (Math.cos(p.wanderAngle) + (toCenterX / distCenter) * centerPull) * desiredSpeed;
      const targetVy =
        (Math.sin(p.wanderAngle) + (toCenterY / distCenter) * centerPull) * desiredSpeed;

      const steerLerp = Math.min(1, effectiveDt * 2.1);
      p.velocity.vx += (targetVx - p.velocity.vx) * steerLerp;
      p.velocity.vy += (targetVy - p.velocity.vy) * steerLerp;

      p.position.x += p.velocity.vx * effectiveDt;
      p.position.y += p.velocity.vy * effectiveDt;

      // World boundary bounce
      const pad = p.radius + 8;
      if (p.position.x < pad) {
        p.position.x = pad;
        p.velocity.vx = Math.abs(p.velocity.vx) * 0.85;
        p.wanderAngle = Math.atan2(p.velocity.vy, p.velocity.vx);
      } else if (p.position.x > worldW - pad) {
        p.position.x = worldW - pad;
        p.velocity.vx = -Math.abs(p.velocity.vx) * 0.85;
        p.wanderAngle = Math.atan2(p.velocity.vy, p.velocity.vx);
      }

      if (p.position.y < pad) {
        p.position.y = pad;
        p.velocity.vy = Math.abs(p.velocity.vy) * 0.85;
        p.wanderAngle = Math.atan2(p.velocity.vy, p.velocity.vx);
      } else if (p.position.y > worldH - pad) {
        p.position.y = worldH - pad;
        p.velocity.vy = -Math.abs(p.velocity.vy) * 0.85;
        p.wanderAngle = Math.atan2(p.velocity.vy, p.velocity.vx);
      }
    }

    // Check for defeated orbs (single number drained to ~0) and respawn them
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].targetMass <= 2) {
        const dead = list[i];
        this.spawnBurstRing(dead, '#FB7185', 2.0);
        this.removePlayer(dead.userId);
        this.spawnProceduralPlayer(this.playersList.length, this.settings.targetOrbCount);
      }
    }

    // Two solver passes prevent any unnatural overlap even at high density
    this.resolveCollisions(effectiveDt, true);
    this.resolveCollisions(effectiveDt, false);

    // Update popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      pop.y -= 42 * dt;
      if (pop.age >= pop.duration) {
        this.popups.splice(i, 1);
      }
    }

    // Update burst rings
    for (let i = this.burstRings.length - 1; i >= 0; i--) {
      const ring = this.burstRings[i];
      ring.age += dt;
      if (ring.age >= ring.duration) {
        this.burstRings.splice(i, 1);
      }
    }

    // Adaptive camera tracking
    this.updateCamera(dt, now);
  }

  private resolveCollisions(dt: number, applyImpulse: boolean): void {
    const list = this.playersList;
    const count = list.length;

    this.spatialGrid.clear(count);
    for (let i = 0; i < count; i++) {
      this.spatialGrid.insert(i, list[i]);
    }

    const neighbors = this.neighborScratch;
    const minSpacing = 2.2;

    for (let i = 0; i < count; i++) {
      const a = list[i];
      const nCount = this.spatialGrid.queryNeighbors(i, a, neighbors);

      for (let j = 0; j < nCount; j++) {
        const b = list[neighbors[j]];
        const dx = b.position.x - a.position.x;
        const dy = b.position.y - a.position.y;
        const minDist = a.radius + b.radius + minSpacing;
        const distSq = dx * dx + dy * dy;

        if (distSq >= minDist * minDist) continue;

        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;

        const invMassA = 1 / Math.max(1, a.mass);
        const invMassB = 1 / Math.max(1, b.mass);
        const invMassSum = invMassA + invMassB;

        const ratioA = invMassA / invMassSum;
        const ratioB = invMassB / invMassSum;

        // Positional separation prevents unnatural overlap
        a.position.x -= nx * overlap * ratioA * 0.92;
        a.position.y -= ny * overlap * ratioA * 0.92;
        b.position.x += nx * overlap * ratioB * 0.92;
        b.position.y += ny * overlap * ratioB * 0.92;

        if (applyImpulse) {
          const rvx = b.velocity.vx - a.velocity.vx;
          const rvy = b.velocity.vy - a.velocity.vy;
          const velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            const restitution = 0.72;
            const impulse = (-(1 + restitution) * velAlongNormal) / invMassSum;
            a.velocity.vx -= impulse * invMassA * nx;
            a.velocity.vy -= impulse * invMassA * ny;
            b.velocity.vx += impulse * invMassB * nx;
            b.velocity.vy += impulse * invMassB * ny;

            if (Math.abs(velAlongNormal) > 35 && Math.random() < 0.55) {
              soundFX.playCollisionSound();

              // Tooth clash drains the single number itself: the orb
              // shrinks and loses survival at once (6% per hard clash).
              // At ~0 it dies (see the defeated-orbs check in stepPhysics).
              if (!a.effects.shield) {
                a.score = Math.max(0.5, a.score * 0.992);
                a.targetMass = Math.max(2, a.targetMass * 0.94);
              }
              if (!b.effects.shield) {
                b.score = Math.max(0.5, b.score * 0.992);
                b.targetMass = Math.max(2, b.targetMass * 0.94);
              }
            }

            // Subtle team clash interaction on hard hits
            if (a.team !== b.team && Math.abs(velAlongNormal) > 40 && Math.random() < 0.04 * (dt * 60)) {
              const aStronger = a.mass > b.mass * 1.15;
              const bStronger = b.mass > a.mass * 1.15;
              if (aStronger && !b.effects.shield && b.score > 2) {
                const steal = Math.min(0.45, b.score * 0.02);
                b.score = Math.max(1, b.score - steal);
                b.targetMass = Math.max(1, b.targetMass - steal);
                a.score += steal;
                a.targetMass += steal;
              } else if (bStronger && !a.effects.shield && a.score > 2) {
                const steal = Math.min(0.45, a.score * 0.02);
                a.score = Math.max(1, a.score - steal);
                a.targetMass = Math.max(1, a.targetMass - steal);
                b.score += steal;
                b.targetMass += steal;
              }
            }
          }
        }
      }
    }
  }

  private updateCamera(dt: number, now: number): void {
    const worldW = WORLD_CONFIG.width;
    const worldH = WORLD_CONFIG.height;

    if (this.settings.cameraAutoFollow) {
      if (this.focusPoint && now < this.focusPoint.until) {
        this.cam.targetX = worldW * 0.5 + (this.focusPoint.x - worldW * 0.5) * 0.45;
        this.cam.targetY = worldH * 0.5 + (this.focusPoint.y - worldH * 0.5) * 0.45;
        this.cam.targetZoom = 1.08;
      } else {
        // Gentle pan around the richest cluster near center
        let sumX = 0;
        let sumY = 0;
        let sumW = 0;
        for (let i = 0; i < this.playersList.length; i++) {
          const p = this.playersList[i];
          const w = Math.sqrt(p.mass);
          sumX += p.position.x * w;
          sumY += p.position.y * w;
          sumW += w;
        }
        const cx = sumW > 0 ? sumX / sumW : worldW / 2;
        const cy = sumW > 0 ? sumY / sumW : worldH / 2;
        this.cam.targetX = worldW * 0.5 + (cx - worldW * 0.5) * 0.4;
        this.cam.targetY = worldH * 0.5 + (cy - worldH * 0.5) * 0.4;
        this.cam.targetZoom = 1.0;
      }
    } else {
      this.cam.targetX = worldW / 2;
      this.cam.targetY = worldH / 2;
      this.cam.targetZoom = 1.0;
    }

    const desiredX = this.cam.targetX + this.cam.manualOffsetX;
    const desiredY = this.cam.targetY + this.cam.manualOffsetY;
    const desiredZoom = this.cam.targetZoom * this.cam.manualZoomMult;

    const lerp = Math.min(1, dt * 2.2);
    this.cam.x += (desiredX - this.cam.x) * lerp;
    this.cam.y += (desiredY - this.cam.y) * lerp;
    this.cam.zoom += (desiredZoom - this.cam.zoom) * lerp;
  }

  private getEffectiveScale(): number {
    if (!this.canvas) return 1;
    // Fit world width into canvas width at zoom=1 so all 9:16 density is crisp
    const baseFit = Math.max(
      this.canvas.width / WORLD_CONFIG.width,
      this.canvas.height / WORLD_CONFIG.height
    );
    return baseFit * this.cam.zoom;
  }

  private render(now: number): void {
    const ctx = this.ctx;
    const canvas = this.canvas;
    if (!ctx || !canvas) return;

    const w = canvas.width;
    const h = canvas.height;

    // Pure black arena background matching reference
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const scale = this.getEffectiveScale();
    const halfViewW = w / (2 * scale);
    const halfViewH = h / (2 * scale);
    const minVisX = this.cam.x - halfViewW - 180;
    const maxVisX = this.cam.x + halfViewW + 180;
    const minVisY = this.cam.y - halfViewH - 180;
    const maxVisY = this.cam.y + halfViewH + 180;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-this.cam.x, -this.cam.y);

    // Draw burst rings behind orbs
    for (let i = 0; i < this.burstRings.length; i++) {
      const ring = this.burstRings[i];
      const t = ring.age / ring.duration;
      const r = ring.startRadius + (ring.endRadius - ring.startRadius) * (1 - Math.pow(1 - t, 2));
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 4.5 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sort visible orbs by radius ascending so giant orbs layer cleanly on top without hiding behind tiny dots
    const visibleOrbs: PlayerOrb[] = [];
    for (let i = 0; i < this.playersList.length; i++) {
      const p = this.playersList[i];
      if (
        p.position.x + p.radius < minVisX ||
        p.position.x - p.radius > maxVisX ||
        p.position.y + p.radius < minVisY ||
        p.position.y - p.radius > maxVisY
      ) {
        continue;
      }
      visibleOrbs.push(p);
    }
    visibleOrbs.sort((a, b) => a.radius - b.radius);

    for (let i = 0; i < visibleOrbs.length; i++) {
      this.drawOrb(ctx, visibleOrbs[i], now);
    }

    // Floating score popups (+0.99, +350, etc.)
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      const progress = pop.age / pop.duration;
      const alpha = progress < 0.2 ? progress / 0.2 : Math.max(0, 1 - (progress - 0.2) / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      const fontSize = Math.round(22 * pop.scale);
      ctx.font = `800 ${fontSize}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    ctx.restore();
  }

  // Plain translucent grey rectangle behind a number — no rim, no icon,
  // no letters. Numbers only, readable over any avatar photo.
  private drawLabelRect(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    w: number,
    h: number,
  ): void {
    // Darker grey so white numbers stay readable over bright avatar faces
    // (the first 0.55 grey washed out against photos).
    ctx.fillStyle = 'rgba(64, 64, 64, 0.8)';
    ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  }

  private drawOrb(ctx: CanvasRenderingContext2D, orb: PlayerOrb, now: number): void {
    const { x, y } = orb.position;
    const r = orb.radius;
    const team = this.teamMap.get(orb.team);
    const teamColor = team?.color || '#FE2C55';

    // 1. Colored Halo around special/top players
    if (orb.effects.halo) {
      const pulse = 1 + Math.sin(now * 0.004 + x * 0.01) * 0.06;
      const haloR = (r + Math.max(10, r * 0.22)) * pulse;
      const grad = ctx.createRadialGradient(x, y, r * 0.82, x, y, haloR);
      grad.addColorStop(0, orb.effects.haloColor || team?.glowColor || 'rgba(255,255,255,0.45)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. White outer teeth / spikes around orbs with diverse shapes
    if (orb.effects.spikes) {
      const spikeCount = Math.max(8, Math.min(24, Math.round(r * 0.24 + 6)));
      const baseAngle = orb.effects.spikeAngle;
      const style = orb.effects.spikeStyle || 'star';
      ctx.save();

      if (style === 'dots') {
        // Orbiting satellite dots
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < spikeCount; i++) {
          const a = baseAngle + (i * Math.PI * 2) / spikeCount;
          const dist = r + 5.5;
          const dotR = Math.max(2, r * 0.08);
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * dist, y + Math.sin(a) * dist, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (style === 'geometric') {
        // Diamond / sharp angular teeth
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < spikeCount; i++) {
          const a = baseAngle + (i * Math.PI * 2) / spikeCount;
          const tip = r + 8.5;
          const side = r + 1.5;
          const half = Math.PI / spikeCount;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * tip, y + Math.sin(a) * tip);
          ctx.lineTo(x + Math.cos(a - half * 0.7) * side, y + Math.sin(a - half * 0.7) * side);
          ctx.lineTo(x + Math.cos(a + half * 0.7) * side, y + Math.sin(a + half * 0.7) * side);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (style === 'glow') {
        // Radiant glowing starburst teeth
        ctx.strokeStyle = '#38BDF8';
        ctx.fillStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < spikeCount; i++) {
          const a0 = baseAngle + (i * Math.PI * 2) / spikeCount;
          const halfStep = Math.PI / spikeCount;
          const tipDist = r + 11.5;
          const baseR = r - 0.5;
          ctx.moveTo(x + Math.cos(a0 - halfStep * 0.6) * baseR, y + Math.sin(a0 - halfStep * 0.6) * baseR);
          ctx.lineTo(x + Math.cos(a0) * tipDist, y + Math.sin(a0) * tipDist);
          ctx.lineTo(x + Math.cos(a0 + halfStep * 0.6) * baseR, y + Math.sin(a0 + halfStep * 0.6) * baseR);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Classic Star spikes
        const spikeOut = Math.max(5.5, r * 0.16);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        for (let i = 0; i < spikeCount; i++) {
          const a0 = baseAngle + (i * Math.PI * 2) / spikeCount;
          const halfStep = Math.PI / spikeCount;
          const tipDist = r + (i % 2 === 0 ? spikeOut : spikeOut * 0.65);
          const baseR = r - 1;
          ctx.moveTo(x + Math.cos(a0 - halfStep * 0.55) * baseR, y + Math.sin(a0 - halfStep * 0.55) * baseR);
          ctx.lineTo(x + Math.cos(a0) * tipDist, y + Math.sin(a0) * tipDist);
          ctx.lineTo(x + Math.cos(a0 + halfStep * 0.55) * baseR, y + Math.sin(a0 + halfStep * 0.55) * baseR);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Circular TikTok Profile Picture inside the orb (kept upright and stationary)
    const avatarCanvas = this.avatarCache.getAvatarCanvas(
      orb.avatarKey,
      orb.username,
      orb.profilePicture
    );
    ctx.drawImage(avatarCanvas, x - r, y - r, r * 2, r * 2);

    // 4. Red/Green gift flash overlay
    if (orb.effects.flashTimer > 0 && orb.effects.flashType) {
      const t = orb.effects.flashTimer / orb.effects.flashDuration;
      ctx.save();
      ctx.globalAlpha = t * 0.42;
      ctx.fillStyle = orb.effects.flashType === 'red' ? '#FF2E54' : '#22C55E';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 5. Colored circular border ring + subtle rotating spin arc when gifted
    const borderWidth = Math.max(2.2, Math.min(7, r * 0.11));
    ctx.strokeStyle =
      orb.effects.flashTimer > 0 && orb.effects.flashType
        ? orb.effects.flashType === 'red'
          ? '#FF3B5C'
          : '#4ADE80'
        : teamColor;
    ctx.lineWidth = borderWidth;
    ctx.beginPath();
    ctx.arc(x, y, r - borderWidth * 0.35, 0, Math.PI * 2);
    ctx.stroke();

    if (orb.effects.spinSpeed > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = Math.max(1.5, borderWidth * 0.55);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        r - borderWidth * 0.35,
        orb.effects.spinAngle,
        orb.effects.spinAngle + Math.PI * 0.38
      );
      ctx.stroke();
      ctx.restore();
    }

    // 6. Protective Shield ring (when activated)
    if (orb.effects.shield) {
      ctx.save();
      const shieldR = r + Math.max(5, r * 0.12);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.9)';
      ctx.lineWidth = Math.max(2, r * 0.06);
      ctx.setLineDash([Math.max(8, r * 0.35), Math.max(5, r * 0.15)]);
      ctx.lineDashOffset = -(now * 0.04);
      ctx.beginPath();
      ctx.arc(x, y, shieldR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. ONE number only, inside each orb, on one plain translucent grey
    // rectangle. No rim, no heart, no letters, no names.
    // The single number IS size and survival together: the bigger it is,
    // the bigger the orb and the longer it survives; tooth clashes drain
    // it, gifts raise it, and at ~0 the orb dies.
    // The number sits at the BOTTOM of the circle, not the middle.
    const numberText = formatOrbScore(orb.mass);
    const baseFontSize = Math.max(11, Math.min(38, Math.round(r * 0.42)));

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const fontSize = r >= 24 ? baseFontSize : Math.max(10, Math.min(22, Math.round(r * 0.65)));
    ctx.font = `800 ${fontSize}px Arial, sans-serif`;
    const textW = ctx.measureText(numberText).width;
    const rectH = fontSize * 1.35;
    // Lower the label until its bottom edge rests just inside the circle.
    const labelOffsetY = Math.max(0, Math.min(r * 0.62, r - rectH / 2 - 2));
    const labelY = y + labelOffsetY;
    this.drawLabelRect(ctx, x, labelY, textW + fontSize * 0.9, rectH);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(numberText, x, labelY);
    ctx.restore();
  }

  private emitSnapshot(): void {
    if (!this.onSnapshot) return;

    const scoreByTeam = new Map<string, { total: number; count: number }>();
    for (const t of this.teams) {
      scoreByTeam.set(t.id, { total: 0, count: 0 });
    }

    for (let i = 0; i < this.playersList.length; i++) {
      const p = this.playersList[i];
      const bucket = scoreByTeam.get(p.team);
      if (bucket) {
        bucket.total += p.score;
        bucket.count++;
      }
    }

    const standings: TeamStanding[] = this.teams
      .map((team) => {
        const s = scoreByTeam.get(team.id) || { total: 0, count: 0 };
        return {
          team,
          totalScore: s.total,
          playerCount: s.count,
          wins: this.teamWins.get(team.id) ?? 0,
          rank: 1,
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    const topPlayers = [...this.playersList]
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((p) => ({
        userId: p.userId,
        username: p.username,
        profilePicture: this.getAvatarUrl(p),
        score: p.score,
        team: p.team,
        teamColor: this.teamMap.get(p.team)?.color || '#FE2C55',
        spikes: p.effects.spikes,
        shield: p.effects.shield,
        halo: p.effects.halo,
      }));

    this.onSnapshot({
      playerCount: this.playersList.length,
      teamStandings: standings,
      topPlayers,
      fps: this.currentFps,
    });
  }
}

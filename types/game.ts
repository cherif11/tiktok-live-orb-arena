export interface Vector2 {
  x: number;
  y: number;
}

export interface Velocity2 {
  vx: number;
  vy: number;
}

export interface PlayerEffects {
  spikes: boolean;
  spikeCount: number;
  spikeAngle: number;
  spinAngle: number;
  spinSpeed: number;
  spikeStyle: 'star' | 'geometric' | 'dots' | 'glow';
  shield: boolean;
  shieldUntil: number;
  halo: boolean;
  haloColor?: string;
  flashType: 'green' | 'red' | null;
  flashTimer: number;
  flashDuration: number;
}

export interface PlayerOrb {
  userId: string;
  username: string;
  profilePicture: string;
  score: number;
  mass: number;
  targetMass: number;
  radius: number;
  giftCount: number;
  health: number;
  maxHealth: number;
  team: string;
  position: Vector2;
  velocity: Velocity2;
  effects: PlayerEffects;
  isBot?: boolean;
  lastGiftAt?: number;
  avatarKey: string;
  wanderAngle: number;
  wanderTimer: number;
}

export interface TeamConfig {
  id: string;
  name: string;
  shortName: string;
  color: string;
  glowColor: string;
}

export interface GiftConfig {
  id: string;
  name: string;
  icon: string;
  coins: number;
  scoreDelta: number;
  massDelta: number;
  effectType: 'green' | 'red';
  grantsSpikes?: boolean;
  grantsShieldMs?: number;
  grantsHalo?: boolean;
}

export interface FloatingScoreText {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
  scale: number;
}

export interface BurstRing {
  id: string;
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  color: string;
  age: number;
  duration: number;
}

export interface ChatComment {
  id: string;
  userId: string;
  username: string;
  profilePicture: string;
  text: string;
  teamColor?: string;
  badge?: string;
  timestamp: number;
}

export interface GiftToast {
  id: string;
  userId: string;
  username: string;
  profilePicture: string;
  giftId: string;
  giftName: string;
  giftIcon: string;
  comboCount: number;
  scoreAdded: number;
  teamColor: string;
  timestamp: number;
}

export interface TeamStanding {
  team: TeamConfig;
  totalScore: number;
  playerCount: number;
  wins: number;
  rank: number;
}

export interface EngineSnapshot {
  playerCount: number;
  teamStandings: TeamStanding[];
  topPlayers: Array<{
    userId: string;
    username: string;
    profilePicture: string;
    score: number;
    team: string;
    teamColor: string;
    spikes: boolean;
    shield: boolean;
    halo: boolean;
  }>;
  fps: number;
}

export interface GameSettings {
  gameSpeed: number;
  targetOrbCount: number;
  autoDemoEnabled: boolean;
  cameraAutoFollow: boolean;
  soundEnabled: boolean;
  paused: boolean;
}

export interface HostInfo {
  name: string;
  handle: string;
  avatar: string;
  viewerCount: number;
  likesCount: number;
  rankLabel: string;
}

export type TikTokAdapterMode = 'simulator' | 'websocket';

export interface TikTokGiftPayload {
  userId: string;
  username: string;
  profilePicture?: string;
  giftId: string;
  giftName?: string;
  repeatCount?: number;
  teamId?: string;
}

export interface TikTokCommentPayload {
  userId: string;
  username: string;
  profilePicture?: string;
  comment: string;
  teamId?: string;
}

export interface TikTokJoinPayload {
  userId: string;
  username: string;
  profilePicture?: string;
  teamId?: string;
}

export interface TikTokLikePayload {
  userId: string;
  username: string;
  profilePicture?: string;
  likeCount: number;
}

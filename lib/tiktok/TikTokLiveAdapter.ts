import { AVATAR_ALBUM } from '@/config/avatarAlbum';
import { SAMPLE_COMMENTS, SAMPLE_USERNAMES } from '@/config/gameConfig';
import {
  GiftConfig,
  TeamConfig,
  TikTokAdapterMode,
  TikTokCommentPayload,
  TikTokGiftPayload,
  TikTokJoinPayload,
  TikTokLikePayload,
} from '@/types/game';

type ListenerMap = {
  gift: Set<(payload: TikTokGiftPayload) => void>;
  comment: Set<(payload: TikTokCommentPayload) => void>;
  join: Set<(payload: TikTokJoinPayload) => void>;
  like: Set<(payload: TikTokLikePayload) => void>;
  status: Set<(status: { mode: TikTokAdapterMode; connected: boolean; label: string }) => void>;
};

export interface SimulatorPlayerSeed {
  userId: string;
  username: string;
  profilePicture: string;
  teamId: string;
}

/**
 * Independent TikTokLiveAdapter.
 * Decouples event ingestion (live TikTok WebSocket bridge or built-in simulation)
 * from the HTML5 Canvas GameEngine so a real tiktok-live-connector backend
 * can be plugged in without touching any game physics or rendering code.
 */
export class TikTokLiveAdapter {
  private listeners: ListenerMap = {
    gift: new Set(),
    comment: new Set(),
    join: new Set(),
    like: new Set(),
    status: new Set(),
  };

  private mode: TikTokAdapterMode = 'simulator';
  private ws: WebSocket | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private simCounter = 0;
  // Simulator speed multiplier: 1x = one gift every ~950ms, 5x = every ~190ms.
  private simSpeed = 1;

  // How fast the simulated crowd sends gifts (1x-5x). Restarts the timer
  // so the new pace applies immediately.
  public setSimulatorSpeed(multiplier: number): void {
    this.simSpeed = Math.min(5, Math.max(1, multiplier));
    if (this.simTimer) {
      this.startSimulator();
    }
  }

  public getSimulatorSpeed(): number {
    return this.simSpeed;
  }

  private getGifts: () => GiftConfig[] = () => [];
  private getTeams: () => TeamConfig[] = () => [];
  private getRoster: () => SimulatorPlayerSeed[] = () => [];

  public configureProviders(providers: {
    getGifts: () => GiftConfig[];
    getTeams: () => TeamConfig[];
    getRoster: () => SimulatorPlayerSeed[];
  }): void {
    this.getGifts = providers.getGifts;
    this.getTeams = providers.getTeams;
    this.getRoster = providers.getRoster;
  }

  public on<K extends keyof ListenerMap>(
    event: K,
    handler: ListenerMap[K] extends Set<infer T> ? T : never
  ): () => void {
    const set = this.listeners[event] as Set<unknown>;
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }

  private emitStatus(connected: boolean, label: string): void {
    this.listeners.status.forEach((cb) => cb({ mode: this.mode, connected, label }));
  }

  public emitGift(payload: TikTokGiftPayload): void {
    this.listeners.gift.forEach((cb) => cb(payload));
  }

  public emitComment(payload: TikTokCommentPayload): void {
    this.listeners.comment.forEach((cb) => cb(payload));
  }

  public emitJoin(payload: TikTokJoinPayload): void {
    this.listeners.join.forEach((cb) => cb(payload));
  }

  public emitLike(payload: TikTokLikePayload): void {
    this.listeners.like.forEach((cb) => cb(payload));
  }

  public startSimulator(): void {
    this.disconnectWebSocket();
    this.mode = 'simulator';
    if (this.simTimer) clearInterval(this.simTimer);

    this.simTimer = setInterval(() => {
      this.simCounter++;
      const gifts = this.getGifts();
      const teams = this.getTeams();
      const roster = this.getRoster();

      if (gifts.length === 0 || teams.length === 0) return;

      // Pick either an existing player (82% chance) or a fresh newcomer (18% chance)
      const useExisting = roster.length > 0 && Math.random() < 0.82;
      let userId: string;
      let username: string;
      let profilePicture: string | undefined;
      let teamId: string;

      if (useExisting) {
        const picked = roster[Math.floor(Math.random() * roster.length)];
        userId = picked.userId;
        username = picked.username;
        profilePicture = picked.profilePicture;
        teamId = picked.teamId;
      } else {
        // Newcomers also come from the Chronicle avatar album (real photo
        // + name) instead of generated placeholder names.
        const albumAvatar =
          AVATAR_ALBUM.length > 0
            ? AVATAR_ALBUM[Math.floor(Math.random() * AVATAR_ALBUM.length)]
            : null;
        if (albumAvatar) {
          username = albumAvatar.name;
          profilePicture = albumAvatar.avatarUrl;
          userId = `tt_${username}_${Date.now()}_${this.simCounter}`;
        } else {
          const baseName = SAMPLE_USERNAMES[Math.floor(Math.random() * SAMPLE_USERNAMES.length)];
          const suffix = Math.floor(10 + Math.random() * 89);
          username = `${baseName}_${suffix}`;
          userId = `tt_${username}`;
        }
        teamId = teams[Math.floor(Math.random() * teams.length)].id;
      }

      // Weighted gift selection (mostly Roses/TikToks, occasional Perfume/Doughnut, rare Galaxy/Lion)
      const roll = Math.random();
      let gift = gifts[0];
      if (roll > 0.982 && gifts.length > 6) {
        gift = gifts[6]; // Lion
      } else if (roll > 0.955 && gifts.length > 5) {
        gift = gifts[5]; // Galaxy
      } else if (roll > 0.86 && gifts.length > 4) {
        gift = gifts[4]; // Doughnut
      } else if (roll > 0.74 && gifts.length > 3) {
        gift = gifts[3]; // Perfume
      } else if (roll > 0.56 && gifts.length > 2) {
        gift = gifts[2]; // Finger Heart
      } else if (roll > 0.3 && gifts.length > 1) {
        gift = gifts[1]; // TikTok
      }

      this.emitGift({
        userId,
        username,
        profilePicture,
        giftId: gift.id,
        giftName: gift.name,
        repeatCount: gift.coins <= 5 && Math.random() < 0.3 ? Math.floor(2 + Math.random() * 4) : 1,
        teamId,
      });

      // Emit realistic chat comment periodically
      if (this.simCounter % 2 === 0) {
        const commentUser = roster.length > 0
          ? roster[Math.floor(Math.random() * roster.length)]
          : { userId, username, profilePicture: '', teamId };
        this.emitComment({
          userId: commentUser.userId,
          username: commentUser.username,
          profilePicture: commentUser.profilePicture,
          comment: SAMPLE_COMMENTS[Math.floor(Math.random() * SAMPLE_COMMENTS.length)],
          teamId: commentUser.teamId,
        });
      }

      // Periodic likes wave
      if (this.simCounter % 3 === 0) {
        this.emitLike({
          userId,
          username,
          likeCount: Math.floor(8 + Math.random() * 35),
        });
      }
    }, Math.round(950 / this.simSpeed));

    this.emitStatus(true, 'Live Simulation Active');
  }

  public stopSimulator(): void {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
    if (this.mode === 'simulator') {
      this.emitStatus(false, 'Simulation Paused');
    }
  }

  public connectWebSocket(url: string): void {
    this.stopSimulator();
    this.disconnectWebSocket();
    this.mode = 'websocket';

    try {
      const socket = new WebSocket(url);
      this.ws = socket;
      this.emitStatus(false, 'Connecting...');

      socket.onopen = () => {
        this.emitStatus(true, 'WebSocket Connected');
      };

      socket.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          const type = msg.type || msg.event;
          const data = msg.data || msg.payload || msg;

          if (type === 'gift' && data?.userId) {
            this.emitGift({
              userId: String(data.userId),
              username: String(data.uniqueId || data.username || data.nickname || 'tiktok_user'),
              profilePicture: data.profilePictureUrl || data.profilePicture,
              giftId: String(data.giftId || data.giftName || 'rose').toLowerCase().replace(/\s+/g, '_'),
              giftName: data.giftName,
              repeatCount: Number(data.repeatCount || 1),
              teamId: data.teamId,
            });
          } else if ((type === 'chat' || type === 'comment') && data?.comment) {
            this.emitComment({
              userId: String(data.userId || data.uniqueId || 'viewer'),
              username: String(data.uniqueId || data.username || 'viewer'),
              profilePicture: data.profilePictureUrl || data.profilePicture,
              comment: String(data.comment),
            });
          } else if (type === 'member' || type === 'join') {
            this.emitJoin({
              userId: String(data.userId || data.uniqueId),
              username: String(data.uniqueId || data.username || 'viewer'),
              profilePicture: data.profilePictureUrl || data.profilePicture,
            });
          } else if (type === 'like') {
            this.emitLike({
              userId: String(data.userId || data.uniqueId || 'viewer'),
              username: String(data.uniqueId || data.username || 'viewer'),
              likeCount: Number(data.likeCount || 1),
            });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onerror = () => {
        this.emitStatus(false, 'WebSocket Error');
      };

      socket.onclose = () => {
        if (this.mode === 'websocket') {
          this.emitStatus(false, 'WebSocket Closed');
        }
      };
    } catch {
      this.emitStatus(false, 'Invalid WebSocket URL');
    }
  }

  public disconnectWebSocket(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }

  public destroy(): void {
    this.stopSimulator();
    this.disconnectWebSocket();
  }
}

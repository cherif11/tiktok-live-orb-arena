/**
 * High-performance circular avatar bitmap cache.
 * Pre-renders deterministic stylized TikTok-style portrait avatars onto
 * offscreen 128x128 canvases, and asynchronously upgrades any real HTTPS URL
 * without ever blocking or tainting the 60 FPS game loop.
 */

const AVATAR_SIZE = 128;

const PALETTES: Array<[string, string, string]> = [
  ['#FF5E7E', '#8A2BE2', '#FFD6E0'],
  ['#00D2FF', '#3A7BD5', '#E0F7FA'],
  ['#F7971E', '#FFD200', '#FFF3CD'],
  ['#11998E', '#38EF7D', '#D4FC79'],
  ['#FC466B', '#3F5EFB', '#FCE4EC'],
  ['#667EEA', '#764BA2', '#E8EAF6'],
  ['#FF416C', '#FF4B2B', '#FFEBEE'],
  ['#00B4DB', '#0083B0', '#E1F5FE'],
  ['#F953C6', '#B91D73', '#FCE4EC'],
  ['#4776E6', '#8E54E9', '#EDE7F6'],
  ['#1D976C', '#93F9B9', '#E8F5E9'],
  ['#EB3349', '#F45C43', '#FBE9E7'],
];

const SKIN_TONES = ['#FDE2C8', '#F4C6A0', '#E0A37A', '#C6865C', '#8D5524', '#F8D5C2'];
const HAIR_COLORS = ['#18181B', '#3B2314', '#5C3A21', '#B45309', '#D97706', '#BE185D', '#1D4ED8', '#E4E4E7'];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class AvatarCache {
  private cache = new Map<string, HTMLCanvasElement>();
  // Finished photo canvases shared by URL: many orbs can show the same
  // album photo, so the image is decoded once and reused by all of them.
  private loadedUrlCanvas = new Map<string, HTMLCanvasElement>();
  // Orb keys waiting on each in-flight photo URL.
  private pendingUrlKeys = new Map<string, Set<string>>();
  private dataUrlCache = new Map<string, string>();

  private static isPhotoUrl(url: string): boolean {
    return (
      url.startsWith('http://') ||
      url.startsWith('https://') ||
      url.startsWith('data:image/') ||
      url.startsWith('/') // Same-origin album photo, e.g. /avatars/avatar-01.jpg
    );
  }

  public getAvatarCanvas(key: string, username: string, profilePicture?: string): HTMLCanvasElement {
    const existing = this.cache.get(key);
    if (existing) return existing;

    // A finished album photo is reused directly — no re-decode per orb.
    if (profilePicture && AvatarCache.isPhotoUrl(profilePicture)) {
      const loaded = this.loadedUrlCanvas.get(profilePicture);
      if (loaded) {
        this.cache.set(key, loaded);
        return loaded;
      }
    }

    const canvas = this.renderProceduralPortrait(key, username);
    this.cache.set(key, canvas);

    if (profilePicture && AvatarCache.isPhotoUrl(profilePicture)) {
      this.loadRemoteAvatar(key, profilePicture);
    }

    return canvas;
  }

  public getAvatarDataUrl(key: string, username: string, profilePicture?: string): string {
    if (profilePicture && AvatarCache.isPhotoUrl(profilePicture)) {
      return profilePicture;
    }
    const cached = this.dataUrlCache.get(key);
    if (cached) return cached;

    if (typeof document === 'undefined') return '';
    const canvas = this.getAvatarCanvas(key, username);
    const url = canvas.toDataURL('image/png');
    this.dataUrlCache.set(key, url);
    return url;
  }

  private loadRemoteAvatar(key: string, url: string): void {
    if (typeof Image === 'undefined') return;

    // Already decoded: upgrade this orb's canvas immediately.
    const loaded = this.loadedUrlCanvas.get(url);
    if (loaded) {
      this.cache.set(key, loaded);
      return;
    }

    // Already loading: queue this orb behind the same download.
    const pending = this.pendingUrlKeys.get(url);
    if (pending) {
      pending.add(key);
      return;
    }
    this.pendingUrlKeys.set(url, new Set([key]));

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const off = document.createElement('canvas');
        off.width = AVATAR_SIZE;
        off.height = AVATAR_SIZE;
        const ctx = off.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.beginPath();
        ctx.arc(AVATAR_SIZE / 2, AVATAR_SIZE / 2, AVATAR_SIZE / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
        ctx.restore();

        this.loadedUrlCanvas.set(url, off);
        // Upgrade every orb waiting on this photo, not just the first.
        const keys = this.pendingUrlKeys.get(url);
        if (keys) {
          keys.forEach((k) => this.cache.set(k, off));
          this.pendingUrlKeys.delete(url);
        }
      } catch {
        // Keep procedural fallback if image fails CORS or decode
        this.pendingUrlKeys.delete(url);
      }
    };
    img.onerror = () => {
      this.pendingUrlKeys.delete(url);
    };
    img.src = url;
  }

  private renderProceduralPortrait(key: string, username: string): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const hash = hashString(key + username);
    const palette = PALETTES[hash % PALETTES.length];
    const skin = SKIN_TONES[(hash >>> 4) % SKIN_TONES.length];
    const hair = HAIR_COLORS[(hash >>> 8) % HAIR_COLORS.length];
    const styleVariant = (hash >>> 12) % 4;
    const hasGlasses = ((hash >>> 16) % 5) === 0;
    const cx = AVATAR_SIZE / 2;
    const cy = AVATAR_SIZE / 2;

    // Circular clip
    ctx.beginPath();
    ctx.arc(cx, cy, AVATAR_SIZE / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // Rich radial/linear backdrop
    const grad = ctx.createLinearGradient(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    grad.addColorStop(0, palette[0]);
    grad.addColorStop(1, palette[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);

    // Subtle soft bokeh highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(cx - 24, cy - 28, 36, 0, Math.PI * 2);
    ctx.fill();

    // Shoulders / shirt
    ctx.fillStyle = styleVariant % 2 === 0 ? '#18181B' : '#FFFFFF';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.ellipse(cx, AVATAR_SIZE + 8, 44, 34, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Back hair for long-hair variants
    if (styleVariant === 1 || styleVariant === 3) {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(cx, cy - 4, 31, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 29, cy - 4, 58, 44);
    }

    // Neck
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 9, cy + 16, 18, 22);

    // Head
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 24, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(cx - 8, cy - 5, 2.5, 0, Math.PI * 2);
    ctx.arc(cx + 8, cy - 5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Subtle smile
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 6, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();

    // Top hair / cap
    ctx.fillStyle = hair;
    ctx.beginPath();
    if (styleVariant === 0) {
      ctx.arc(cx, cy - 11, 25, Math.PI * 0.95, Math.PI * 2.05);
    } else if (styleVariant === 2) {
      // Beanie / cap style
      ctx.fillStyle = palette[2];
      ctx.arc(cx, cy - 12, 26, Math.PI, Math.PI * 2);
    } else {
      ctx.arc(cx, cy - 9, 25, Math.PI * 0.9, Math.PI * 2.1);
    }
    ctx.fill();

    // Optional stylish glasses
    if (hasGlasses) {
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 15, cy - 10, 12, 9);
      ctx.strokeRect(cx + 3, cy - 10, 12, 9);
      ctx.beginPath();
      ctx.moveTo(cx - 3, cy - 6);
      ctx.lineTo(cx + 3, cy - 6);
      ctx.stroke();
    }

    // Subtle glossy rim inside avatar
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, AVATAR_SIZE / 2 - 1.5, 0, Math.PI * 2);
    ctx.stroke();

    return canvas;
  }
}

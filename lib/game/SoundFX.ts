class SoundFXManager {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private lastCollisionAt = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  // Call from a user gesture (tap/click): browsers keep the AudioContext
  // suspended until the first interaction, so sounds stay silent without this.
  public unlock(): void {
    this.getContext();
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playGiftSound(coins: number): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const isMajor = coins >= 100;
    osc.type = isMajor ? 'triangle' : 'sine';

    const baseFreq = isMajor ? 587.33 : 740;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(isMajor ? 1174.66 : 987.77, now + (isMajor ? 0.18 : 0.09));

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isMajor ? 0.25 : 0.15, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isMajor ? 0.28 : 0.13));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isMajor ? 0.3 : 0.14));
  }

  public playCollisionSound(): void {
    // Hundreds of orbs clash every second — throttle so the clacks stay
    // distinct instead of constant noise.
    const nowMs = Date.now();
    if (nowMs - this.lastCollisionAt < 90) return;
    this.lastCollisionAt = nowMs;

    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // Layer 1: loud crunchy teeth-clack — filtered white-noise burst.
    // (Was a 40ms whisper at 0.35 gain; now 120ms at 0.9.)
    const bufferSize = ctx.sampleRate * 0.12;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800 + Math.random() * 600, now);
    filter.Q.setValueAtTime(2, now);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.9, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.12);

    // Layer 2: low body "thock" so the clack is felt, not just hiss.
    const thock = ctx.createOscillator();
    const thockGain = ctx.createGain();
    thock.type = 'triangle';
    thock.frequency.setValueAtTime(300, now);
    thock.frequency.exponentialRampToValueAtTime(120, now + 0.09);
    thockGain.gain.setValueAtTime(0.5, now);
    thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thock.connect(thockGain);
    thockGain.connect(ctx.destination);
    thock.start(now);
    thock.stop(now + 0.1);
  }
}

export const soundFX = new SoundFXManager();

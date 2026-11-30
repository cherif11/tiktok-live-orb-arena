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

    // Sword-friction scrape, not a click: a sustained metallic scrape.
    // A short clink is a single impact; friction is noise that drags
    // across the metal, so this is a ~0.4s bandpassed noise sweep plus a
    // long thin metallic ring — a "shing", not a "tock".
    const dur = 0.38 + Math.random() * 0.12;

    const bufferSize = Math.ceil(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    // Bandpass sweeping up or down at random — the friction dragging
    // across the blade. Q keeps it metallic rather than a plain whoosh.
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.2, now);
    const sweepUp = Math.random() < 0.5;
    const from = sweepUp ? 2100 + Math.random() * 500 : 4800 + Math.random() * 600;
    const to = sweepUp ? 4800 + Math.random() * 600 : 2100 + Math.random() * 500;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + dur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.42, now + 0.02);
    noiseGain.gain.setValueAtTime(0.42, now + dur * 0.55);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + dur);

    // Long thin metallic ring ("shing") trailing the scrape.
    const base = 1500 + Math.random() * 600;
    const partials = [1, 1.76, 2.54];
    partials.forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, now);
      osc.frequency.exponentialRampToValueAtTime(base * ratio * 0.96, now + 0.45);
      const peak = 0.11 - i * 0.03;
      oscGain.gain.setValueAtTime(peak, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }
}

export const soundFX = new SoundFXManager();

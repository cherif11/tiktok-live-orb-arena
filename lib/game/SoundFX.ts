class SoundFXManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 1;
  private enabled = false;
  private lastCollisionAt = 0;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  // Master volume (0 = silent, 1 = full, up to 2 = boosted). All game
  // sounds route through this one gain node.
  public setVolume(v: number): void {
    this.volume = Math.min(2, Math.max(0, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private out(ctx: AudioContext): GainNode | AudioDestinationNode {
    return this.masterGain ?? ctx.destination;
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
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;
        this.masterGain.connect(this.ctx.destination);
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
    gain.connect(this.out(ctx));
    osc.start(now);
    osc.stop(now + (isMajor ? 0.3 : 0.14));
  }

  // Rolling window of recent collision sounds — used to scale the sound
  // with the collision rate: the busier the arena, the denser the scrapes.
  private recentCollisionAt: number[] = [];

  public playCollisionSound(): void {
    const nowMs = Date.now();
    // Drop timestamps older than 1s, then count the recent rate.
    this.recentCollisionAt = this.recentCollisionAt.filter((t) => nowMs - t < 1000);
    const rate = this.recentCollisionAt.length;

    // Dynamic throttle: quiet arena = one scrape per 90ms; busy arena
    // lets scrapes layer much faster (down to 35ms) so the sound
    // multiplies as collisions pile up.
    const minInterval = Math.max(35, 90 - rate * 3);
    if (nowMs - this.lastCollisionAt < minInterval) return;
    this.lastCollisionAt = nowMs;
    this.recentCollisionAt.push(nowMs);

    const ctx = this.getContext();
    if (!ctx) return;

    // Louder and fuller as the rate climbs.
    const gainScale = 1 + Math.min(0.25, rate * 0.015);
    this.playScrape(ctx, gainScale, 0);
    // When collisions are really piling up, a second detuned scrape
    // layers on top — the sound literally multiplies.
    if (rate >= 10) {
      this.playScrape(ctx, gainScale * 0.8, 0.35);
    }
  }

  // One sword-friction scrape: sustained metallic scrape, not a click.
  // Friction drags across the metal, so this is a ~0.4s bandpassed noise
  // sweep with stick-slip roughness, a contact tick at the start, a lower
  // body band, and a long thin metallic ring tail.
  private playScrape(
    ctx: AudioContext,
    gainScale: number,
    detune: number,
  ): void {
    const now = ctx.currentTime;
    const dur = 0.4 + Math.random() * 0.15;

    const bufferSize = Math.ceil(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Main friction band: bandpass sweeping up or down at random.
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.2, now);
    const sweepUp = Math.random() < 0.5;
    const from = (sweepUp ? 2100 + Math.random() * 500 : 4800 + Math.random() * 600) * (1 + detune);
    const to = (sweepUp ? 4800 + Math.random() * 600 : 2100 + Math.random() * 500) * (1 + detune);
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + dur);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.42 * gainScale, now + 0.02);
    noiseGain.gain.setValueAtTime(0.42 * gainScale, now + dur * 0.55);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    // Stick-slip roughness: a slow wobble on the gain so the scrape
    // stutters like real metal dragging, instead of a smooth whoosh.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sawtooth';
    lfo.frequency.setValueAtTime(22 + Math.random() * 12, now);
    lfoGain.gain.setValueAtTime(0.12 * gainScale, now);
    lfo.connect(lfoGain);
    lfoGain.connect(noiseGain.gain);
    lfo.start(now);
    lfo.stop(now + dur);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.out(ctx));
    noise.start(now);
    noise.stop(now + dur);

    // Lower body band: the same scrape an octave down, quieter — gives
    // the friction weight instead of only a thin hiss.
    const lowNoise = ctx.createBufferSource();
    lowNoise.buffer = buffer;
    const lowFilter = ctx.createBiquadFilter();
    lowFilter.type = 'bandpass';
    lowFilter.frequency.setValueAtTime(900, now);
    lowFilter.Q.setValueAtTime(1.4, now);
    const lowGain = ctx.createGain();
    lowGain.gain.setValueAtTime(0.001, now);
    lowGain.gain.linearRampToValueAtTime(0.16 * gainScale, now + 0.03);
    lowGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    lowNoise.connect(lowFilter);
    lowFilter.connect(lowGain);
    lowGain.connect(this.out(ctx));
    lowNoise.start(now);
    lowNoise.stop(now + dur);

    // Contact tick: the first touch of metal on metal before the scrape.
    const tick = ctx.createOscillator();
    const tickGain = ctx.createGain();
    tick.type = 'sine';
    tick.frequency.setValueAtTime(3400 + Math.random() * 400, now);
    tickGain.gain.setValueAtTime(0.13 * gainScale, now);
    tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    tick.connect(tickGain);
    tickGain.connect(this.out(ctx));
    tick.start(now);
    tick.stop(now + 0.05);

    // Long thin metallic ring ("shing") trailing the scrape.
    const base = (1500 + Math.random() * 600) * (1 + detune);
    const partials = [1, 1.76, 2.54];
    partials.forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, now);
      osc.frequency.exponentialRampToValueAtTime(base * ratio * 0.96, now + 0.45);
      const peak = (0.11 - i * 0.03) * gainScale;
      oscGain.gain.setValueAtTime(peak, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(oscGain);
      oscGain.connect(this.out(ctx));
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }
}

export const soundFX = new SoundFXManager();

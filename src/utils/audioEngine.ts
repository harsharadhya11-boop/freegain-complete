import type { AmbientSound } from '../types/regain';

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSound: AmbientSound = 'none';
  private volume = 0.45;
  private intervalIds: number[] = [];

  private ensureContext(): AudioContext | null {
    try {
      if (typeof window === 'undefined') return null;
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
      } catch {
        // Ignore audio scheduling errors
      }
    }
  }

  public stop(): void {
    this.intervalIds.forEach((id) => window.clearInterval(id));
    this.intervalIds = [];
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    });
    this.activeNodes = [];
    this.activeSound = 'none';
  }

  public play(sound: AmbientSound, volume?: number): void {
    if (typeof volume === 'number') {
      this.volume = Math.max(0, Math.min(1, volume));
    }
    if (sound === this.activeSound) {
      this.setVolume(this.volume);
      return;
    }
    this.stop();
    if (sound === 'none') return;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.value = this.volume;
    this.activeSound = sound;

    try {
      switch (sound) {
        case 'whitenoise':
          this.startFilteredNoise(ctx, 1800, 'lowpass', 0.22);
          break;
        case 'rain':
          this.startRain(ctx);
          break;
        case 'space':
          this.startSpaceDrone(ctx);
          break;
        case 'binaural':
          this.startBinaural(ctx);
          break;
        case 'lofi':
          this.startLofiChords(ctx);
          break;
      }
    } catch {
      this.stop();
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec = 2): AudioBuffer {
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink/brown blend for warmth
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.2;
    }
    return buffer;
  }

  private startFilteredNoise(
    ctx: AudioContext,
    cutoffHz: number,
    type: BiquadFilterType,
    gainLevel: number,
  ): void {
    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx, 3);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoffHz;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = gainLevel;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain!);
    source.start();

    this.activeNodes.push(source, filter, gain);
  }

  private startRain(ctx: AudioContext): void {
    // Low steady body
    this.startFilteredNoise(ctx, 680, 'lowpass', 0.28);
    // Crisp rain shimmer
    const source = ctx.createBufferSource();
    source.buffer = this.createNoiseBuffer(ctx, 2.5);
    source.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2400;
    bp.Q.value = 0.9;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.18;
    lfoGain.gain.value = 450;
    lfo.connect(lfoGain);
    lfoGain.connect(bp.frequency);

    const gain = ctx.createGain();
    gain.gain.value = 0.11;

    source.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain!);
    source.start();
    lfo.start();

    this.activeNodes.push(source, bp, lfo, lfoGain, gain);
  }

  private startSpaceDrone(ctx: AudioContext): void {
    const freqs = [65.41, 98.0, 130.81]; // C2, G2, C3 calm fifths
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260 + idx * 80;

      const gain = ctx.createGain();
      gain.gain.value = idx === 0 ? 0.18 : 0.06;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start();

      this.activeNodes.push(osc, filter, gain);
    });
  }

  private startBinaural(ctx: AudioContext): void {
    // 40Hz gamma focus beat? Better calm 10Hz alpha focus beat around 200Hz
    const leftOsc = ctx.createOscillator();
    const rightOsc = ctx.createOscillator();
    leftOsc.type = 'sine';
    rightOsc.type = 'sine';
    leftOsc.frequency.value = 200;
    rightOsc.frequency.value = 210;

    const leftPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const rightPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    const gain = ctx.createGain();
    gain.gain.value = 0.12;

    if (leftPan && rightPan) {
      leftPan.pan.value = -0.85;
      rightPan.pan.value = 0.85;
      leftOsc.connect(leftPan);
      rightOsc.connect(rightPan);
      leftPan.connect(gain);
      rightPan.connect(gain);
      this.activeNodes.push(leftPan, rightPan);
    } else {
      leftOsc.connect(gain);
      rightOsc.connect(gain);
    }

    gain.connect(this.masterGain!);
    leftOsc.start();
    rightOsc.start();
    this.activeNodes.push(leftOsc, rightOsc, gain);
  }

  private startLofiChords(ctx: AudioContext): void {
    // Warm vinyl crackle bed
    this.startFilteredNoise(ctx, 500, 'lowpass', 0.06);

    // Gentle maj7 chord progression cycled slowly
    const chords = [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ];
    let step = 0;

    const playChord = () => {
      if (!this.ctx || !this.masterGain || this.activeSound !== 'lofi') return;
      const now = this.ctx.currentTime;
      const notes = chords[step % chords.length];
      step += 1;

      notes.forEach((freq) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 720;

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.045, now + 0.8);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + 3.8);
      });
    };

    playChord();
    const id = window.setInterval(playChord, 3800);
    this.intervalIds.push(id);
  }

  public playCompletionChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;

        const env = ctx.createGain();
        const t = now + idx * 0.12;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.14, t + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);

        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.9);
      });
    } catch {
      // Fail gracefully
    }
  }
}

export const audioEngine = new AmbientAudioEngine();

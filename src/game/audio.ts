import type { OreId } from './types';

const ORE_PITCH_MAP: Record<OreId, number> = {
  coal: 330,
  tin: 392,
  iron: 440,
  copper: 494,
  silver: 587,
  gold: 659,
  cobalt: 740,
  platinum: 880,
};

export class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastDrillPulse = 0;
  private lastThrustPulse = 0;
  private lastRockClank = 0;
  private lastRockRumble = 0;
  private lastFuseTick = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playDrillPulse(layerIndex: number): void {
    const now = performance.now();
    if (now - this.lastDrillPulse < 85) return;
    this.lastDrillPulse = now;
    // Denser deeper layers rumble at a slightly lower, grittier pitch
    const baseFreq = Math.max(68, 124 - (layerIndex - 1) * 16);
    this.playTone(baseFreq, baseFreq * 0.72, 0.075, 'sawtooth', 0.045);
  }

  public playThrustPulse(): void {
    const now = performance.now();
    if (now - this.lastThrustPulse < 70) return;
    this.lastThrustPulse = now;
    this.playTone(150 + Math.random() * 35, 95, 0.065, 'triangle', 0.032);
  }

  public playDirtBreak(layerIndex: number): void {
    const base = Math.max(95, 160 - (layerIndex - 1) * 18);
    this.playTone(base, 55, 0.09, 'square', 0.045);
  }

  public playRockClank(): void {
    const now = performance.now();
    if (now - this.lastRockClank < 210) return;
    this.lastRockClank = now;
    this.playTone(340, 120, 0.07, 'triangle', 0.05, 0);
    this.playTone(580, 260, 0.05, 'square', 0.03, 0.015);
  }

  public playRockRumble(): void {
    const now = performance.now();
    if (now - this.lastRockRumble < 160) return;
    this.lastRockRumble = now;
    this.playTone(92 + Math.random() * 18, 62, 0.11, 'triangle', 0.04);
  }

  public playRockImpact(): void {
    this.playTone(115, 36, 0.19, 'sawtooth', 0.085, 0);
    this.playTone(74, 30, 0.22, 'triangle', 0.09, 0.02);
  }

  public playRigCrush(): void {
    this.playTone(150, 32, 0.28, 'sawtooth', 0.1, 0);
    this.playTone(220, 48, 0.24, 'square', 0.075, 0.04);
    this.playTone(95, 28, 0.32, 'triangle', 0.09, 0.08);
  }

  public playFuseTick(urgent: boolean): void {
    const now = performance.now();
    const interval = urgent ? 180 : 320;
    if (now - this.lastFuseTick < interval) return;
    this.lastFuseTick = now;
    const freq = urgent ? 920 : 660;
    this.playTone(freq, freq * 0.8, 0.04, 'square', 0.032);
  }

  public playExplosion(): void {
    this.playTone(135, 24, 0.42, 'sawtooth', 0.13, 0);
    this.playTone(88, 20, 0.48, 'triangle', 0.14, 0.02);
    this.playTone(210, 38, 0.28, 'square', 0.08, 0.04);
  }

  public playOreCollect(oreId: OreId): void {
    const root = ORE_PITCH_MAP[oreId] || 440;
    this.playTone(root, root * 1.02, 0.09, 'square', 0.055, 0);
    this.playTone(root * 1.25, root * 1.26, 0.11, 'square', 0.055, 0.065);
    if (oreId === 'gold' || oreId === 'cobalt' || oreId === 'platinum') {
      this.playTone(root * 1.5, root * 1.52, 0.15, 'triangle', 0.065, 0.13);
    }
  }

  public playCargoFull(): void {
    this.playTone(220, 180, 0.1, 'sawtooth', 0.045, 0);
    this.playTone(175, 140, 0.12, 'sawtooth', 0.045, 0.1);
  }

  public playSellChime(): void {
    this.playTone(523.25, 523.25, 0.08, 'square', 0.055, 0);
    this.playTone(659.25, 659.25, 0.08, 'square', 0.055, 0.07);
    this.playTone(783.99, 783.99, 0.1, 'square', 0.055, 0.14);
    this.playTone(1046.5, 1046.5, 0.18, 'triangle', 0.07, 0.21);
  }

  public playRefuel(): void {
    this.playTone(260, 480, 0.18, 'triangle', 0.055, 0);
    this.playTone(480, 620, 0.14, 'triangle', 0.05, 0.14);
  }

  public playUpgrade(): void {
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.11, 'square', 0.055, idx * 0.075);
    });
  }

  public playTeleport(): void {
    this.playTone(280, 960, 0.25, 'sine', 0.06, 0);
    this.playTone(420, 1280, 0.22, 'triangle', 0.05, 0.08);
  }

  public playUiClick(): void {
    this.playTone(520, 420, 0.04, 'square', 0.03);
  }
}

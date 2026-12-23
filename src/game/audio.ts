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

// MIDI note number to Hz helper
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 16-Bit Techno / Melodic Dubstep track (136 BPM, 16th-note grid, 8 bars = 128 steps)
// Key of D Minor: Bars 0-3 = driving 4-on-the-floor Techno pulse + buildup;
//                 Bars 4-7 = half-time Dubstep LFO wobble bass drop + 16-bit electro lead
const BPM = 136;
const STEP_DURATION = 60 / BPM / 4; // 1 sixteenth-note (~0.1103s)
const TOTAL_STEPS = 128;

// 8-bar D Minor progression: Dm -> Bb -> F -> C | Dm -> Gm -> Bb -> A7
// Each bar: [subMidi, bassMidi, arp0, arp1, arp2, arp3]
const BAR_CHORDS: ReadonlyArray<[number, number, number, number, number, number]> = [
  // Bars 0-3: Driving Techno Groove
  [38, 50, 62, 65, 69, 74], // Dm
  [34, 46, 58, 62, 65, 70], // Bb
  [41, 53, 60, 65, 69, 72], // F
  [36, 48, 60, 64, 67, 72], // C
  // Bars 4-7: Half-Time Dubstep Wobble Drop
  [38, 50, 62, 65, 69, 74], // Dm
  [43, 55, 62, 67, 70, 74], // Gm
  [34, 46, 58, 62, 65, 70], // Bb
  [33, 45, 61, 64, 69, 73], // A7
];

// 16-bit electro lead hook across 128 sixteenth-note steps (0 = rest)
const LEAD_PATTERN: number[] = [
  // Bar 0 (Dm) — sparse techno pulse plucks
  74, 0, 0, 77, 0, 0, 81, 0, 74, 0, 0, 72, 74, 0, 0, 0,
  // Bar 1 (Bb)
  70, 0, 0, 74, 0, 0, 77, 0, 81, 0, 0, 77, 74, 0, 0, 0,
  // Bar 2 (F)
  72, 0, 0, 77, 0, 0, 81, 0, 84, 0, 0, 81, 77, 0, 0, 0,
  // Bar 3 (C — rising buildup into drop)
  76, 0, 79, 0, 81, 0, 84, 0, 86, 0, 84, 86, 88, 0, 0, 0,

  // Bar 4 (Dm — Dubstep Drop Hook)
  86, 0, 0, 84, 81, 0, 77, 0, 74, 0, 77, 81, 0, 77, 74, 0,
  // Bar 5 (Gm)
  79, 0, 0, 82, 86, 0, 82, 0, 79, 0, 77, 74, 0, 0, 77, 0,
  // Bar 6 (Bb)
  82, 0, 0, 81, 77, 0, 74, 0, 77, 0, 81, 82, 0, 86, 84, 0,
  // Bar 7 (A7 — intense electro turnaround)
  81, 0, 85, 0, 88, 0, 85, 81, 85, 0, 81, 79, 76, 0, 73, 0,
];

// Dubstep wobble bass events for Bars 4-7: [stepInBar, durationSteps, wobbleRateMultiplier, pitchOffsetSemitones]
// wobbleRateMultiplier: cycles per quarter-note beat (e.g. 2 = 8th-note wub, 3 = triplet wub, 4 = 16th growl)
const DROP_WOBBLE_EVENTS: ReadonlyArray<ReadonlyArray<[number, number, number, number]>> = [
  // Bar 4 (Dm)
  [
    [0, 4, 2, 0],
    [4, 4, 3, 0],
    [8, 4, 2, 3],
    [12, 4, 4, 0],
  ],
  // Bar 5 (Gm)
  [
    [0, 6, 2, 0],
    [6, 2, 4, 3],
    [8, 4, 3, 0],
    [12, 4, 2, -2],
  ],
  // Bar 6 (Bb)
  [
    [0, 4, 2, 0],
    [4, 4, 4, 2],
    [8, 4, 2, 0],
    [12, 4, 3, 5],
  ],
  // Bar 7 (A7)
  [
    [0, 4, 3, 0],
    [4, 4, 2, 3],
    [8, 4, 4, 0],
    [12, 4, 6, 1],
  ],
];

const MUSIC_VOLUME = 0.25;
const VOLUME_STORAGE_KEY = 'deep_seam_volume_v1';

function loadSavedVolume(): number {
  try {
    if (typeof window === 'undefined') return 0.75;
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw === null) return 0.75;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.min(1, parsed));
    }
  } catch {
    // Ignore storage errors
  }
  return 0.75;
}

export class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicMasterGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private masterVolume = loadSavedVolume();
  private lastNonZeroVolume = this.masterVolume > 0.01 ? this.masterVolume : 0.75;
  private muted = this.masterVolume <= 0;
  private musicWanted = false;
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private unlockHandler: (() => void) | null = null;

  private lastDrillPulse = 0;
  private lastThrustPulse = 0;
  private lastRockClank = 0;
  private lastRockRumble = 0;
  private lastFuseTick = 0;

  public isMuted(): boolean {
    return this.muted || this.masterVolume <= 0;
  }

  public getVolume(): number {
    return this.muted ? 0 : this.masterVolume;
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.masterVolume = clamped;
    if (clamped > 0.01) {
      this.lastNonZeroVolume = clamped;
      this.muted = false;
      if (this.musicWanted) {
        this.tryBeginMusicPlayback();
      }
    } else {
      this.muted = true;
    }
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
    this.syncOutputGain();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted && this.masterVolume <= 0.01) {
      this.masterVolume = this.lastNonZeroVolume;
    }
    this.syncOutputGain();
  }

  public toggleMute(): boolean {
    if (this.isMuted()) {
      this.muted = false;
      if (this.masterVolume <= 0.01) {
        this.masterVolume = this.lastNonZeroVolume;
      }
      if (this.musicWanted) {
        this.tryBeginMusicPlayback();
      }
    } else {
      this.muted = true;
    }
    this.syncOutputGain();
    return this.isMuted();
  }

  public startMusic(): void {
    this.musicWanted = true;
    this.tryBeginMusicPlayback();

    // Attach one-time browser autoplay unlock listeners in case the browser suspended AudioContext
    if (typeof window !== 'undefined' && !this.unlockHandler) {
      this.unlockHandler = () => {
        if (!this.musicWanted) return;
        const ctx = this.ensureContext(true);
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().then(() => {
            this.tryBeginMusicPlayback();
          }).catch(() => {});
        } else {
          this.tryBeginMusicPlayback();
        }
        if (ctx && ctx.state === 'running') {
          this.removeUnlockListeners();
        }
      };
      window.addEventListener('pointerdown', this.unlockHandler, { passive: true });
      window.addEventListener('keydown', this.unlockHandler, { passive: true });
    }
  }

  public stopMusic(): void {
    this.musicWanted = false;
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.removeUnlockListeners();
    this.syncOutputGain();
  }

  public destroy(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.musicMasterGain = null;
      this.musicFilter = null;
      this.noiseBuffer = null;
    }
  }

  private removeUnlockListeners(): void {
    if (typeof window !== 'undefined' && this.unlockHandler) {
      window.removeEventListener('pointerdown', this.unlockHandler);
      window.removeEventListener('keydown', this.unlockHandler);
      this.unlockHandler = null;
    }
  }

  private ensureContext(allowWhenMuted = false): AudioContext | null {
    if (this.isMuted() && !allowWhenMuted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Master volume bus controlling both music and SFX
      const master = this.ctx.createGain();
      master.gain.value = this.isMuted() ? 0.0001 : this.masterVolume;
      master.connect(this.ctx.destination);
      this.masterGain = master;

      // Smooth master low-pass bus to keep 16-bit techno/dubstep punchy without harshness
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3800;
      filter.Q.value = 0.65;

      const musicGain = this.ctx.createGain();
      musicGain.gain.value = this.musicWanted ? MUSIC_VOLUME : 0.0001;

      filter.connect(musicGain);
      musicGain.connect(master);

      this.musicFilter = filter;
      this.musicMasterGain = musicGain;
      this.noiseBuffer = this.createSoftNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended' && !this.isMuted()) {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private syncOutputGain(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      const masterTarget = this.isMuted() ? 0.0001 : this.masterVolume;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.025);
    }
    if (this.musicMasterGain) {
      const musicTarget = !this.musicWanted ? 0.0001 : MUSIC_VOLUME;
      this.musicMasterGain.gain.cancelScheduledValues(now);
      this.musicMasterGain.gain.setTargetAtTime(musicTarget, now, 0.03);
    }
  }

  private tryBeginMusicPlayback(): void {
    if (typeof window === 'undefined' || !this.musicWanted) return;
    const ctx = this.ensureContext(true);
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.musicWanted && ctx.state === 'running') {
          this.removeUnlockListeners();
          this.startSchedulerLoop(ctx);
        }
      }).catch(() => {});
      return;
    }

    this.removeUnlockListeners();
    this.startSchedulerLoop(ctx);
  }

  private startSchedulerLoop(ctx: AudioContext): void {
    if (this.schedulerId !== null) return;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.syncOutputGain();

    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || !this.musicWanted || this.ctx.state !== 'running') return;
      // Recover cleanly if tab was backgrounded
      if (this.nextStepTime < this.ctx.currentTime - 0.5) {
        this.nextStepTime = this.ctx.currentTime + 0.05;
      }
      const lookahead = 0.16;
      while (this.nextStepTime < this.ctx.currentTime + lookahead) {
        if (!this.isMuted()) {
          this.scheduleMusicStep(this.ctx, this.currentStep, this.nextStepTime);
        }
        this.nextStepTime += STEP_DURATION;
        this.currentStep = (this.currentStep + 1) % TOTAL_STEPS;
      }
    }, 45);
  }

  private scheduleMusicStep(ctx: AudioContext, step: number, time: number): void {
    if (!this.musicFilter) return;

    const barIdx = Math.floor(step / 16);
    const stepInBar = step % 16;
    const chord = BAR_CHORDS[barIdx];
    const isDrop = barIdx >= 4;

    // 1. 16-Bit Electro Lead Synth
    const leadMidi = LEAD_PATTERN[step];
    if (leadMidi > 0) {
      const nextIsRest = LEAD_PATTERN[(step + 1) % TOTAL_STEPS] === 0;
      const dur = nextIsRest ? STEP_DURATION * 1.9 : STEP_DURATION * 0.95;
      this.scheduleElectroPluck(
        ctx,
        midiToFreq(leadMidi),
        time,
        dur,
        isDrop ? 'square' : 'sawtooth',
        isDrop ? 0.095 : 0.075,
        isDrop ? 3200 : 2200
      );
    }

    // 2. Hypnotic 16th-Note Acid Techno Arp (subtle shimmer underneath)
    const arpSeq = [0, 1, 2, 3, 2, 1, 3, 2];
    const arpMidi = chord[2 + arpSeq[stepInBar % 8]];
    if (!isDrop || stepInBar % 2 === 0) {
      this.scheduleElectroPluck(
        ctx,
        midiToFreq(arpMidi),
        time,
        STEP_DURATION * 0.72,
        'triangle',
        isDrop ? 0.05 : 0.058,
        2600
      );
    }

    // 3. Bass Engine: Driving Acid Techno Bass (Bars 0-3) vs LFO Dubstep Wobble Drop (Bars 4-7)
    if (!isDrop) {
      // Rolling off-beat & syncopated 16th techno bassline
      const technoBassAccent =
        stepInBar === 0 ||
        stepInBar === 2 ||
        stepInBar === 3 ||
        stepInBar === 6 ||
        stepInBar === 8 ||
        stepInBar === 10 ||
        stepInBar === 11 ||
        stepInBar === 14;
      if (technoBassAccent) {
        const octaveBump = stepInBar === 2 || stepInBar === 10 || stepInBar === 14 ? 12 : 0;
        const freq = midiToFreq(chord[0] + octaveBump);
        this.scheduleAcidBass(ctx, freq, time, STEP_DURATION * 0.92, octaveBump > 0 ? 0.12 : 0.16);
      }
    } else {
      // Half-Time Dubstep LFO Wobble Bass + Clean Sub
      const dropBarEvents = DROP_WOBBLE_EVENTS[barIdx - 4];
      for (const [evStep, evLenSteps, wobbleMult, semiOffset] of dropBarEvents) {
        if (evStep === stepInBar) {
          const baseFreq = midiToFreq(chord[0] + semiOffset);
          const dur = evLenSteps * STEP_DURATION * 0.96;
          const beatsPerSec = BPM / 60;
          const lfoHz = beatsPerSec * wobbleMult;
          this.scheduleWobbleBass(ctx, baseFreq, time, dur, lfoHz);
          break;
        }
      }
    }

    // 4. Drums: 4-on-the-Floor Techno (Bars 0-3) vs Half-Time Dubstep Beat (Bars 4-7)
    if (!isDrop) {
      // Punchy 4-on-the-floor kick
      if (stepInBar % 4 === 0) {
        this.scheduleTechnoKick(ctx, time, 0.21);
      }
      // Snare/clap on beats 2 & 4 + accelerating buildup snare roll on Bar 3
      if (barIdx === 3 && stepInBar >= 8) {
        if (stepInBar < 12 ? stepInBar % 2 === 0 : true) {
          this.scheduleDubstepSnare(ctx, time, 0.08 + (stepInBar - 8) * 0.012);
        }
      } else if (stepInBar === 4 || stepInBar === 12) {
        this.scheduleDubstepSnare(ctx, time, 0.11);
      }
      // Crisp off-beat techno hi-hat
      if (stepInBar % 4 === 2) {
        this.scheduleTechnoHat(ctx, time, stepInBar === 14);
      } else if (stepInBar % 2 === 1) {
        this.scheduleTechnoHat(ctx, time, false, 0.018);
      }
    } else {
      // Half-time dubstep kick (beat 1 + syncopated kicks)
      if (stepInBar === 0 || stepInBar === 6 || (barIdx % 2 === 1 && stepInBar === 10)) {
        this.scheduleTechnoKick(ctx, time, 0.24);
      }
      // Big snappy half-time dubstep snare right on beat 3 (step 8)
      if (stepInBar === 8) {
        this.scheduleDubstepSnare(ctx, time, 0.18);
      }
      // Syncopated dubstep hi-hat ticks & shimmer
      if (stepInBar % 2 === 0) {
        this.scheduleTechnoHat(ctx, time, stepInBar === 14, 0.032);
      } else if (stepInBar === 11 || stepInBar === 15) {
        this.scheduleTechnoHat(ctx, time, false, 0.024);
      }
    }
  }

  private scheduleElectroPluck(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    peakVolume: number,
    cutoffStart: number
  ): void {
    if (!this.musicFilter) return;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoffStart, startTime);
    filt.frequency.exponentialRampToValueAtTime(520, startTime + duration);
    filt.Q.value = 2.0;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakVolume, startTime + 0.008);
    env.gain.exponentialRampToValueAtTime(peakVolume * 0.35, startTime + duration * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filt);
    filt.connect(env);
    env.connect(this.musicFilter);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private scheduleAcidBass(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakVolume: number
  ): void {
    if (!this.musicFilter) return;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, startTime);

    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1400, startTime);
    filt.frequency.exponentialRampToValueAtTime(220, startTime + duration);
    filt.Q.value = 4.2;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakVolume, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filt);
    filt.connect(env);
    env.connect(this.musicFilter);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private scheduleWobbleBass(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    lfoHz: number
  ): void {
    if (!this.musicFilter) return;

    // 1. Gritty 16-bit wobble sawtooth + slightly detuned square
    const saw = ctx.createOscillator();
    const sqr = ctx.createOscillator();
    saw.type = 'sawtooth';
    sqr.type = 'square';
    saw.frequency.setValueAtTime(freq, startTime);
    sqr.frequency.setValueAtTime(freq * 1.004, startTime);

    const wobbleFilter = ctx.createBiquadFilter();
    wobbleFilter.type = 'lowpass';
    wobbleFilter.frequency.setValueAtTime(620, startTime);
    wobbleFilter.Q.value = 5.2;

    // Tempo-synced LFO sweeping filter cutoff ("wub-wub-wub")
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(lfoHz, startTime);
    lfoGain.gain.setValueAtTime(480, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(wobbleFilter.frequency);

    const wobbleEnv = ctx.createGain();
    wobbleEnv.gain.setValueAtTime(0.0001, startTime);
    wobbleEnv.gain.linearRampToValueAtTime(0.14, startTime + 0.015);
    wobbleEnv.gain.setValueAtTime(0.13, startTime + Math.max(0.02, duration - 0.03));
    wobbleEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    saw.connect(wobbleFilter);
    sqr.connect(wobbleFilter);
    wobbleFilter.connect(wobbleEnv);
    wobbleEnv.connect(this.musicFilter);

    // 2. Clean sub-bass sine underneath for smooth low-end weight
    const sub = ctx.createOscillator();
    const subEnv = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, startTime);
    subEnv.gain.setValueAtTime(0.0001, startTime);
    subEnv.gain.linearRampToValueAtTime(0.16, startTime + 0.012);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    sub.connect(subEnv);
    subEnv.connect(this.musicFilter);

    saw.start(startTime);
    sqr.start(startTime);
    lfo.start(startTime);
    sub.start(startTime);

    const stopAt = startTime + duration + 0.02;
    saw.stop(stopAt);
    sqr.stop(stopAt);
    lfo.stop(stopAt);
    sub.stop(stopAt);
  }

  private scheduleTechnoKick(ctx: AudioContext, startTime: number, peakVolume: number): void {
    if (!this.musicFilter) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.11);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakVolume, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);

    osc.connect(env);
    env.connect(this.musicFilter);
    osc.start(startTime);
    osc.stop(startTime + 0.15);
  }

  private scheduleDubstepSnare(ctx: AudioContext, startTime: number, peakVolume: number): void {
    if (!this.musicFilter || !this.noiseBuffer) return;

    // Punchy tonal body
    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(220, startTime);
    body.frequency.exponentialRampToValueAtTime(115, startTime + 0.08);
    bodyEnv.gain.setValueAtTime(0.0001, startTime);
    bodyEnv.gain.linearRampToValueAtTime(peakVolume * 0.7, startTime + 0.003);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    body.connect(bodyEnv);
    bodyEnv.connect(this.musicFilter);
    body.start(startTime);
    body.stop(startTime + 0.1);

    // Snappy bandpass noise crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 0.8;

    const noiseEnv = ctx.createGain();
    noiseEnv.gain.setValueAtTime(0.0001, startTime);
    noiseEnv.gain.linearRampToValueAtTime(peakVolume, startTime + 0.004);
    noiseEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.13);

    noise.connect(bp);
    bp.connect(noiseEnv);
    noiseEnv.connect(this.musicFilter);
    noise.start(startTime);
    noise.stop(startTime + 0.14);
  }

  private scheduleTechnoHat(
    ctx: AudioContext,
    startTime: number,
    open: boolean,
    peakVolume = 0.042
  ): void {
    if (!this.musicFilter || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5800;

    const dur = open ? 0.11 : 0.036;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakVolume, startTime + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(hp);
    hp.connect(env);
    env.connect(this.musicFilter);

    src.start(startTime);
    src.stop(startTime + dur + 0.01);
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
    gain.connect(this.masterGain || ctx.destination);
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

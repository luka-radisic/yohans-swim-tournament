export type MusicMode = "none" | "menu" | "race" | "final_lap" | "victory";

export type VoiceId =
  | "tessa-go"
  | "tessa-wings"
  | "tessa-bawi"
  | "tessa-dive"
  | "tessa-champ"
  | "tessa-proud"
  | "ref-marks"
  | "ref-start"
  | "ref-turn"
  | "ref-final"
  | "ref-gold"
  | "ref-record";

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
  B5: 987.77,
  C6: 1046.5,
};

// Yohan plays Piano & Drums! Original uplifting 16-bit synth-piano + crisp drums grooves
const MENU_MELODY = [
  "E5", "", "G5", "A5", "G5", "", "E5", "D5",
  "C5", "", "D5", "E5", "G5", "", "", "",
  "A5", "", "G5", "E5", "D5", "", "C5", "D5",
  "E5", "G5", "A5", "", "G5", "", "", "",
];
const MENU_BASS = [
  "C3", "", "G3", "", "C3", "", "G3", "",
  "F3", "", "C4", "", "G3", "", "D3", "",
  "A3", "", "E3", "", "F3", "", "C3", "",
  "G3", "", "D3", "", "G3", "", "B3", "",
];

const RACE_MELODY = [
  "C5", "E5", "G5", "", "A5", "G5", "E5", "C5",
  "D5", "F5", "A5", "", "G5", "", "E5", "",
  "C5", "E5", "G5", "C6", "B5", "A5", "G5", "E5",
  "F5", "G5", "A5", "B5", "C6", "", "G5", "",
];
const RACE_BASS = [
  "C3", "C3", "G3", "C3", "A3", "A3", "E3", "A3",
  "F3", "F3", "C4", "F3", "G3", "G3", "D3", "G3",
  "C3", "C3", "G3", "C3", "A3", "A3", "E3", "A3",
  "F3", "G3", "A3", "B3", "C4", "G3", "E3", "G3",
];

const VICTORY_MELODY = [
  "C5", "E5", "G5", "C6", "", "G5", "A5", "C6",
  "", "B5", "A5", "G5", "A5", "", "G5", "",
  "F5", "A5", "C6", "", "G5", "B5", "D5", "G5",
  "C6", "", "G5", "E5", "C6", "", "", "",
];

class SwimAudioEngine {
  private ctx: AudioContext | null = null;
  private musicBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private soundEnabled = true;
  private musicEnabled = true;
  private voicesEnabled = true;

  private musicMode: MusicMode = "none";
  private stepIndex = 0;
  private seqTimer: number | null = null;
  private underwaterMuffled = false;

  private voiceCache = new Map<VoiceId, HTMLAudioElement>();
  private lastVoiceTime = 0;
  private currentVoice: HTMLAudioElement | null = null;

  public configure(opts: {
    soundEnabled?: boolean;
    musicEnabled?: boolean;
    voicesEnabled?: boolean;
  }): void {
    if (opts.soundEnabled !== undefined) this.soundEnabled = opts.soundEnabled;
    if (opts.musicEnabled !== undefined) {
      this.musicEnabled = opts.musicEnabled;
      if (!this.musicEnabled) {
        this.stopSequencer();
      } else if (this.musicMode !== "none") {
        this.startSequencer();
      }
    }
    if (opts.voicesEnabled !== undefined) this.voicesEnabled = opts.voicesEnabled;
  }

  public unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = "lowpass";
      this.musicFilter.frequency.value = 18000;
      this.musicFilter.Q.value = 1.2;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.22;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.45;

      this.musicBus.connect(this.musicFilter);
      this.musicFilter.connect(this.ctx.destination);
      this.sfxBus.connect(this.ctx.destination);

      // White noise buffer for splashes & drums
      const len = this.ctx.sampleRate * 1.0;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  public setUnderwater(underwater: boolean): void {
    if (this.underwaterMuffled === underwater) return;
    this.underwaterMuffled = underwater;
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const targetFreq = underwater ? 580 : 18000;
    this.musicFilter.frequency.cancelScheduledValues(now);
    this.musicFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
  }

  public setMusic(mode: MusicMode): void {
    if (this.musicMode === mode && this.seqTimer !== null) return;
    this.musicMode = mode;
    this.stepIndex = 0;
    this.stopSequencer();
    if (mode !== "none" && this.musicEnabled) {
      this.startSequencer();
    }
  }

  private stopSequencer(): void {
    if (this.seqTimer !== null) {
      window.clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
  }

  private startSequencer(): void {
    if (typeof window === "undefined") return;
    this.stopSequencer();
    const stepMs =
      this.musicMode === "final_lap"
        ? 102
        : this.musicMode === "race"
          ? 114
          : this.musicMode === "victory"
            ? 125
            : 140;

    this.seqTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== "running") return;
      this.playMusicStep(this.stepIndex);
      this.stepIndex = (this.stepIndex + 1) % 32;
    }, stepMs);
  }

  private playMusicStep(step: number): void {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;

    const melodyArr =
      this.musicMode === "menu"
        ? MENU_MELODY
        : this.musicMode === "victory"
          ? VICTORY_MELODY
          : RACE_MELODY;
    const bassArr = this.musicMode === "menu" ? MENU_BASS : RACE_BASS;

    const melNote = melodyArr[step % melodyArr.length];
    const bassNote = bassArr[step % bassArr.length];

    // 16-bit Piano/Square Lead
    if (melNote && NOTE_FREQ[melNote]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = this.musicMode === "menu" ? "triangle" : "square";
      osc.frequency.setValueAtTime(NOTE_FREQ[melNote], now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(
        this.musicMode === "menu" ? 0.24 : 0.14,
        now + 0.01
      );
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + 0.17);
    }

    // Warm Bass Synth
    if (bassNote && NOTE_FREQ[bassNote]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(NOTE_FREQ[bassNote], now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // Punchy Drums (Yohan's COPVA Drums tribute!)
    if (this.musicMode !== "menu" || step % 2 === 0) {
      // Kick on beats 0, 4, 8, ...
      if (step % 4 === 0) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = "sine";
        kick.frequency.setValueAtTime(145, now);
        kick.frequency.exponentialRampToValueAtTime(42, now + 0.09);
        kGain.gain.setValueAtTime(0.36, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        kick.connect(kGain);
        kGain.connect(this.musicBus);
        kick.start(now);
        kick.stop(now + 0.12);
      }
      // Snare on off-beats 2, 6, 10...
      if (step % 4 === 2 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 1400;
        const sGain = this.ctx.createGain();
        sGain.gain.setValueAtTime(0.14, now);
        sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        src.connect(hp);
        hp.connect(sGain);
        sGain.connect(this.musicBus);
        src.start(now);
        src.stop(now + 0.08);
      }
      // Crisp hi-hat
      if (step % 2 === 1 && this.noiseBuffer && this.musicMode !== "menu") {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 6000;
        const hGain = this.ctx.createGain();
        hGain.gain.setValueAtTime(0.055, now);
        hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        src.connect(hp);
        hp.connect(hGain);
        hGain.connect(this.musicBus);
        src.start(now);
        src.stop(now + 0.035);
      }
    }
  }

  public playVoice(id: VoiceId, priority = false): void {
    if (!this.voicesEnabled || typeof window === "undefined") return;
    const now = performance.now();
    if (!priority && now - this.lastVoiceTime < 2200) return;

    let audio = this.voiceCache.get(id);
    if (!audio) {
      audio = new Audio(`/audio/voices/${id}.mp3`);
      audio.preload = "auto";
      this.voiceCache.set(id, audio);
    }

    if (priority && this.currentVoice && !this.currentVoice.paused) {
      this.currentVoice.pause();
      this.currentVoice.currentTime = 0;
    }

    this.lastVoiceTime = now;
    this.currentVoice = audio;
    audio.currentTime = 0;
    audio.volume = 0.92;
    audio.play().catch(() => {});
  }

  public preloadVoices(): void {
    if (typeof window === "undefined") return;
    const ids: VoiceId[] = [
      "ref-marks",
      "ref-start",
      "ref-turn",
      "ref-final",
      "ref-gold",
      "tessa-go",
      "tessa-wings",
      "tessa-bawi",
      "tessa-dive",
      "tessa-champ",
      "tessa-proud",
    ];
    for (const id of ids) {
      if (!this.voiceCache.has(id)) {
        const a = new Audio(`/audio/voices/${id}.mp3`);
        a.preload = "auto";
        this.voiceCache.set(id, a);
      }
    }
  }

  // --- Procedural Aquatic & Arcade SFX ---

  public playUiClick(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playWhistle(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(2650, now);
    lfo.frequency.value = 34;
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.03);
    g.gain.setValueAtTime(0.16, now + 0.28);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(g);
    g.connect(this.sfxBus);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.37);
    osc.stop(now + 0.37);
  }

  public playStartHorn(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    // Authentic Olympic electronic starting beep!
    [980, 1470].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? "sawtooth" : "square";
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.24, now);
      g.gain.setValueAtTime(0.22, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playFalseStart(): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playDiveSplash(big = true): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(big ? 950 : 1200, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + (big ? 0.42 : 0.25));
    bp.Q.value = 0.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(big ? 0.55 : 0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.46 : 0.28));

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.48);

    // Underwater plunge thud
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.25);
  }

  public playDolphinKick(perfect = false): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(perfect ? 260 : 185, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.16);

    if (perfect) {
      const chime = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      chime.type = "triangle";
      chime.frequency.setValueAtTime(660, now);
      chime.frequency.exponentialRampToValueAtTime(990, now + 0.08);
      cg.gain.setValueAtTime(0.11, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      chime.connect(cg);
      cg.connect(this.sfxBus);
      chime.start(now);
      chime.stop(now + 0.11);
    }
  }

  public playStroke(quality: "perfect" | "good" | "slip"): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Crisp water pull noise
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(
      quality === "perfect" ? 1350 : quality === "good" ? 1050 : 620,
      now
    );
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(quality === "slip" ? 0.14 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.13);

    // Musical feedback ping
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = quality === "slip" ? "sawtooth" : "triangle";
    if (quality === "perfect") {
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.07);
      og.gain.setValueAtTime(0.15, now);
    } else if (quality === "good") {
      osc.frequency.setValueAtTime(440, now);
      og.gain.setValueAtTime(0.09, now);
    } else {
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.linearRampToValueAtTime(125, now + 0.08);
      og.gain.setValueAtTime(0.11, now);
    }
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(og);
    og.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playFlipTurn(perfect: boolean): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const notes = perfect ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.15);
    });
    this.playDiveSplash(false);
  }

  public playTessaBoost(): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((f, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "square";
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playFinishFanfare(gold: boolean): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const notes = gold
      ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5]
      : [440, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "square";
      const t = now + i * 0.095;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.29);
    });
  }
}

export const audioEngine = new SwimAudioEngine();

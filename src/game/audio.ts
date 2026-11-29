export type MusicMode = "none" | "menu" | "race" | "final_lap" | "victory";

export type VoiceId =
  | "tessa-go"
  | "tessa-wings"
  | "tessa-bawi"
  | "tessa-dive"
  | "tessa-champ"
  | "tessa-proud"
  | "tessa-spam"
  | "tessa-flow"
  | "tessa-turn"
  | "tessa-false"
  | "ref-marks"
  | "ref-start"
  | "ref-turn"
  | "ref-final"
  | "ref-gold"
  | "ref-record"
  | "ref-splash"
  | "ref-breakout"
  | "ref-photo";

const MUSIC_FILES: Record<Exclude<MusicMode, "none">, string> = {
  menu: "/audio/music/menu-theme.mp3",
  race: "/audio/music/race-theme.mp3",
  final_lap: "/audio/music/final-lap.mp3",
  victory: "/audio/music/victory-fanfare.mp3",
};

// Pentatonic combo escalation scale (C5 Major Pentatonic!)
const PENTA_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];

class SwimAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();
  private activeSource: AudioBufferSourceNode | null = null;
  private musicMode: MusicMode = "none";
  private underwaterMuffled = false;
  private slowMoMuffled = false;

  private soundEnabled = true;
  private musicEnabled = true;
  private voicesEnabled = true;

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
        this.stopMusicSource();
      } else if (this.musicMode !== "none") {
        this.playMusicBuffer(this.musicMode);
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
      this.musicFilter.Q.value = 1.1;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.34;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.55;

      this.musicGain.connect(this.musicFilter);
      this.musicFilter.connect(this.ctx.destination);
      this.sfxBus.connect(this.ctx.destination);

      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      // Preload studio OST tracks right away
      this.preloadMusic();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  public getAudioTime(): number {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  private async loadTrack(mode: Exclude<MusicMode, "none">): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    const url = MUSIC_FILES[mode];
    if (this.musicBuffers.has(url)) return this.musicBuffers.get(url)!;
    if (this.loadingBuffers.has(url)) return null;
    this.loadingBuffers.add(url);
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.musicBuffers.set(url, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      this.loadingBuffers.delete(url);
    }
  }

  public preloadMusic(): void {
    (["menu", "race", "final_lap", "victory"] as const).forEach((m) => {
      void this.loadTrack(m);
    });
  }

  public setUnderwater(underwater: boolean): void {
    if (this.underwaterMuffled === underwater) return;
    this.underwaterMuffled = underwater;
    this.applyFilterState();
  }

  public setPhotoFinishSlowMo(active: boolean): void {
    if (this.slowMoMuffled === active) return;
    this.slowMoMuffled = active;
    this.applyFilterState();
  }

  private applyFilterState(): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const target = this.underwaterMuffled
      ? 540
      : this.slowMoMuffled
        ? 1350
        : 18000;
    this.musicFilter.frequency.cancelScheduledValues(now);
    this.musicFilter.frequency.setTargetAtTime(target, now, 0.08);
    if (this.activeSource) {
      this.activeSource.playbackRate.setTargetAtTime(
        this.slowMoMuffled ? 0.78 : 1.0,
        now,
        0.1
      );
    }
  }

  public setMusic(mode: MusicMode): void {
    if (this.musicMode === mode && this.activeSource) return;
    this.musicMode = mode;
    this.stopMusicSource();
    if (mode !== "none" && this.musicEnabled) {
      this.playMusicBuffer(mode);
    }
  }

  private stopMusicSource(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // already stopped
      }
      this.activeSource = null;
    }
  }

  private playMusicBuffer(mode: Exclude<MusicMode, "none">): void {
    this.unlock();
    if (!this.ctx || !this.musicGain) return;
    const url = MUSIC_FILES[mode];
    const cached = this.musicBuffers.get(url);
    if (cached) {
      this.startBufferLoop(cached, mode);
    } else {
      void this.loadTrack(mode).then((buf) => {
        if (buf && this.musicMode === mode && this.musicEnabled) {
          this.startBufferLoop(buf, mode);
        }
      });
    }
  }

  private startBufferLoop(buf: AudioBuffer, mode: Exclude<MusicMode, "none">): void {
    if (!this.ctx || !this.musicGain) return;
    this.stopMusicSource();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = mode !== "victory";
    src.connect(this.musicGain);
    src.start(0);
    this.activeSource = src;
    this.applyFilterState();
  }

  // ==================== VOICES ====================

  public preloadVoices(): void {
    if (typeof window === "undefined") return;
    const ids: VoiceId[] = [
      "ref-marks",
      "ref-start",
      "ref-turn",
      "ref-final",
      "ref-gold",
      "ref-splash",
      "ref-breakout",
      "ref-photo",
      "tessa-go",
      "tessa-wings",
      "tessa-bawi",
      "tessa-dive",
      "tessa-champ",
      "tessa-proud",
      "tessa-spam",
      "tessa-flow",
      "tessa-turn",
      "tessa-false",
    ];
    for (const id of ids) {
      if (!this.voiceCache.has(id)) {
        const a = new Audio(`/audio/voices/${id}.mp3`);
        a.preload = "auto";
        this.voiceCache.set(id, a);
      }
    }
  }

  public playVoice(id: VoiceId, priority = false): void {
    if (!this.voicesEnabled || typeof window === "undefined") return;
    const now = performance.now();
    if (!priority && now - this.lastVoiceTime < 2300) return;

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
    audio.volume = 0.94;
    audio.play().catch(() => {});
  }

  // ==================== AAA PROCEDURAL SFX ====================

  public playUiClick(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.045);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playUpgradeChime(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.05;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playWhistle(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoG = this.ctx.createGain();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(2680, now);
    lfo.frequency.value = 36;
    lfoG.gain.value = 115;
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.025);
    g.gain.setValueAtTime(0.16, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.sfxBus);
    lfo.start(now);
    osc.start(now);
    lfo.stop(now + 0.35);
    osc.stop(now + 0.35);
  }

  public playStartHorn(): void {
    if (!this.soundEnabled) return;
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    [980, 1470].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 0 ? "sawtooth" : "square";
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.24, now);
      g.gain.setValueAtTime(0.22, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  public playDiveSplash(big = true): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(big ? 1050 : 1350, now);
    bp.frequency.exponentialRampToValueAtTime(220, now + (big ? 0.44 : 0.24));
    bp.Q.value = 0.85;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(big ? 0.52 : 0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (big ? 0.48 : 0.26));
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.5);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(46, now + 0.22);
    sg.gain.setValueAtTime(0.32, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.25);
  }

  public playDolphinKick(perfect: boolean, combo = 1): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(perfect ? 250 : 180, now);
    sub.frequency.exponentialRampToValueAtTime(72, now + 0.14);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    sub.connect(g);
    g.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.16);

    if (perfect) {
      this.playComboPing(combo, 0.12);
    }
  }

  public playStrokeHit(
    tier: "PERFECT" | "GREAT" | "GOOD",
    combo: number
  ): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Clean laminar water catch swoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(
      tier === "PERFECT" ? 1550 : tier === "GREAT" ? 1200 : 950,
      now
    );
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(tier === "PERFECT" ? 0.25 : 0.19, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.12);

    // Ascending Pentatonic Euphoria Chime!
    if (tier === "PERFECT") {
      this.playComboPing(combo, 0.18);
    } else if (tier === "GREAT") {
      this.playComboPing(Math.max(0, combo - 2), 0.1);
    }
  }

  private playComboPing(combo: number, volume: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const idx = Math.min(combo, PENTA_SEMITONES.length - 1);
    const octaveBonus = combo >= 8 ? 0.5 : 0;
    const freq =
      523.25 * Math.pow(2, PENTA_SEMITONES[idx] / 12 + octaveBonus);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.09);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Unmistakable wet glug-slap + low-pass stall thud when player mashes or misses the mark!
   */
  public playCavitationStall(): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Choppy muffled froth slap
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(2200, now);
    lp.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.25);

    // Dissonant buzz warning
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.linearRampToValueAtTime(112, now + 0.18);
    og.gain.setValueAtTime(0.18, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(og);
    og.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.21);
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
      const t = now + idx * 0.04;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.19, t);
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
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.048;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.29);
    });
  }

  public playCameraShutter(): void {
    if (!this.soundEnabled || !this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2600;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.07);
  }
}

export const audioEngine = new SwimAudioEngine();

export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private envBus: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private buzzGain: GainNode | null = null;
  private freezeOsc: OscillatorNode | null = null;
  private freezeGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private silenced = false;
  private unlocked = false;
  private heartbeatAccum = 0;
  private breathAccum = 0;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.72;
    this.masterGain.connect(this.ctx.destination);

    // Environment bus so total silence cuts EVERY sound cleanly while close-ear breath can bypass
    this.envBus = this.ctx.createGain();
    this.envBus.gain.value = 1.0;
    this.envBus.connect(this.masterGain);

    // Pre-generate 2 seconds of white noise for hiss/thumps/clicks
    const length = this.ctx.sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    // Continuous dark sub-bass cell drone
    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.08;
    this.droneGain.connect(this.envBus);

    const droneA = this.ctx.createOscillator();
    droneA.type = 'sawtooth';
    droneA.frequency.value = 38.5;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 92;
    droneA.connect(lp);
    lp.connect(this.droneGain);
    droneA.start();

    const droneB = this.ctx.createOscillator();
    droneB.type = 'sine';
    droneB.frequency.value = 57.2;
    const bGain = this.ctx.createGain();
    bGain.gain.value = 0.35;
    droneB.connect(bGain);
    bGain.connect(this.droneGain);
    droneB.start();

    // Subtle ventilation hiss
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    hiss.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 1.4;
    const hissGain = this.ctx.createGain();
    hissGain.gain.value = 0.028;
    hiss.connect(bp);
    bp.connect(hissGain);
    hissGain.connect(this.envBus);
    hiss.start();

    // Red ceiling light electrical transformer buzzing (120Hz + harmonic)
    this.buzzGain = this.ctx.createGain();
    this.buzzGain.gain.value = 0.015;
    this.buzzGain.connect(this.envBus);

    const buzzOscA = this.ctx.createOscillator();
    buzzOscA.type = 'sawtooth';
    buzzOscA.frequency.value = 120;
    const buzzOscB = this.ctx.createOscillator();
    buzzOscB.type = 'square';
    buzzOscB.frequency.value = 60;
    const buzzFilter = this.ctx.createBiquadFilter();
    buzzFilter.type = 'bandpass';
    buzzFilter.frequency.value = 240;
    buzzFilter.Q.value = 2.2;
    buzzOscA.connect(buzzFilter);
    buzzOscB.connect(buzzFilter);
    buzzFilter.connect(this.buzzGain);
    buzzOscA.start();
    buzzOscB.start();

    // High-tension metallic ring when torch freezes Phantom
    this.freezeGain = this.ctx.createGain();
    this.freezeGain.gain.value = 0;
    this.freezeGain.connect(this.envBus);
    this.freezeOsc = this.ctx.createOscillator();
    this.freezeOsc.type = 'triangle';
    this.freezeOsc.frequency.value = 148;
    const fFilter = this.ctx.createBiquadFilter();
    fFilter.type = 'bandpass';
    fFilter.frequency.value = 280;
    fFilter.Q.value = 4;
    this.freezeOsc.connect(fFilter);
    fFilter.connect(this.freezeGain);
    this.freezeOsc.start();

    this.unlocked = true;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setTotalSilence(active: boolean): void {
    this.silenced = active;
    if (!this.ctx || !this.envBus) return;
    const now = this.ctx.currentTime;
    if (active) {
      this.envBus.gain.cancelScheduledValues(now);
      this.envBus.gain.setTargetAtTime(0.0, now, 0.025);
    } else {
      // Soft slow return after the close-ear breath
      this.envBus.gain.cancelScheduledValues(now);
      this.envBus.gain.setTargetAtTime(1.0, now + 0.35, 0.65);
    }
  }

  public updateTension(
    dangerLevel: number,
    isFrozen: boolean,
    isPlaying: boolean,
    redLightIntensity = 1,
    dt = 0.016,
  ): void {
    if (!this.ctx || !this.droneGain || !this.freezeGain) return;
    if (this.silenced) return;
    const now = this.ctx.currentTime;
    const targetDrone = isPlaying ? 0.08 + dangerLevel * 0.2 : 0.05;
    this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.12);

    const targetFreeze = isPlaying && isFrozen ? 0.065 + dangerLevel * 0.05 : 0;
    this.freezeGain.gain.setTargetAtTime(targetFreeze, now, 0.08);

    // Modulate red light electrical buzzing directly with bulb brightness
    if (this.buzzGain) {
      const bulbOnFactor = Math.max(0, Math.min(1, redLightIntensity / 4));
      const targetBuzz = isPlaying ? 0.008 + bulbOnFactor * 0.038 : 0.006 + bulbOnFactor * 0.014;
      this.buzzGain.gain.setTargetAtTime(targetBuzz, now, 0.04);
    }

    if (!isPlaying || this.muted) return;

    // Slow breathing (slightly faster when Phantom is close)
    const breathInterval = 4.3 - dangerLevel * 1.65;
    this.breathAccum += dt;
    if (this.breathAccum >= breathInterval) {
      this.breathAccum = 0;
      this.playSlowBreath(dangerLevel);
    }

    // Heartbeat gets faster and louder as Phantom approaches
    const beatInterval = 1.22 - dangerLevel * 0.86; // 1.22s far -> 0.36s very close
    this.heartbeatAccum += dt;
    if (this.heartbeatAccum >= beatInterval) {
      this.heartbeatAccum = 0;
      this.playHeartbeat(0.28 + dangerLevel * 0.72);
    }
  }

  public playCloseEarBreath(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Unsettling close-mic slow breath panned hard beside one ear (bypasses envBus silence!)
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(680, now);
    hp.frequency.linearRampToValueAtTime(1180, now + 0.65);
    hp.frequency.linearRampToValueAtTime(420, now + 2.15);
    hp.Q.value = 1.15;

    const sub = this.ctx.createBiquadFilter();
    sub.type = 'lowshelf';
    sub.frequency.value = 320;
    sub.gain.value = 8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.55);
    g.gain.linearRampToValueAtTime(0.06, now + 0.92);
    g.gain.linearRampToValueAtTime(0.32, now + 1.28);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);

    src.connect(hp);
    hp.connect(sub);
    sub.connect(g);

    if (typeof this.ctx.createStereoPanner === 'function') {
      const pan = this.ctx.createStereoPanner();
      pan.pan.value = Math.random() > 0.5 ? 0.86 : -0.86;
      g.connect(pan);
      pan.connect(this.masterGain);
    } else {
      g.connect(this.masterGain);
    }

    src.start(now);
    src.stop(now + 2.45);
  }

  public playSisterWhisper(): void {
    if (!this.ctx || !this.envBus || !this.noiseBuffer || this.muted || this.silenced) return;
    const now = this.ctx.currentTime;

    // Distant eerie breathy two-syllable whisper ("Bhai-ya...") echoing down the corridor
    const syllables: [number, number, number, number][] = [
      [0, 620, 980, 0.36],
      [0.34, 880, 520, 0.58],
    ];
    for (const [offset, fStart, fEnd, dur] of syllables) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(fStart, now + offset);
      bp.frequency.exponentialRampToValueAtTime(fEnd, now + offset + dur);
      bp.Q.value = 3.2;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.11, now + offset + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.envBus);
      src.start(now + offset);
      src.stop(now + offset + dur + 0.05);
    }

    // Subtle fragile distant tone under whisper
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(340, now + 0.88);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.linearRampToValueAtTime(0.022, now + 0.2);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
    osc.connect(og);
    og.connect(this.envBus);
    osc.start(now);
    osc.stop(now + 0.96);
  }

  public playRareStep(): void {
    if (!this.ctx || !this.envBus || this.muted || this.silenced) return;
    const now = this.ctx.currentTime;

    // Deep ominous single step thump + faint metallic chill
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(98, now);
    thump.frequency.exponentialRampToValueAtTime(26, now + 0.24);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.36, now + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    thump.connect(tg);
    tg.connect(this.envBus);
    thump.start(now);
    thump.stop(now + 0.3);

    const chill = this.ctx.createOscillator();
    chill.type = 'triangle';
    chill.frequency.setValueAtTime(196, now);
    chill.frequency.exponentialRampToValueAtTime(132, now + 0.42);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.09, now + 0.02);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    chill.connect(cg);
    cg.connect(this.envBus);
    chill.start(now);
    chill.stop(now + 0.48);
  }

  private playSlowBreath(dangerLevel: number): void {
    if (!this.ctx || !this.envBus || !this.noiseBuffer || this.muted || this.silenced) return;
    const now = this.ctx.currentTime;
    const vol = 0.042 + dangerLevel * 0.045;

    // Soft filtered noise inhale + exhale swell
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.linearRampToValueAtTime(520, now + 0.75);
    bp.frequency.linearRampToValueAtTime(260, now + 1.85);
    bp.Q.value = 1.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.62);
    g.gain.linearRampToValueAtTime(vol * 0.25, now + 1.0);
    g.gain.linearRampToValueAtTime(vol * 0.85, now + 1.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.95);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.envBus);
    src.start(now);
    src.stop(now + 2.0);
  }

  private playHeartbeat(intensity: number): void {
    if (!this.ctx || !this.envBus || this.muted || this.silenced) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));

    // Classic lub-dub dual low thump
    const beats: [number, number, number][] = [
      [0, 62, 0.26 * clamped],
      [0.16, 52, 0.18 * clamped],
    ];
    for (const [offset, freq, peak] of beats) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.12);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(peak, now + offset + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);

      osc.connect(g);
      g.connect(this.envBus);
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    }
  }

  public playPageTurn(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    bp.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.028);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.22);
  }

  public playBigHeadRoar(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (const freq of [72, 108, 146]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.68);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 0.68);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  }

  public playBigHeadStomp(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28 * clamped, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playTorchClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = on ? 2200 : 1450;
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  public playClockTick(isTock: boolean, intensity = 0): void {
    if (!this.ctx || !this.envBus || this.muted || this.silenced) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, intensity));
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isTock ? 690 + clamped * 60 : 880 + clamped * 80, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.032);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.042 + clamped * 0.068, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

    osc.connect(gain);
    gain.connect(this.envBus);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  public playPhantomStep(intensity: number): void {
    if (!this.ctx || !this.envBus || this.muted || this.silenced) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.15, Math.min(1, intensity));

    // Heavy dull sub thump
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.16);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24 * clamped, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.envBus);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playDoorRattle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.2);

    // Metallic low boom
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(112, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.18, now);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    osc.connect(lp);
    lp.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playDoorBreach(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Violent iron screech + slam
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + 0.65);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.linearRampToValueAtTime(0.62, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.75);

    const screech = this.ctx.createOscillator();
    screech.type = 'sawtooth';
    screech.frequency.setValueAtTime(420, now);
    screech.frequency.exponentialRampToValueAtTime(165, now + 0.52);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.22, now);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
    screech.connect(sGain);
    sGain.connect(this.masterGain);
    screech.start(now);
    screech.stop(now + 0.6);
  }

  public playGameOverScare(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Dissonant horror chord screech
    for (const freq of [138, 146, 311, 466, 659]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.58, now + 1.05);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.2);
    }

    // White noise burst impact
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(950, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.9);
  }

  public playFusePickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [520, 760];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, now + idx * 0.065);
      g.gain.linearRampToValueAtTime(0.16, now + idx * 0.065 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.16);
    });
  }

  public playBatteryRefill(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playDoorUnlockOpen(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Electric relay clunk + power hum
    const clunk = this.ctx.createOscillator();
    clunk.type = 'square';
    clunk.frequency.setValueAtTime(160, now);
    clunk.frequency.exponentialRampToValueAtTime(64, now + 0.12);
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.22, now);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    clunk.connect(cGain);
    cGain.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.16);

    // Green light chime
    const chime = this.ctx.createOscillator();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(440, now + 0.08);
    chime.frequency.setValueAtTime(660, now + 0.19);
    const chGain = this.ctx.createGain();
    chGain.gain.setValueAtTime(0.0001, now + 0.08);
    chGain.gain.linearRampToValueAtTime(0.16, now + 0.1);
    chGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    chime.connect(chGain);
    chGain.connect(this.masterGain);
    chime.start(now + 0.08);
    chime.stop(now + 0.58);

    // Heavy iron door creak/slide open
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now + 0.12);
    bp.frequency.linearRampToValueAtTime(140, now + 0.95);
    bp.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now + 0.12);
    nGain.gain.linearRampToValueAtTime(0.26, now + 0.22);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now + 0.12);
    src.stop(now + 1.1);
  }

  public playEscapeChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [330, 440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, now + i * 0.09);
      g.gain.linearRampToValueAtTime(0.14, now + i * 0.09 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.6);
    });
  }

  public playGateSlam(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(980, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 0.55);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.65);

    const thud = this.ctx.createOscillator();
    thud.type = 'sawtooth';
    thud.frequency.setValueAtTime(92, now);
    thud.frequency.exponentialRampToValueAtTime(30, now + 0.45);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.28, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    thud.connect(tGain);
    tGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.5);
  }

  public playPhantomEncounter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Deep dissonant metallic drop as Phantom speaks
    for (const freq of [52, 55.4, 104, 155.6]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 1.45);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(380, now);
      lp.frequency.exponentialRampToValueAtTime(110, now + 1.45);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.55);
    }
  }

  public playCageOpen(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Metallic lock release clunk
    const clunk = this.ctx.createOscillator();
    clunk.type = 'square';
    clunk.frequency.setValueAtTime(210, now);
    clunk.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.24, now);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    clunk.connect(cGain);
    cGain.connect(this.masterGain);
    clunk.start(now);
    clunk.stop(now + 0.2);

    // Cage door iron slide
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320, now + 0.08);
    bp.frequency.linearRampToValueAtTime(180, now + 0.9);
    bp.Q.value = 1.8;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.0001, now + 0.08);
    nGain.gain.linearRampToValueAtTime(0.24, now + 0.18);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now + 0.08);
    src.stop(now + 1.0);

    // Warm relief harmonic chord
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + 0.18 + i * 0.09);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.18 + i * 0.09);
      g.gain.linearRampToValueAtTime(0.13, now + 0.21 + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.3 + i * 0.1);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + 0.18 + i * 0.09);
      osc.stop(now + 1.45 + i * 0.1);
    });
  }

  public playEndingGlitch(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Eerie low digital pulse for "2077. A7 is coming."
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(58, now);
    osc.frequency.setValueAtTime(116, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(42, now + 1.1);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.18);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.22);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(1850, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.18);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}

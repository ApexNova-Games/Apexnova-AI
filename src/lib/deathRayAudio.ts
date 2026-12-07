/**
 * Cinema-Grade Procedural Web Audio Synthesizer for APEXNOVA SS-01 — SS-07 Shooting Star.
 * Synchronized to the 28-Second 8-Act "Galactic Genesis -> Inside Earth -> Cosmic Void" Cutscene:
 *  - Act 1 (0.0s -> 4.5s): Deep Spiral Galaxy D-minor-9th pad + 6 Supernova Star-Launch cosmic whooshes
 *  - Act 2 (4.5s -> 9.5s): Constellation lock + 6 ascending SS-02..SS-07 plasma harvest chimes & brass swell
 *  - Act 3 (9.5s -> 13.0s): SS-01 overcharge reactor turbine + twin Hans-Zimmer "BRAAAM" cinema horns
 *  - Act 4 (13.0s -> 16.2s): Inside Earth atmospheric storm roar + accelerating radar lock pings + heartbeat
 *  - Act 5 (16.2s -> 21.0s): Vacuum implosion beat-drop -> 30Hz nuclear fireball detonation & Void chasm shatter
 *  - Act 6 (21.0s -> 27.5s): Orbital pull-back mournful cinema choir pad & planetary ember rumble
 */

export class DeathRaySoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private activeNodes: AudioNode[] = [];
  private timers: number[] = [];
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-13, this.ctx.currentTime);
      comp.knee.setValueAtTime(14, this.ctx.currentTime);
      comp.ratio.setValueAtTime(7, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.004, this.ctx.currentTime);
      comp.release.setValueAtTime(0.22, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime);
      this.masterGain.connect(comp);
      comp.connect(this.ctx.destination);

      this.reverbNode = this.createSpaceReverb(this.ctx, 3.2);
      const revGain = this.ctx.createGain();
      revGain.gain.setValueAtTime(0.42, this.ctx.currentTime);
      this.reverbNode.connect(revGain);
      revGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createSpaceReverb(ctx: AudioContext, durationSec: number): ConvolverNode {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.5);
        data[i] = (Math.random() * 2 - 1) * decay;
      }
    }
    const convolver = ctx.createConvolver();
    convolver.buffer = impulse;
    return convolver;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private track(node: AudioNode) {
    this.activeNodes.push(node);
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public stopAll() {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes = [];
  }

  private scheduleAt(delaySec: number, fn: () => void) {
    const id = window.setTimeout(fn, Math.max(0, Math.round(delaySec * 1000)));
    this.timers.push(id);
  }

  private playGalacticStarLaunch(freq: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbNode) return;
    const now = ctx.currentTime;

    // Shimmering comet plasma fly-by sweep
    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 1.5);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(4.5, now);
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.55);
    bp.frequency.exponentialRampToValueAtTime(420, now + 1.4);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.24, now + 0.45);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.45);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    nGain.connect(this.reverbNode);

    // Crystal supernova star ping
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 0.75, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.35);
    oGain.gain.setValueAtTime(0.001, now);
    oGain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    osc.connect(oGain);
    oGain.connect(this.reverbNode);
    oGain.connect(this.masterGain);

    this.track(noise);
    this.track(osc);
    noise.start(now);
    noise.stop(now + 1.5);
    osc.start(now);
    osc.stop(now + 1.35);
  }

  private playBraaamHorn(durationSec = 2.5, rootHz = 55) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbNode) return;
    const now = ctx.currentTime;

    [rootHz, rootHz * 1.007, rootHz * 2, rootHz * 3].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + durationSec);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(idx < 2 ? 1250 : 900, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + durationSec);

      const amp = idx === 0 ? 0.28 : idx === 1 ? 0.24 : 0.12;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(this.reverbNode!);

      this.track(osc);
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    });
  }

  private playRelayIgniteChime(freq: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbNode) return;
    const now = ctx.currentTime;

    [1, 1.5, 2].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq * mult, now);
      osc.frequency.exponentialRampToValueAtTime(freq * mult * 1.04, now + 0.65);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.075, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(this.reverbNode!);

      this.track(osc);
      osc.start(now);
      osc.stop(now + 1.3);
    });
  }

  private playLockPing(freq: number, vol = 0.18) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbNode) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.masterGain);
    gain.connect(this.reverbNode);

    this.track(osc);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  private playSubHeartbeat() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.25);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.masterGain);

    this.track(osc);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /**
   * Plays the full 28-Second 8-Act "Galactic Genesis -> Inside Earth -> Void Breach" Cinema Score!
   */
  public playCutsceneScore() {
    this.stopAll();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.reverbNode) return;
    const now = ctx.currentTime;

    // -------------------------------------------------------------------------
    // ACT 1 (0.0s -> 4.5s): DEEP SPIRAL GALAXY PAD + 6 STAR LAUNCH WHOOSHES!
    // -------------------------------------------------------------------------
    [73.42, 110.0, 146.83, 174.61, 220.0, 329.63].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = i < 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.linearRampToValueAtTime(1600, now + 9.2);
      filter.frequency.linearRampToValueAtTime(360, now + 15.8);

      const peak = i < 2 ? 0.085 : 0.055;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 1.6);
      gain.gain.setValueAtTime(peak * 1.15, now + 12.2);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 16.0);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.reverbNode!);
      gain.connect(this.masterGain!);

      this.track(osc);
      osc.start(now);
      osc.stop(now + 16.1);
    });

    // 6 Galactic Shooting Stars erupting out of the Spiral Galaxy arms (0.4s -> 3.2s)
    const launchFreqs = [392, 440, 523.25, 587.33, 659.25, 783.99];
    launchFreqs.forEach((f, i) => {
      this.scheduleAt(0.4 + i * 0.52, () => this.playGalacticStarLaunch(f));
    });

    // -------------------------------------------------------------------------
    // ACT 2 (4.5s -> 9.5s): SS-02 -> SS-07 CONSTELLATION LOCK & HARVEST
    // -------------------------------------------------------------------------
    const relayNotes = [293.66, 349.23, 440.0, 523.25, 587.33, 698.46];
    relayNotes.forEach((note, idx) => {
      this.scheduleAt(4.6 + idx * 0.72, () => this.playRelayIgniteChime(note));
    });

    // -------------------------------------------------------------------------
    // ACT 3 (9.5s -> 13.0s): SS-01 FLAGSHIP OVERCHARGE + TWIN BRAAAM HORNS!
    // -------------------------------------------------------------------------
    this.scheduleAt(9.8, () => this.playBraaamHorn(2.6, 55));
    this.scheduleAt(11.8, () => this.playBraaamHorn(2.2, 48.99));

    this.scheduleAt(9.4, () => {
      const c = this.ensureContext();
      if (!c || !this.masterGain || !this.reverbNode) return;
      const t0 = c.currentTime;
      const turbine = c.createOscillator();
      const tGain = c.createGain();
      turbine.type = 'sawtooth';
      turbine.frequency.setValueAtTime(70, t0);
      turbine.frequency.exponentialRampToValueAtTime(1180, t0 + 3.6);

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(4.0, t0);
      filter.frequency.setValueAtTime(140, t0);
      filter.frequency.exponentialRampToValueAtTime(2200, t0 + 3.6);

      tGain.gain.setValueAtTime(0.001, t0);
      tGain.gain.linearRampToValueAtTime(0.24, t0 + 3.1);
      tGain.gain.exponentialRampToValueAtTime(0.001, t0 + 3.7);

      turbine.connect(filter);
      filter.connect(tGain);
      tGain.connect(this.masterGain);
      tGain.connect(this.reverbNode);

      this.track(turbine);
      turbine.start(t0);
      turbine.stop(t0 + 3.8);
    });

    // -------------------------------------------------------------------------
    // ACT 4 (13.0s -> 16.0s): INSIDE EARTH [ INBOUND ] STORM WIND + COUNTDOWN!
    // -------------------------------------------------------------------------
    [13.1, 13.65, 14.15, 14.6, 15.0, 15.32, 15.58, 15.8].forEach((t, idx) => {
      this.scheduleAt(t, () => {
        this.playLockPing(880 + idx * 140, 0.16 + idx * 0.015);
        if (idx % 2 === 0) this.playSubHeartbeat();
      });
    });

    // -------------------------------------------------------------------------
    // ACT 5 (16.05s): VACUUM IMPLOSION BEAT-DROP -> NUCLEAR FIREBALL & VOID BREACH!
    // -------------------------------------------------------------------------
    this.scheduleAt(16.05, () => {
      const c = this.ensureContext();
      if (!c || !this.masterGain) return;
      const t0 = c.currentTime;
      const drop = c.createOscillator();
      const dg = c.createGain();
      drop.type = 'sine';
      drop.frequency.setValueAtTime(520, t0);
      drop.frequency.exponentialRampToValueAtTime(32, t0 + 0.18);
      dg.gain.setValueAtTime(0.26, t0);
      dg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      drop.connect(dg);
      dg.connect(this.masterGain);
      this.track(drop);
      drop.start(t0);
      drop.stop(t0 + 0.22);
    });

    this.scheduleAt(16.25, () => {
      const c = this.ensureContext();
      if (!c || !this.masterGain || !this.reverbNode) return;
      const t0 = c.currentTime;

      // 1. Sub-Bass 28Hz Nuclear Planetary Detonation Boom
      const boom = c.createOscillator();
      const bGain = c.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(160, t0);
      boom.frequency.exponentialRampToValueAtTime(24, t0 + 2.4);
      bGain.gain.setValueAtTime(0.9, t0);
      bGain.gain.exponentialRampToValueAtTime(0.001, t0 + 3.8);
      boom.connect(bGain);
      bGain.connect(this.masterGain);
      this.track(boom);
      boom.start(t0);
      boom.stop(t0 + 4.0);

      // 2. Superheated Volumetric Fireball & Plasma Beam Roar (8 seconds)
      const noise = c.createBufferSource();
      noise.buffer = this.createNoiseBuffer(c, 8.2);
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(3400, t0);
      lp.frequency.exponentialRampToValueAtTime(200, t0 + 7.6);
      const nGain = c.createGain();
      nGain.gain.setValueAtTime(0.001, t0);
      nGain.gain.linearRampToValueAtTime(0.66, t0 + 0.05);
      nGain.gain.setValueAtTime(0.5, t0 + 3.2);
      nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 8.0);
      noise.connect(lp);
      lp.connect(nGain);
      nGain.connect(this.masterGain);
      nGain.connect(this.reverbNode);
      this.track(noise);
      noise.start(t0);
      noise.stop(t0 + 8.1);

      // 3. Harmonic Beam Screech & Void Chasm Tectonic Tear
      const beamOsc = c.createOscillator();
      const beamGain = c.createGain();
      beamOsc.type = 'sawtooth';
      beamOsc.frequency.setValueAtTime(146.83, t0);
      beamOsc.frequency.linearRampToValueAtTime(92, t0 + 5.2);
      const bFilt = c.createBiquadFilter();
      bFilt.type = 'bandpass';
      bFilt.Q.setValueAtTime(2.6, t0);
      bFilt.frequency.setValueAtTime(620, t0);
      bFilt.frequency.exponentialRampToValueAtTime(175, t0 + 5.2);
      beamGain.gain.setValueAtTime(0.32, t0);
      beamGain.gain.exponentialRampToValueAtTime(0.001, t0 + 5.6);
      beamOsc.connect(bFilt);
      bFilt.connect(beamGain);
      beamGain.connect(this.masterGain);
      beamGain.connect(this.reverbNode);
      this.track(beamOsc);
      beamOsc.start(t0);
      beamOsc.stop(t0 + 5.8);
    });

    // -------------------------------------------------------------------------
    // ACT 6 (20.8s -> 27.5s): GRAND ORBITAL PULL-BACK — MOURNFUL SPACE CHOIR!
    // -------------------------------------------------------------------------
    this.scheduleAt(20.6, () => {
      this.playBraaamHorn(3.6, 43.65);
      const c = this.ensureContext();
      if (!c || !this.masterGain || !this.reverbNode) return;
      const t0 = c.currentTime;
      [146.83, 220.0, 261.63, 349.23].forEach((freq) => {
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.068, t0 + 1.6);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 6.8);
        osc.connect(gain);
        gain.connect(this.reverbNode!);
        gain.connect(this.masterGain!);
        this.track(osc);
        osc.start(t0);
        osc.stop(t0 + 7.0);
      });
    });
  }
}

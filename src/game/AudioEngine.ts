import type { GrenadeId, WeaponId } from '../shared/types';

class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: DelayNode | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);

      // Subtle tactical slapback/echo bus for outdoor/arena depth
      this.reverbSend = this.ctx.createDelay(0.5);
      this.reverbSend.delayTime.setValueAtTime(0.065, this.ctx.currentTime);
      const fb = this.ctx.createGain();
      fb.gain.setValueAtTime(0.24, this.ctx.currentTime);
      const tailFilter = this.ctx.createBiquadFilter();
      tailFilter.type = 'lowpass';
      tailFilter.frequency.setValueAtTime(1400, this.ctx.currentTime);

      this.reverbSend.connect(tailFilter).connect(fb).connect(this.reverbSend);
      tailFilter.connect(this.compressor);

      this.compressor.connect(this.masterGain).connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.noiseBuffer) {
      const length = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    return this.ctx;
  }

  private route(node: AudioNode, echoAmount = 0.25) {
    if (!this.compressor || !this.reverbSend || !this.ctx) return;
    node.connect(this.compressor);
    if (echoAmount > 0) {
      const sendGain = this.ctx.createGain();
      sendGain.gain.setValueAtTime(echoAmount, this.ctx.currentTime);
      node.connect(sendGain).connect(this.reverbSend);
    }
  }

  public playShoot(weaponId: WeaponId, volumeScale = 1.0) {
    if (weaponId === 'knife') {
      this.playKnifeSlash(false, volumeScale);
      return;
    }

    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const isHeavySniper = weaponId === 'sniper' || weaponId === 'arctic_sniper';
    const isSuppressed = weaponId === 'arctic_sniper' || weaponId === 'smg';
    const isHeavyHandgun =
      weaponId === 'revolver' ||
      weaponId === 'heavy_pistol' ||
      weaponId === 'rail_pistol' ||
      weaponId === 'nova_revolver';
    const isEnergyPistol = weaponId === 'pulse_pistol';
    const isShotgun = weaponId === 'shotgun' || weaponId === 'auto_shotgun';

    // 1. Sub-bass punch
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = isHeavySniper || isHeavyHandgun ? 'sawtooth' : 'triangle';
    const f0 =
      weaponId === 'rail_pistol' || weaponId === 'nova_revolver'
        ? 150
        : weaponId === 'pulse_pistol'
          ? 760
          : weaponId === 'sniper'
        ? 165
        : weaponId === 'arctic_sniper'
          ? 145
          : weaponId === 'revolver'
            ? 145
            : weaponId === 'heavy_pistol'
              ? 162
              : weaponId === 'shotgun'
                ? 130
                : weaponId === 'auto_shotgun'
                  ? 142
                  : weaponId === 'lmg'
                    ? 170
                    : weaponId === 'burst_rifle'
                      ? 200
                      : weaponId === 'pistol'
                        ? 250
                        : weaponId === 'smg'
                          ? 235
                          : 185;
    const bodyDur =
      weaponId === 'rail_pistol' || weaponId === 'nova_revolver'
        ? 0.76
        : weaponId === 'pulse_pistol'
          ? 0.48
          : weaponId === 'sniper'
        ? 0.28
        : weaponId === 'arctic_sniper'
          ? 0.19
          : isHeavyHandgun
            ? 0.21
            : isShotgun
              ? 0.23
              : weaponId === 'lmg'
                ? 0.14
                : weaponId === 'pistol'
                  ? 0.08
                  : weaponId === 'smg'
                    ? 0.085
                    : 0.13;

    sub.frequency.setValueAtTime(f0, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + bodyDur);
    subGain.gain.setValueAtTime((isHeavyHandgun ? 0.48 : weaponId === 'lmg' ? 0.44 : 0.4) * volumeScale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + bodyDur);
    sub.connect(subGain);
    this.route(subGain, isHeavyHandgun ? 0.35 : 0.2);
    sub.start(now);
    sub.stop(now + bodyDur + 0.02);

    // 2. Supersonic crack (high-pass transient)
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(
      isEnergyPistol ? 5200 : isSuppressed ? 3400 : weaponId === 'pistol' ? 2800 : 1800,
      now
    );
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime((isSuppressed ? 0.24 : 0.36) * volumeScale, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    crack.connect(hp).connect(crackGain);
    this.route(crackGain, 0.12);
    crack.start(now);
    crack.stop(now + 0.055);

    // 3. Gunpowder tail (bandpass noise)
    const tail = ctx.createBufferSource();
    tail.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(
      weaponId === 'sniper'
        ? 950
        : weaponId === 'arctic_sniper'
          ? 760
          : isHeavyHandgun
            ? 1250
            : isShotgun
              ? 1100
              : weaponId === 'lmg'
                ? 1350
                : weaponId === 'pistol'
                  ? 2100
                  : 1650,
      now
    );
    bp.Q.setValueAtTime(isSuppressed ? 1.4 : 0.75, now);
    const tailDur =
      weaponId === 'sniper'
        ? 0.36
        : weaponId === 'arctic_sniper'
          ? 0.18
          : isHeavyHandgun
            ? 0.27
            : isShotgun
              ? 0.28
              : weaponId === 'lmg'
                ? 0.16
                : weaponId === 'pistol'
                  ? 0.1
                  : 0.14;
    const tailGain = ctx.createGain();
    tailGain.gain.setValueAtTime((isSuppressed ? 0.22 : 0.32) * volumeScale, now);
    tailGain.gain.exponentialRampToValueAtTime(0.001, now + tailDur);
    tail.connect(bp).connect(tailGain);
    this.route(tailGain, weaponId === 'sniper' || isHeavyHandgun ? 0.48 : 0.28);
    tail.start(now);
    tail.stop(now + tailDur + 0.02);

    // 4. Mechanical bolt/slide/cylinder clack
    const bolt = ctx.createOscillator();
    const boltGain = ctx.createGain();
    bolt.type = weaponId === 'revolver' ? 'triangle' : 'square';
    bolt.frequency.setValueAtTime(
      isHeavySniper ? 1100 : weaponId === 'pistol' || weaponId === 'heavy_pistol' ? 2400 : 1900,
      now + 0.015
    );
    bolt.frequency.exponentialRampToValueAtTime(480, now + 0.04);
    boltGain.gain.setValueAtTime(0.08 * volumeScale, now + 0.015);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    bolt.connect(boltGain);
    this.route(boltGain, 0);
    bolt.start(now + 0.015);
    bolt.stop(now + 0.05);
  }

  public playKnifeSlash(heavy = false, volumeScale = 1.0) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const dur = heavy ? 0.22 : 0.14;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.6, now);
    bp.frequency.setValueAtTime(heavy ? 520 : 880, now);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 2400 : 3200, now + dur * 0.65);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(gain);
    this.route(gain, 0.1);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Razor steel shimmer
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(heavy ? 2750 : 3400, now + 0.01);
    ring.frequency.exponentialRampToValueAtTime(1600, now + dur);
    ringGain.gain.setValueAtTime(0.07 * volumeScale, now + 0.01);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    ring.connect(ringGain);
    this.route(ringGain, 0.15);
    ring.start(now + 0.01);
    ring.stop(now + dur + 0.02);
  }

  public playKnifeHit() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.12);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    this.route(gain, 0.1);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playWeaponDraw() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    this.route(gain, 0);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playHitmarker(headshot: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = headshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(headshot ? 1680 : 940, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2350 : 620, now + 0.065);
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    this.route(gain, 0.05);
    osc.start(now);
    osc.stop(now + 0.08);

    if (headshot) {
      // Metallic helmet "dink"
      const dink = ctx.createOscillator();
      const dGain = ctx.createGain();
      dink.type = 'sine';
      dink.frequency.setValueAtTime(3100, now);
      dink.frequency.exponentialRampToValueAtTime(2100, now + 0.11);
      dGain.gain.setValueAtTime(0.22, now);
      dGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      dink.connect(dGain);
      this.route(dGain, 0.15);
      dink.start(now);
      dink.stop(now + 0.13);
    }
  }

  public playKillConfirm() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [660, 990, 1320].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      this.route(gain, 0.25);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playReload() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const stages = [
      { t: 0.0, f1: 520, f2: 320, dur: 0.05 }, // mag release
      { t: 0.35, f1: 360, f2: 590, dur: 0.07 }, // mag slap
      { t: 0.78, f1: 880, f2: 1240, dur: 0.06 }, // bolt rack
    ];
    for (const st of stages) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(st.f1, now + st.t);
      osc.frequency.exponentialRampToValueAtTime(st.f2, now + st.t + st.dur);
      gain.gain.setValueAtTime(0.13, now + st.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + st.t + st.dur);
      osc.connect(gain);
      this.route(gain, 0.08);
      osc.start(now + st.t);
      osc.stop(now + st.t + st.dur + 0.01);
    }
  }

  public playGrenadeThrow() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.12);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    src.connect(bp).connect(gain);
    this.route(gain, 0);
    src.start(now);
    src.stop(now + 0.15);
  }

  public playGrenadeDetonate(type: GrenadeId) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    if (type === 'frag' || type === 'cluster') {
      const boom = ctx.createOscillator();
      const boomGain = ctx.createGain();
      boom.type = 'sine';
      boom.frequency.setValueAtTime(type === 'cluster' ? 145 : 125, now);
      boom.frequency.exponentialRampToValueAtTime(22, now + 0.78);
      boomGain.gain.setValueAtTime(0.68, now);
      boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.84);
      boom.connect(boomGain);
      this.route(boomGain, 0.52);
      boom.start(now);
      boom.stop(now + 0.86);

      // Shrapnel metallic snap
      const snap = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snap.type = 'sawtooth';
      snap.frequency.setValueAtTime(920, now);
      snap.frequency.exponentialRampToValueAtTime(140, now + 0.16);
      snapGain.gain.setValueAtTime(0.24, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      snap.connect(snapGain);
      this.route(snapGain, 0.25);
      snap.start(now);
      snap.stop(now + 0.2);
    } else if (type === 'incendiary') {
      const roar = ctx.createOscillator();
      const roarGain = ctx.createGain();
      roar.type = 'sawtooth';
      roar.frequency.setValueAtTime(180, now);
      roar.frequency.exponentialRampToValueAtTime(520, now + 0.28);
      roarGain.gain.setValueAtTime(0.26, now);
      roarGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      roar.connect(roarGain);
      this.route(roarGain, 0.35);
      roar.start(now);
      roar.stop(now + 0.62);
    } else if (type === 'flash') {
      const pop = ctx.createOscillator();
      const popGain = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(2400, now);
      pop.frequency.exponentialRampToValueAtTime(420, now + 0.18);
      popGain.gain.setValueAtTime(0.45, now);
      popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      pop.connect(popGain);
      this.route(popGain, 0.4);
      pop.start(now);
      pop.stop(now + 0.25);
    } else if (type === 'plasma') {
      const zap = ctx.createOscillator();
      const zapGain = ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(640, now);
      zap.frequency.exponentialRampToValueAtTime(68, now + 0.55);
      zapGain.gain.setValueAtTime(0.42, now);
      zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      zap.connect(zapGain);
      this.route(zapGain, 0.45);
      zap.start(now);
      zap.stop(now + 0.6);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type === 'smoke' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      type === 'frag' || type === 'cluster'
        ? 760
        : type === 'incendiary'
          ? 1650
          : type === 'flash'
            ? 4200
            : 2400,
      now
    );
    const dur = type === 'frag' || type === 'cluster' ? 0.92 : type === 'smoke' ? 1.05 : 0.72;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(type === 'frag' || type === 'cluster' ? 0.6 : 0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(filter).connect(gain);
    this.route(gain, 0.45);
    noise.start(now);
    noise.stop(now + dur + 0.02);
  }

  public playBarrelExplosion(volumeScale = 1.0) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(115, now);
    sub.frequency.exponentialRampToValueAtTime(20, now + 0.95);
    subGain.gain.setValueAtTime(0.75 * volumeScale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    sub.connect(subGain);
    this.route(subGain, 0.55);
    sub.start(now);
    sub.stop(now + 1.02);

    const metal = ctx.createOscillator();
    const mGain = ctx.createGain();
    metal.type = 'sawtooth';
    metal.frequency.setValueAtTime(760, now);
    metal.frequency.exponentialRampToValueAtTime(120, now + 0.25);
    mGain.gain.setValueAtTime(0.28 * volumeScale, now);
    mGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    metal.connect(mGain);
    this.route(mGain, 0.3);
    metal.start(now);
    metal.stop(now + 0.3);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.68 * volumeScale, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    noise.connect(lp).connect(nGain);
    this.route(nGain, 0.48);
    noise.start(now);
    noise.stop(now + 1.1);
  }

  public playSlide() {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(1.1, now);
    bp.frequency.setValueAtTime(1550, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.42);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    src.connect(bp).connect(gain);
    this.route(gain, 0.14);
    src.start(now);
    src.stop(now + 0.48);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    subGain.gain.setValueAtTime(0.14, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    sub.connect(subGain);
    this.route(subGain, 0);
    sub.start(now);
    sub.stop(now + 0.18);
  }

  public playDeathBurst(volumeScale = 0.85) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(185, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.34);
    subGain.gain.setValueAtTime(0.28 * volumeScale, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    sub.connect(subGain);
    this.route(subGain, 0.25);
    sub.start(now);
    sub.stop(now + 0.38);

    const shatter = ctx.createOscillator();
    const sGain = ctx.createGain();
    shatter.type = 'sine';
    shatter.frequency.setValueAtTime(2200, now);
    shatter.frequency.exponentialRampToValueAtTime(640, now + 0.22);
    sGain.gain.setValueAtTime(0.11 * volumeScale, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    shatter.connect(sGain);
    this.route(sGain, 0.3);
    shatter.start(now);
    shatter.stop(now + 0.25);
  }

  public playFootstep(sprinting = false) {
    const ctx = this.ensureCtx();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(sprinting ? 115 : 88, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.055);
    gain.gain.setValueAtTime(sprinting ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    this.route(gain, 0.04);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playJumpLand() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    this.route(gain, 0.05);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playUiClick() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.035);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    this.route(gain, 0);
    osc.start(now);
    osc.stop(now + 0.045);
  }
}

export const AudioEngine = new ProceduralAudioEngine();

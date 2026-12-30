(function () {
  window.MotoWorld = window.MotoWorld || {};

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.enabled = true;
      this.initialized = false;
      this.engineGain = null;
      this.osc1 = null;
      this.osc2 = null;
      this.filter = null;
      this.currentProfile = null;
    }

    unlock() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.28 : 0;
        this.master.connect(this.ctx.destination);

        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0.0;

        this.filter = this.ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 420;
        this.filter.Q.value = 2.2;

        this.osc1 = this.ctx.createOscillator();
        this.osc2 = this.ctx.createOscillator();
        this.osc1.type = 'sawtooth';
        this.osc2.type = 'triangle';
        this.osc1.frequency.value = 60;
        this.osc2.frequency.value = 120;

        const g1 = this.ctx.createGain();
        const g2 = this.ctx.createGain();
        g1.gain.value = 0.55;
        g2.gain.value = 0.45;

        this.osc1.connect(g1);
        this.osc2.connect(g2);
        g1.connect(this.filter);
        g2.connect(this.filter);
        this.filter.connect(this.engineGain);
        this.engineGain.connect(this.master);

        this.osc1.start();
        this.osc2.start();
        this.initialized = true;
      } catch (e) {
        this.initialized = false;
      }
    }

    setEnabled(flag) {
      this.enabled = flag;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(flag ? 0.28 : 0, this.ctx.currentTime, 0.04);
      }
    }

    setProfile(profile) {
      this.currentProfile = profile;
      if (!this.initialized || !profile) return;
      this.osc1.type = profile.wave1 || 'sawtooth';
      this.osc2.type = profile.wave2 || 'triangle';
    }

    updateEngine(speedRatio, throttle, boosting, active) {
      if (!this.initialized || !this.ctx || !this.currentProfile) return;
      const now = this.ctx.currentTime;
      if (!active || !this.enabled) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.06);
        return;
      }
      const p = this.currentProfile;
      const gearCycle = (speedRatio * (p.gears || 5)) % 1;
      const rpm = Math.min(1.25, 0.18 + gearCycle * 0.65 + speedRatio * 0.35 + (boosting ? 0.25 : 0));
      const base = p.baseFreq || 58;
      const span = p.freqSpan || 190;
      const f1 = base + rpm * span;
      const f2 = f1 * (p.harmonic || 2.0);
      this.osc1.frequency.setTargetAtTime(f1, now, 0.035);
      this.osc2.frequency.setTargetAtTime(f2, now, 0.035);
      const cut = (p.cutoff || 360) + rpm * (boosting ? 1800 : 950);
      this.filter.frequency.setTargetAtTime(cut, now, 0.04);
      const vol = 0.08 + Math.abs(throttle) * 0.11 + speedRatio * 0.08 + (boosting ? 0.08 : 0);
      this.engineGain.gain.setTargetAtTime(vol * (p.vol || 1.0), now, 0.05);
    }

    playChime(pitchMult) {
      if (!this.initialized || !this.enabled) return;
      const now = this.ctx.currentTime;
      const mult = pitchMult || 1;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq * mult, now + i * 0.055);
        g.gain.setValueAtTime(0.001, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.22, now + i * 0.055 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.28);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.3);
      });
    }

    playSwitch() {
      if (!this.initialized || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.11);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    playHorn() {
      if (!this.initialized || !this.enabled) return;
      const now = this.ctx.currentTime;
      [392, 494].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1100;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(f);
        f.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.28);
      });
    }

    playBoost() {
      if (!this.initialized || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.25);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.38);
    }

    playLand(intensity) {
      if (!this.initialized || !this.enabled) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
      const vol = Math.min(0.35, 0.08 + intensity * 0.24);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }

  window.MotoWorld.SoundEngine = SoundEngine;
})();

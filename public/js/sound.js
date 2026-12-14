// Pure Web Audio API retro-arcade sound synthesizer (zero external audio files needed)

class SoundFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureCtx() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggle() {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  tone(freq, endFreq, duration, type = 'triangle', gainVal = 0.12) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playSlash() {
    this.tone(420, 140, 0.11, 'sawtooth', 0.08);
  }

  playShoot() {
    this.tone(680, 280, 0.1, 'triangle', 0.07);
  }

  playHit(isWeak = false) {
    this.tone(isWeak ? 260 : 180, 65, 0.12, 'square', isWeak ? 0.13 : 0.09);
  }

  playParry() {
    this.tone(980, 1480, 0.16, 'sine', 0.16);
    setTimeout(() => this.tone(1320, 1760, 0.18, 'triangle', 0.12), 55);
  }

  playChant() {
    this.tone(320, 740, 0.35, 'sine', 0.09);
  }

  playExplosion() {
    this.tone(170, 38, 0.32, 'sawtooth', 0.16);
  }

  playPickup() {
    this.tone(520, 880, 0.14, 'sine', 0.1);
  }

  playDash() {
    this.tone(240, 620, 0.12, 'triangle', 0.08);
    setTimeout(() => this.tone(540, 220, 0.1, 'sine', 0.05), 35);
  }

  playPet() {
    this.tone(740, 1080, 0.11, 'sine', 0.07);
  }

  playUpgrade(success) {
    if (success) {
      this.tone(523, 659, 0.12, 'triangle', 0.13);
      setTimeout(() => this.tone(659, 1046, 0.25, 'triangle', 0.14), 110);
    } else {
      this.tone(240, 130, 0.28, 'sawtooth', 0.1);
    }
  }

  playVictory() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => {
      setTimeout(() => this.tone(n, n, 0.22, 'triangle', 0.12), i * 110);
    });
  }
}

export const soundFX = new SoundFX();

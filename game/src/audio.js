// All sound is synthesised with WebAudio: an engine hum that follows the
// player's speed, countdown beeps, item chimes and a soft marimba loop.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.musicTimer = 0;
    this.noteIndex = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.22, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.16, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  beep(final) {
    this.tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.14);
  }

  pickup() {
    this.tone(740, 0.12, 'triangle', 0.2);
    this.tone(1180, 0.18, 'triangle', 0.2, null, 0.07);
  }

  boost() {
    this.noise(0.45, 0.2);
    this.tone(320, 0.4, 'sawtooth', 0.08, 920);
  }

  hit() {
    this.tone(300, 0.35, 'square', 0.16, 90);
    this.noise(0.25, 0.14);
  }

  shieldBlock() {
    this.tone(990, 0.2, 'sine', 0.2, 1320);
  }

  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.22, null, i * 0.14));
  }

  updateEngine(speedRatio, racing, dt) {
    if (!this.ctx || !this.engineOsc) return;
    const target = racing && !this.muted ? 0.035 + speedRatio * 0.05 : 0;
    this.engineGain.gain.value += (target - this.engineGain.gain.value) * Math.min(1, dt * 6);
    this.engineOsc.frequency.value = 62 + speedRatio * 175;

    // A lazy marimba figure in D major while the race runs.
    if (racing && !this.muted) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) {
        this.musicTimer = 0.42;
        const scale = [293.7, 369.9, 440, 493.9, 587.3, 493.9, 440, 369.9];
        const note = scale[this.noteIndex % scale.length];
        this.noteIndex++;
        this.tone(note, 0.34, 'triangle', 0.055);
        if (this.noteIndex % 4 === 0) this.tone(note / 2, 0.6, 'sine', 0.07);
      }
    }
  }
}

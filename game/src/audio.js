// audio.js — every sound is synthesised with WebAudio: engine hum, drift
// squeal, boost whoosh, pickup chimes, horn blast, countdown beeps and a
// little finish fanfare. No audio files, nothing fetched.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.muted = false;
  }

  // Browsers require a user gesture before audio; call on first input.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned saws through a low-pass filter make a puttering engine.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter); this.engineOsc2.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineOsc.start(); this.engineOsc2.start();
  }

  setEngine(speedPercent, drifting, boosting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 55 + speedPercent * 165 + (boosting ? 45 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(base * 0.5 + 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.035 + speedPercent * 0.05, t, 0.08);
    if (drifting && Math.random() < 0.3) this.tone(880 + Math.random() * 500, 0.05, 'sine', 0.015);
  }

  silenceEngine() {
    if (this.ctx) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    source.connect(filter); filter.connect(gain); gain.connect(this.master);
    source.start(t);
  }

  pickup() { this.tone(880, 0.09, 'sine', 0.14); this.tone(1318, 0.14, 'sine', 0.14, null, 0.07); }
  coin() { this.tone(1568, 0.07, 'square', 0.05); this.tone(2093, 0.12, 'square', 0.05, null, 0.05); }
  boost() { this.noiseBurst(0.55, 0.22, 1400); this.tone(220, 0.5, 'sawtooth', 0.06, 660); }
  driftRelease(tier) { this.noiseBurst(0.4, 0.16, tier > 1 ? 2000 : 1200); }
  hit() { this.noiseBurst(0.25, 0.3, 300); this.tone(140, 0.3, 'square', 0.16, 60); }
  slip() { this.tone(900, 0.45, 'sine', 0.14, 180); }
  horn() { this.tone(196, 0.5, 'sawtooth', 0.16); this.tone(262, 0.5, 'sawtooth', 0.12); this.noiseBurst(0.4, 0.1, 700); }
  shield() { this.tone(523, 0.25, 'sine', 0.12, 784); }
  countBeep(final) { this.tone(final ? 1046 : 587, final ? 0.5 : 0.18, 'square', 0.14); }
  lapChime() { [659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.14, null, i * 0.11)); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, 'triangle', 0.16, null, i * 0.16));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}

// Procedural WebAudio: engine, wind, gate chimes. No audio files, no network.
export class DawnAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();
    // Wind: looped filtered noise buffer.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    noise.connect(windFilter).connect(this.windGain).connect(ctx.destination);
    noise.start();
  }

  update(throttle, speed, flying) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + throttle * 75, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.04 : 0, t, 0.15);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed / 2400) : 0, t, 0.2);
  }

  tone(freq, dur, type = "sine", gain = 0.12, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  gateHit(twin) {
    this.tone(880, 0.35, "sine", 0.14);
    this.tone(1318, 0.45, "sine", 0.12, 0.09);
    if (twin) this.tone(1760, 0.6, "triangle", 0.14, 0.18);
  }

  nearMiss() { this.tone(520, 0.22, "triangle", 0.08); }
  miss() { this.tone(196, 0.4, "sine", 0.09); }
  thud() { this.tone(72, 0.35, "square", 0.16); this.tone(48, 0.5, "sine", 0.18, 0.03); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, "triangle", 0.13, i * 0.13)); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.ctx) {
      this.engineGain.gain.value = 0;
      this.windGain.gain.value = 0;
    }
    return this.muted;
  }
}

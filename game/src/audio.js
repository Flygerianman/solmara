// Sound, all synthesized in WebAudio: no audio files. An engine hum that
// follows the car's speed, a two-tone police siren, gunshots, pickup chimes,
// crash thuds and a quiet bassline that loops under the game. Everything is
// guarded, so the game still runs where audio is unavailable or muted.

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicTimer = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenOn = false;
    this._musicStep = 0;
  }

  // Create the context on first user gesture (browsers require it).
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  _now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _tone(freq, dur, type, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this._now() + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, vol, cutoff = 1200) {
    if (!this.ctx || this.muted) return;
    const t = this._now();
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
  }

  // A gunshot: a sharp noise crack plus a low square thump.
  shot() {
    this._noise(0.09, 0.5, 3200);
    this._tone(140, 0.08, 'square', 0.22);
  }

  // A crash: a low thud.
  crash(strength = 1) {
    this._noise(0.22, 0.35 * Math.min(1, strength), 500);
    this._tone(70, 0.18, 'sine', 0.3);
  }

  // A pickup chime: two rising notes.
  chime() {
    this._tone(660, 0.12, 'sine', 0.3);
    this._tone(990, 0.2, 'sine', 0.3, 0.09);
  }

  // A mission-complete fanfare: three notes up.
  fanfare() {
    this._tone(523, 0.14, 'triangle', 0.32);
    this._tone(659, 0.14, 'triangle', 0.32, 0.12);
    this._tone(784, 0.28, 'triangle', 0.34, 0.24);
  }

  // A harsh buzz for failing or being busted.
  buzz() {
    this._tone(110, 0.4, 'sawtooth', 0.25);
    this._tone(104, 0.4, 'sawtooth', 0.2, 0.05);
  }

  // The engine hum. Call every frame with the car's speed as 0..1; pass 0
  // (or call stopEngine) when the player is on foot.
  engine(speed01) {
    if (!this.ctx || this.muted) {
      this.stopEngine();
      return;
    }
    if (!this.engineOsc) {
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 500;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
    }
    const t = this._now();
    const target = 0.05 + speed01 * 0.1;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(55 + speed01 * 130, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + speed01 * 1400, t, 0.08);
  }

  stopEngine() {
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, this._now(), 0.05);
  }

  // The two-tone police siren. Call with true while any cop is chasing.
  siren(on) {
    if (!this.ctx || this.muted) {
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, this._now(), 0.1);
      this.sirenOn = false;
      return;
    }
    if (on && !this.sirenOsc) {
      this.sirenOsc = this.ctx.createOscillator();
      this.sirenOsc.type = 'triangle';
      this.sirenOsc.frequency.value = 720;
      this.sirenGain = this.ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(this.sirenGain);
      this.sirenGain.connect(this.master);
      this.sirenOsc.start();
    }
    if (!this.sirenOsc) return;
    const t = this._now();
    if (on && !this.sirenOn) {
      this.sirenOn = true;
      this.sirenGain.gain.setTargetAtTime(0.05, t, 0.1);
      // Wail up and down.
      this.sirenOsc.frequency.setTargetAtTime(960, t, 0.35);
      this.sirenOsc.frequency.setTargetAtTime(720, t + 0.4, 0.35);
    } else if (!on && this.sirenOn) {
      this.sirenOn = false;
      this.sirenGain.gain.setTargetAtTime(0, t, 0.15);
    } else if (on && this.sirenOn) {
      // Keep the wail going by alternating the target.
      const up = Math.floor(t * 1.4) % 2 === 0;
      this.sirenOsc.frequency.setTargetAtTime(up ? 960 : 720, t, 0.3);
    }
  }

  // A quiet looping bassline. Four bars of a minor groove, one note per beat.
  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    const notes = [110, 110, 130.8, 98, 110, 110, 164.8, 146.8];
    this._musicStep = 0;
    this.musicTimer = setInterval(() => {
      if (this.muted || !this.ctx) return;
      const freq = notes[this._musicStep % notes.length];
      this._musicStep += 1;
      this._tone(freq, 0.42, 'triangle', 0.1);
      // A soft off-beat tick.
      if (this._musicStep % 2 === 0) this._tone(freq * 2, 0.08, 'sine', 0.04);
    }, 340);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

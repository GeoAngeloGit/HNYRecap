export class AudioController {
  constructor(audioConfig = {}) {
    this.flipSfxPath = audioConfig.flipSfxPath || 'assets/audio/page-flip.mp3';
    this.backgroundMusicPath = audioConfig.backgroundMusicPath || 'assets/audio/background.mp3';
    this.useCustomFlipSfx = Boolean(audioConfig.useCustomFlipSfx);

    this.sfxEnabled = true;
    this.musicPlaying = false;
    this.musicVolume = 0.45;
    this.musicStatus = '';

    this.audioCtx = null;
    this.noiseBuffer = null;
    this.customFlipAudio = null;
    this.customFlipFailed = false;

    this.bgAudio = null;
    this.onStatusChange = null;
  }

  _ensureContext() {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  _getNoiseBuffer(ctx) {
    if (this.noiseBuffer) return this.noiseBuffer;
    const duration = 0.35;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish warm filtered noise for organic paper rustle
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.12) * 0.55;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  playFlip() {
    if (!this.sfxEnabled) return;

    if (this.useCustomFlipSfx && !this.customFlipFailed) {
      if (!this.customFlipAudio) {
        this.customFlipAudio = new Audio(this.flipSfxPath);
        this.customFlipAudio.volume = 0.55;
        this.customFlipAudio.addEventListener('error', () => {
          this.customFlipFailed = true;
          this._playSynthesizedRustle();
        });
      }
      this.customFlipAudio.currentTime = 0;
      this.customFlipAudio.play().catch(() => {
        this.customFlipFailed = true;
        this._playSynthesizedRustle();
      });
      return;
    }

    this._playSynthesizedRustle();
  }

  _playSynthesizedRustle() {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    // Bandpass sweep mimics paper lifting and settling softly
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.1, now);
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.09);
    filter.frequency.exponentialRampToValueAtTime(750, now + 0.26);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.12);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.17);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    src.start(now);
    src.stop(now + 0.31);
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
  }

  async toggleMusic() {
    if (this.musicPlaying && this.bgAudio) {
      this.bgAudio.pause();
      this.musicPlaying = false;
      this._setStatus('');
      return false;
    }

    if (!this.bgAudio) {
      this.bgAudio = new Audio();
      this.bgAudio.loop = true;
      this.bgAudio.preload = 'none';
      this.bgAudio.volume = this.musicVolume;
      this.bgAudio.src = this.backgroundMusicPath;
    }

    try {
      await this.bgAudio.play();
      this.musicPlaying = true;
      this._setStatus('');
      return true;
    } catch {
      this.musicPlaying = false;
      // Cleanly discard broken element so no repeated errors
      this.bgAudio = null;
      this._setStatus('Add assets/audio/background.mp3 to play music.');
      return false;
    }
  }

  setMusicVolume(vol) {
    this.musicVolume = Math.max(0, Math.min(1, Number(vol)));
    if (this.bgAudio) {
      this.bgAudio.volume = this.musicVolume;
    }
  }

  _setStatus(msg) {
    this.musicStatus = msg;
    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange(msg);
    }
  }
}

/** Original, quiet synthesized sounds. No files, network, or autoplay required. */
export class GameAudio {
  constructor() {
    this.enabled = false;
    this.context = null;
    this.master = null;
    this.failed = false;
  }

  get available() {
    return !this.failed && Boolean(globalThis.AudioContext || globalThis.webkitAudioContext);
  }

  /** Call from a click/pointer/key gesture. Failure never interrupts play. */
  async unlock() {
    if (!this.available) return false;
    try {
      if (!this.context) {
        const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
        this.context = new AudioContext();
        this.master = this.context.createGain();
        this.master.gain.value = this.enabled ? 0.18 : 0;
        const limiter = this.context.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.ratio.value = 8;
        this.master.connect(limiter);
        limiter.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') await this.context.resume();
      return this.context.state === 'running';
    } catch {
      this.failed = true;
      return false;
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.master && this.context) {
      try {
        this.master.gain.setTargetAtTime(this.enabled ? 0.18 : 0, this.context.currentTime, 0.025);
      } catch { /* An unavailable audio device must not affect gameplay. */ }
    }
    if (this.enabled) void this.unlock();
    return this.enabled;
  }

  toggle() {
    return this.setEnabled(!this.enabled);
  }

  tone(frequency, start, duration, volume = 0.25, type = 'sine', endFrequency) {
    const ctx = this.context;
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration * 0.8);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.018, duration * 0.1));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  play(type, stage = 1) {
    if (!this.enabled || !this.context || this.context.state !== 'running' || this.failed) return;
    try {
      const now = this.context.currentTime + 0.005;
      const level = Math.max(1, Math.min(5, stage));
      const root = [0, 220, 261.63, 293.66, 329.63, 392][level];
      if (type === 'apply' || type === 'tap') {
        this.tone(350, now, 0.065, 0.22, 'triangle', 180);
      } else if (type === 'notify' || type === 'mail') {
        this.tone(root * 2, now, 0.15, 0.28);
        this.tone(root * 3, now + 0.10, 0.25, 0.18);
      } else if (type === 'absorb' || type === 'absorption') {
        [1, 1.5, 2, 3].forEach((ratio, i) => {
          this.tone(root * ratio, now + i * 0.065, 0.32 + level * 0.025, 0.20, 'sine');
        });
        this.tone(root * 0.5, now + 0.17, 0.35, 0.32, 'triangle');
      } else if (type === 'evolve' || type === 'evolution') {
        [1, 1.25, 1.5, 2, 2.5, 3, 4].forEach((ratio, i) => {
          this.tone(root * ratio * 0.5, now + i * 0.095, 1.5, 0.18);
        });
        this.tone(root * 0.25, now, 1.7, 0.5, 'triangle', root * 0.5);
      } else if (type === 'offer') {
        [1, 1.25, 1.5, 2].forEach((ratio, i) => this.tone(392 * ratio, now + i * 0.12, 0.9, 0.22));
      } else if (type === 'reply') {
        this.tone(523.25, now, 0.25, 0.25);
        this.tone(392, now + 0.20, 0.9, 0.2);
        this.tone(196, now + 0.35, 1.5, 0.23, 'triangle');
      }
    } catch {
      // Audio is optional, including in browsers exposing incomplete audio APIs.
      this.failed = true;
    }
  }

  async destroy() {
    this.enabled = false;
    try { await this.context?.close(); } catch { /* Already closed. */ }
    this.context = null;
    this.master = null;
  }
}

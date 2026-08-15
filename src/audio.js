export class TowerAudio {
  constructor() {
    this.context = null;
    this.master = null;
    this.enabled = true;
    this.ambience = null;
  }

  async unlock() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? 0.24 : 0;
      this.master.connect(this.context.destination);
      this.startAmbience();
    }
    if (this.context.state === "suspended") await this.context.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.24 : 0, this.context.currentTime, 0.02);
    }
    return this.enabled;
  }

  startAmbience() {
    if (!this.context || this.ambience) return;
    const hum = this.context.createOscillator();
    const overtone = this.context.createOscillator();
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    hum.type = "sine";
    overtone.type = "triangle";
    hum.frequency.value = 60;
    overtone.frequency.value = 120;
    gain.gain.value = 0.014;
    filter.type = "lowpass";
    filter.frequency.value = 210;
    hum.connect(gain);
    overtone.connect(gain);
    gain.connect(filter);
    filter.connect(this.master);
    hum.start();
    overtone.start();
    this.ambience = { hum, overtone, gain };
  }

  tone({ frequency = 440, endFrequency = frequency, duration = 0.08, volume = 0.12, type = "square", delay = 0 }) {
    if (!this.context || !this.master || !this.enabled) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  noise({ duration = 0.12, volume = 0.08, cutoff = 900, delay = 0 }) {
    if (!this.context || !this.master || !this.enabled) return;
    const sampleRate = this.context.sampleRate;
    const buffer = this.context.createBuffer(1, Math.ceil(sampleRate * duration), sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    const now = this.context.currentTime + delay;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.buffer = buffer;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
  }

  relay() {
    this.tone({ frequency: 1180, endFrequency: 820, duration: 0.026, volume: 0.06 });
    this.tone({ frequency: 730, duration: 0.018, volume: 0.045, delay: 0.035 });
  }

  lever() {
    this.noise({ duration: 0.045, volume: 0.045, cutoff: 1350 });
    this.tone({ frequency: 180, endFrequency: 105, duration: 0.055, volume: 0.06, type: "triangle" });
  }

  crest() {
    this.tone({ frequency: 540, endFrequency: 360, duration: 0.06, volume: 0.055, type: "sine" });
  }

  couple(result) {
    const key = result?.assessment?.key;
    const speed = result?.mph ?? 2;
    if (key === "stall") {
      this.tone({ frequency: 125, endFrequency: 80, duration: 0.35, volume: 0.1, type: "sawtooth" });
      return;
    }
    if (key === "misroute" || key === "hard") {
      this.noise({ duration: 0.3, volume: 0.22, cutoff: 560 });
      this.tone({ frequency: 95, endFrequency: 42, duration: 0.34, volume: 0.22, type: "sawtooth" });
      this.alarm(0.18);
      return;
    }
    const force = Math.min(0.19, 0.055 + speed * 0.02);
    this.noise({ duration: 0.12, volume: force, cutoff: key === "rough" ? 720 : 1150 });
    this.tone({ frequency: key === "exact" ? 230 : 180, endFrequency: 92, duration: 0.16, volume: force, type: "triangle" });
    if (key === "exact") this.tone({ frequency: 880, duration: 0.09, volume: 0.045, type: "sine", delay: 0.1 });
  }

  alarm(delay = 0) {
    this.tone({ frequency: 710, duration: 0.13, volume: 0.14, type: "square", delay });
    this.tone({ frequency: 710, duration: 0.13, volume: 0.14, type: "square", delay: delay + 0.2 });
  }
}

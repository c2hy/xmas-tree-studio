// A tiny original carol loop, synthesized with WebAudio. No audio files needed.
// Notes are [midi, beats]; the melody is "Jingle Bells"-inspired but original.

const TEMPO = 112;
const melody = [
  [76, 1], [76, 1], [76, 2], [76, 1], [76, 1], [76, 2],
  [76, 1], [79, 1], [72, 1.5], [74, 0.5], [76, 4],
  [77, 1], [77, 1], [77, 1.5], [77, 0.5], [77, 1], [76, 1], [76, 1], [76, 0.5], [76, 0.5],
  [76, 1], [74, 1], [74, 1], [76, 1], [74, 2], [79, 2],
];
const bass = [48, 55, 48, 55, 50, 57, 43, 50];

const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor() {
    this.ctx = null;
    this.timer = null;
    this.playing = false;
    this.url = '';
    this.audio = null;
    this.onError = null;
    this.onBlocked = null;
  }

  // Switch the source. An empty url means the built-in synthesized carol.
  // External music is played through an <audio> element, so any URL the
  // browser can stream works (the server does not need CORS headers).
  setUrl(url) {
    url = url || '';
    if (url === this.url) return;
    const wasPlaying = this.playing;
    this.stop();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      this.audio = null;
    }
    this.url = url;
    if (url) {
      const audio = new Audio();
      audio.src = url;
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0.6;
      audio.addEventListener('error', () => this.onError?.(audio.error));
      this.audio = audio;
    }
    if (wasPlaying) this.start();
  }

  async start() {
    if (this.playing) return true;
    if (this.url) {
      if (!this.audio) return false;
      try {
        await this.audio.play();
        this.playing = true;
        return true;
      } catch (err) {
        if (err && err.name === 'NotAllowedError') this.onBlocked?.();
        else this.onError?.(err);
        return false;
      }
    }
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    // Browsers only let audio start after a user gesture. Do not await
    // resume(): outside a gesture it stays pending instead of rejecting.
    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
      this.onBlocked?.();
      return false;
    }
    this.playing = true;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.scheduledUntil = 0;
    this.tick();
    this.timer = setInterval(() => this.tick(), 120);
    return true;
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    if (this.audio) this.audio.pause();
    if (this.ctx && this.ctx.state === 'running' && !this.url) this.ctx.suspend().catch(() => {});
  }

  toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  tick() {
    if (!this.ctx || !this.playing) return;
    const beat = 60 / TEMPO;
    while (this.nextTime < this.ctx.currentTime + 0.5) {
      const [note, beats] = melody[this.step % melody.length];
      this.playBell(midiToHz(note), this.nextTime, beats * beat * 0.9, 0.12);
      if (this.step % 4 === 0) {
        const b = bass[Math.floor(this.step / 4) % bass.length];
        this.playPluck(midiToHz(b), this.nextTime, beat * 2, 0.07);
      }
      this.nextTime += beats * beat;
      this.step++;
    }
  }

  playBell(freq, t, dur, gain) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = freq;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = freq * 2.01;
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    o1.connect(g);
    o2.connect(g2).connect(g);
    g.connect(ctx.destination);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  playPluck(freq, t, dur, gain) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

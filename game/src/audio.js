// Sound with nothing but the Web Audio API: short oscillator blips and a soft
// thrust hum, no audio files. Everything is created lazily on the first user
// gesture, so the page never needs a network request for sound.
export function createAudio() {
  let context = null;
  let muted = false;
  let thrustNodes = null;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  function blip(frequency, seconds, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, ctx.currentTime);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (muted) this.setThrust(false);
      return muted;
    },
    get muted() { return muted; },
    survey() { blip(660, 0.25, 'sine', 0.12, 990); },
    mine() { blip(220, 0.08, 'square', 0.05, 180); },
    coin() { blip(880, 0.15, 'sine', 0.1, 1320); },
    contract() { blip(523, 0.12, 'sine', 0.1); setTimeout(() => blip(784, 0.2, 'sine', 0.1), 120); },
    hit() { blip(140, 0.2, 'sawtooth', 0.14, 60); },
    flare() { blip(440, 0.5, 'sawtooth', 0.08, 220); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.3, 'sine', 0.1), i * 140)); },
    lose() { blip(330, 0.8, 'sawtooth', 0.1, 55); },
    click() { blip(700, 0.05, 'sine', 0.06); },
    /** A quiet hum while the engine burns; call every frame with the thrust state. */
    setThrust(on) {
      if (muted || !on) {
        if (thrustNodes !== null) {
          try { thrustNodes.gain.gain.setValueAtTime(0.0001, context.currentTime); thrustNodes.osc.stop(context.currentTime + 0.1); } catch { /* already stopped */ }
          thrustNodes = null;
        }
        return;
      }
      const ctx = ensure();
      if (ctx === null || thrustNodes !== null) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(52, ctx.currentTime);
      gain.gain.setValueAtTime(0.035, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      thrustNodes = { osc, gain };
    },
  };
}

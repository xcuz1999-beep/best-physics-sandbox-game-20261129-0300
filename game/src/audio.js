// Synthesised sound: no audio files, just the Web Audio API shaping noise and
// tones into thuds, cracks, pops and a small win fanfare.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (!context) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function noiseBurst(duration, filterFreq, gainValue) {
    const ac = ensure();
    if (!ac || muted) return;
    const length = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ac.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(ac.destination);
    source.start();
  }

  function tone(freq, duration, type, gainValue, when = 0) {
    const ac = ensure();
    if (!ac || muted) return;
    const start = ac.currentTime + when;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(start);
    osc.stop(start + duration);
  }

  return {
    unlock() { ensure(); },
    setMuted(value) { muted = value; },
    isMuted() { return muted; },
    play(sound) {
      if (!sound) return;
      if (sound.type === 'thud') noiseBurst(0.12, 320, 0.25 * (sound.mag ?? 0.5));
      else if (sound.type === 'crack') noiseBurst(0.08, 1400, 0.3);
      else if (sound.type === 'bomb') {
        noiseBurst(0.5, 500, 0.7);
        tone(70, 0.4, 'sine', 0.5);
      } else if (sound.type === 'click') tone(660, 0.06, 'square', 0.12);
      else if (sound.type === 'fanfare') {
        [523, 659, 784, 1047].forEach((freq, i) => tone(freq, 0.28, 'triangle', 0.22, i * 0.12));
      }
    },
  };
}

let soundOn = true;
let audioCtx = null;
let noiseBuf = null;

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  if (!noiseBuf) {
    const len = Math.floor(audioCtx.sampleRate * 0.025);
    noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
  }
  return audioCtx;
}

function playTone(freq, dur, vol = 0.055, type = 'triangle', freqEnd = null, delay = 0) {
  if (!soundOn) return;
  try {
    const ac = ensureAudio();
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur);
  } catch (_) {}
}

// Bandpass-filtered noise impulse for realistic 40+ ABS ball-on-wood & rubber acoustics
function playNoiseClick(freq, q, dur, vol) {
  if (!soundOn) return;
  try {
    const ac = ensureAudio();
    const now = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(q, now);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
    src.stop(now + dur);
  } catch (_) {}
}

function sfxBounce(vol = 0.052) {
  playNoiseClick(2650, 3.6, 0.012, vol * 1.45);
  playTone(1080, 0.024, vol * 0.8, 'sine', 740);
}
function sfxPaddle(power = 1) {
  playNoiseClick(1600 + power * 420, 2.8, 0.014, 0.085);
  playTone(390 + power * 130, 0.036, 0.055, 'triangle', 230);
}
function sfxSmash() {
  playNoiseClick(2400, 2.2, 0.018, 0.13);
  playTone(650, 0.05, 0.082, 'triangle', 195);
}
function sfxChop() {
  playNoiseClick(3400, 4.6, 0.020, 0.06);
  playTone(285, 0.042, 0.042, 'sine', 195);
}
function sfxNet() {
  playNoiseClick(640, 2.0, 0.022, 0.065);
  playTone(175, 0.055, 0.045, 'triangle', 95);
}
function sfxPoint(won) { playTone(won ? 540 : 290, 0.068, 0.048, 'triangle', won ? 700 : 210); }
function sfxTension() {
  playTone(580, 0.065, 0.04, 'triangle', 620, 0);
  playTone(760, 0.085, 0.04, 'triangle', 790, 0.075);
}
function sfxIronClank(strength = 1) {
  playTone(135 + strength * 40, 0.065, 0.055 * Math.max(0.25, strength), 'triangle', 72);
  playTone(620 + strength * 140, 0.045, 0.032 * Math.max(0.25, strength), 'square', 410);
}
function sfxTennisPok(strength = 1) {
  playTone(270 + strength * 60, 0.05, 0.045 * Math.max(0.25, strength), 'triangle', 140);
}

export const sounds = { sfxBounce, sfxPaddle, sfxSmash, sfxChop, sfxNet, sfxPoint, sfxTension };
export { soundOn, sfxIronClank, sfxTennisPok };
export function toggleSound() {
  soundOn = !soundOn;
}

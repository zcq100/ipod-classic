const preferenceKey = 'pocket-stereo-clicker';
const AudioEngine = window.AudioContext || window.webkitAudioContext;
let context;
let lastTick = -Infinity;
let enabled = true;

try {
  enabled = localStorage.getItem(preferenceKey) !== 'off';
} catch {
  // Keep the preference in memory when storage is unavailable.
}

export function clickerEnabled() {
  return enabled;
}

export function setClickerEnabled(value) {
  enabled = value;
  try {
    localStorage.setItem(preferenceKey, enabled ? 'on' : 'off');
  } catch {
    // The current session still respects the preference.
  }
}

export function prepareClicker() {
  if (!enabled || !AudioEngine) return;
  try {
    context ??= new AudioEngine();
    if (context.state === 'suspended') context.resume().catch(() => {});
  } catch {
    // Navigation remains usable when the audio device is unavailable.
  }
}

export function clickSound(kind = 'tick') {
  prepareClicker();
  if (!enabled || !context || context.state === 'closed') return;
  const start = context.currentTime + .006;
  if (kind === 'tick' && start - lastTick < .022) return;
  if (kind === 'tick') lastTick = start;
  const length = kind === 'tick' ? .012 : .025;
  const pitch = kind === 'back' ? 1250 : kind === 'confirm' ? 2100 : 2800;
  const tone = context.createOscillator();
  const envelope = context.createGain();
  tone.type = 'triangle';
  tone.frequency.setValueAtTime(pitch, start);
  tone.frequency.exponentialRampToValueAtTime(pitch * .42, start + length);
  envelope.gain.setValueAtTime(.0001, start);
  envelope.gain.linearRampToValueAtTime(kind === 'tick' ? .045 : .075, start + .0015);
  envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
  tone.connect(envelope).connect(context.destination);
  tone.start(start);
  tone.stop(start + length);
}

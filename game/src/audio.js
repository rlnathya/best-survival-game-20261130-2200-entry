// WebAudio bleeps for EMBERFALL. Everything is synthesized — no audio files,
// no network — and every call is guarded, so the headless harness (no
// AudioContext) simply hears nothing. M toggles mute.
export function createAudio() {
  return { ctx: null, muted: false, master: null };
}

function ensureCtx(a) {
  if (a.ctx || typeof window === 'undefined' || !window.AudioContext) return a.ctx;
  try {
    a.ctx = new window.AudioContext();
    a.master = a.ctx.createGain();
    a.master.gain.value = 0.22;
    a.master.connect(a.ctx.destination);
  } catch (err) { a.ctx = null; }
  return a.ctx;
}

function tone(a, freq, dur, type, vol, slideTo) {
  if (a.muted) return;
  const ctx = ensureCtx(a);
  if (!ctx || !a.master) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.5, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain); gain.connect(a.master);
    osc.start(); osc.stop(ctx.currentTime + dur + 0.02);
  } catch (err) { /* audio is cosmetic; never break the game */ }
}

export function playChop(a) { tone(a, 190, 0.09, 'square', 0.5, 90); tone(a, 320, 0.06, 'triangle', 0.3, 180); }
export function playPickup(a) { tone(a, 660, 0.1, 'sine', 0.45, 990); }
export function playCraft(a) { tone(a, 440, 0.08, 'triangle', 0.4, 660); tone(a, 660, 0.12, 'triangle', 0.35, 880); }
export function playEat(a) { tone(a, 520, 0.09, 'sine', 0.4, 380); }
export function playHurt(a) { tone(a, 140, 0.22, 'sawtooth', 0.55, 60); }
export function playGrowl(a) { tone(a, 82, 0.5, 'sawtooth', 0.35, 55); tone(a, 110, 0.4, 'square', 0.18, 70); }
export function playWolfDie(a) { tone(a, 300, 0.25, 'sawtooth', 0.4, 60); }
export function playDawn(a) { tone(a, 392, 0.3, 'sine', 0.35, 523); tone(a, 523, 0.4, 'sine', 0.3, 784); }
export function playDusk(a) { tone(a, 220, 0.4, 'triangle', 0.35, 147); }
export function playFeat(a) { tone(a, 523, 0.12, 'sine', 0.4, 523); tone(a, 659, 0.12, 'sine', 0.4, 659); tone(a, 784, 0.22, 'sine', 0.4, 784); }
export function playBuild(a) { tone(a, 240, 0.1, 'square', 0.4, 160); tone(a, 180, 0.14, 'square', 0.35, 120); }
export function playFire(a) { tone(a, 1200, 0.3, 'sine', 0.08, 900); }
export function resumeAudio(a) { const ctx = ensureCtx(a); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }

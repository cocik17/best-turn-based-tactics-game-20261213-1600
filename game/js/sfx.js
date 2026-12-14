// Emberfall Tactics — tiny WebAudio sound effects, no audio files.
"use strict";

let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}
function tone(freq, dur, type, gain, slideTo) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type || "triangle";
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain || 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
function sfxMove() { tone(300, 0.09, "sine", 0.04, 420); }
function sfxHit(crit) { tone(crit ? 180 : 140, 0.16, "sawtooth", 0.09, 70); if (crit) setTimeout(() => tone(880, 0.14, "square", 0.05), 60); }
function sfxMiss() { tone(700, 0.14, "sine", 0.05, 380); }
function sfxHeal() { tone(620, 0.16, "sine", 0.06); setTimeout(() => tone(930, 0.2, "sine", 0.06), 110); }
function sfxTurn() { tone(440, 0.12, "triangle", 0.06); setTimeout(() => tone(660, 0.14, "triangle", 0.06), 100); }
function sfxVictory() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.09), i * 150)); }
function sfxDefeat() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.34, "triangle", 0.09), i * 190)); }

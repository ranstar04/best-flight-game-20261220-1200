// EMBERWING — Dusk Courier: game loop, input, objectives and scoring.
// Lift off the valley strip, thread the eight courier rings in order,
// then land back on the runway. Clean rings, a soft touchdown and
// daylight to spare all feed the score.

import { RINGS, bearingTo, distanceTo } from './world.js';
import { newPlane, stepPlane, clamp, KNOTS } from './flight.js';
import { draw } from './render.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const sound = new Sound();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  plane: newPlane(),
  mode: 'title',           // title | playing | paused | done
  view: 'chase',
  ringIndex: 0,
  score: 0,
  best: loadBest(),
  elapsed: 0,
  time: 0,
  message: '',
  messageUntil: 0,
  particles: [],
  wind: { x: 2.4, z: 0.6 },
  windLabel: '5 kt E',
  resultLines: [],
  tookOffAt: null,
};

const keys = new Set();
const mouse = { x: 0, y: 0, active: false };

function loadBest() {
  try { return Number(localStorage.getItem('emberwing-best')) || 0; } catch { return 0; }
}
function saveBest() {
  try { localStorage.setItem('emberwing-best', String(state.best)); } catch { /* private mode */ }
}

function reset() {
  state.plane = newPlane();
  state.ringIndex = 0;
  state.score = 0;
  state.elapsed = 0;
  state.particles = [];
  state.resultLines = [];
  state.tookOffAt = null;
  say('Full throttle with W — rotate at 55 kt', 4.5);
}

function say(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function start() {
  sound.ensure();
  if (state.mode === 'title' || state.mode === 'done') {
    reset();
    state.mode = 'playing';
  }
}

// Deterministic scenes for the entry screenshots: real game state,
// frozen mid-flight so the render is the game's own.
function applyShot(n) {
  const p = state.plane;
  state.mode = 'playing';
  if (n === '1') {
    Object.assign(p, { x: 0, y: 34, z: -60, heading: 0, pitch: 8, bank: 0, speed: 39, throttle: 0.92, airborne: true, vspeed: 5.4 });
    state.ringIndex = 0; state.score = 0; state.elapsed = 21;
    say('Cleared for takeoff — River Gate ahead', 999);
  } else if (n === '2') {
    Object.assign(p, { x: 1180, y: 292, z: 3300, heading: 27, pitch: 2, bank: -16, speed: 53, throttle: 0.78, airborne: true, vspeed: 1.8 });
    state.ringIndex = 2; state.score = 2450; state.elapsed = 96;
    say('Pine Shoulder — hold her steady', 999);
  } else if (n === '3') {
    Object.assign(p, { x: 690, y: 498, z: 6120, heading: 37, pitch: 3, bank: 21, speed: 57, throttle: 0.84, airborne: true, vspeed: 3.1 });
    state.ringIndex = 4; state.score = 5120; state.elapsed = 171;
    state.view = 'cockpit';
    say('Cloud Shelf in sight', 999);
  } else if (n === '4') {
    Object.assign(p, { x: 14, y: 104, z: 1280, heading: 181, pitch: -4, bank: 3, speed: 37, throttle: 0.34, airborne: true, vspeed: -2.6 });
    state.ringIndex = RINGS.length; state.score = 9840; state.elapsed = 286;
    say('Final approach — gentle now', 999);
  }
}
if (shot) applyShot(shot);

function controls() {
  let pitch = 0, bank = 0, throttleDelta = 0;
  if (keys.has('ArrowUp')) pitch -= 1;      // stick forward, nose down
  if (keys.has('ArrowDown')) pitch += 1;    // pull back, nose up
  if (keys.has('ArrowLeft') || keys.has('KeyA')) bank -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) bank += 1;
  if (mouse.active && pitch === 0 && bank === 0) {
    bank = clamp(mouse.x * 1.35, -1, 1);
    pitch = clamp(mouse.y * 1.25, -1, 1);
  }
  if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) throttleDelta += 0.55;
  if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) throttleDelta -= 0.7;
  return { pitch, bank, throttleDelta, brake: keys.has('Space') };
}

function updateWind() {
  const gust = Math.sin(state.time * 0.23) + Math.sin(state.time * 0.071 + 2) * 0.7;
  state.wind.x = 2.2 + gust * 1.5;
  state.wind.z = Math.cos(state.time * 0.11) * 1.1;
  const kt = Math.round(Math.hypot(state.wind.x, state.wind.z) * KNOTS);
  const from = state.wind.x >= 0 ? 'W' : 'E';
  state.windLabel = `${kt} kt from ${from}`;
}

function spawnExhaust(dt) {
  const p = state.plane;
  if (state.view !== 'chase' || p.throttle < 0.08) return;
  if (Math.random() < dt * 42) {
    state.particles.push({
      x: 640 + (Math.random() - 0.5) * 30 - p.bank * 1.1,
      y: 556 + Math.random() * 10,
      vx: -p.bank * 1.6 + (Math.random() - 0.5) * 22,
      vy: 66 + Math.random() * 44,
      r: 3 + Math.random() * 5,
      life: 0.85,
      color: 'rgba(255,214,170,.8)',
    });
  }
}

function burst(color) {
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 60 + Math.random() * 300;
    state.particles.push({
      x: 640, y: 330,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      r: 2 + Math.random() * 4, life: 1, color,
    });
  }
}

function checkRing() {
  const ring = RINGS[state.ringIndex];
  if (!ring) return;
  const p = state.plane;
  const d = Math.hypot(ring.x - p.x, ring.y - p.y, ring.z - p.z);
  if (d < ring.r * 0.94) {
    const centreBonus = Math.round(400 * (1 - d / ring.r));
    const gained = 1000 + centreBonus;
    state.score += gained;
    state.ringIndex += 1;
    burst('#ffcf6e');
    sound.chime(state.ringIndex * 2);
    if (state.ringIndex < RINGS.length) {
      say(`${ring.name} clear  +${gained} — next: ${RINGS[state.ringIndex].name}`);
    } else {
      say(`All rings clear  +${gained} — bring her home to the strip`, 4.5);
    }
  }
}

function finish() {
  const p = state.plane;
  state.mode = 'done';
  sound.thump(p.crashed);
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  const timeText = `${mins}:${String(secs).padStart(2, '0')}`;
  if (p.crashed) {
    state.resultLines = [
      `The valley keeps the mail tonight. Rings cleared: ${state.ringIndex} / ${RINGS.length}.`,
      `Score ${state.score} · flight time ${timeText}`,
      'Tip: land slow, level and gentle — under 90 kt, sink above −800 ft/min.',
    ];
  } else {
    const daylight = Math.max(0, Math.round(2400 - state.elapsed * 5));
    const touchdown = p.offField ? 350 : 1200;
    state.score += daylight + touchdown;
    state.resultLines = [
      p.offField
        ? 'A meadow landing — the mail is safe, the farmer is surprised.'
        : 'Wheels kiss the strip as the runway lights take over from the sun.',
      `Rings ${state.ringIndex} / ${RINGS.length} · touchdown +${touchdown} · daylight +${daylight}`,
      `Final score ${state.score} · flight time ${timeText}`,
    ];
  }
  if (state.score > state.best) {
    state.best = state.score;
    saveBest();
    state.resultLines.push('A new best for the dusk courier.');
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  if (state.mode === 'playing' && !shot) {
    state.elapsed += dt;
    updateWind();
    const wasAirborne = state.plane.airborne;
    stepPlane(state.plane, controls(), dt, state.wind);
    if (!wasAirborne && state.plane.airborne && state.tookOffAt === null) {
      state.tookOffAt = state.elapsed;
      say('Airborne — climb to River Gate');
    }
    checkRing();
    spawnExhaust(dt);
    sound.update(state.plane.throttle, state.plane.speed * KNOTS);
    if (state.plane.crashed || state.plane.landed) finish();
  }

  for (const pt of state.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 26 * dt;
    pt.life -= dt * 0.85;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);

  draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- Input ---------------------------------------------------------------

window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  sound.ensure();
  if (e.code === 'Enter' && state.mode !== 'playing') start();
  if (e.code === 'KeyR' && state.mode !== 'title') { reset(); state.mode = 'playing'; }
  if (e.code === 'KeyP' && (state.mode === 'playing' || state.mode === 'paused')) {
    state.mode = state.mode === 'playing' ? 'paused' : 'playing';
  }
  if (e.code === 'KeyC') state.view = state.view === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyM') say(sound.toggleMute() ? 'Sound off' : 'Sound on', 1.4);
});
window.addEventListener('keyup', e => keys.delete(e.code));

canvas.addEventListener('pointermove', e => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener('pointerleave', () => { mouse.active = false; });
canvas.addEventListener('pointerdown', () => {
  sound.ensure();
  if (state.mode === 'title') start();
  else if (state.mode === 'done') { reset(); state.mode = 'playing'; }
});

// Exposed for local play-testing and screenshot checks.
window.__emberwing = { state, RINGS, bearingTo, distanceTo };

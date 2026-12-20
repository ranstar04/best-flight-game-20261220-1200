// Flight model for the little ember-winged monoplane.
// Arcade-true rather than simulator-true: bank turns you, pitch trades
// speed for height, the throttle feeds both, and a slow nose-high
// aeroplane stalls and drops its nose until the speed comes back.

import { groundHeight } from './world.js';

export const KNOTS = 1.94384; // m/s -> knots

export function newPlane() {
  return {
    x: 0, y: 2, z: -330,          // lined up on the strip, facing north
    heading: 0,                    // degrees, 0 = north, clockwise
    pitch: 0,                      // degrees, + nose up
    bank: 0,                       // degrees, + right wing down
    speed: 0,                      // m/s
    throttle: 0,                   // 0..1
    vspeed: 0,                     // m/s vertical
    airborne: false,
    stalled: false,
    crashed: false,
    landed: false,
    gearDown: true,
  };
}

// controls: { pitch: -1..1, bank: -1..1, throttleDelta, brake }
export function stepPlane(p, controls, dt, wind) {
  if (p.crashed || p.landed) return;

  p.throttle = clamp(p.throttle + controls.throttleDelta * dt, 0, 1);

  // Bank and pitch ease toward what the pilot asks for; the aeroplane has
  // weight, so nothing snaps.
  const bankTarget = controls.bank * 52;
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 2.6);
  const pitchTarget = controls.pitch * 17;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.2);

  // Engine thrust against drag, gravity along the flight path, air brake.
  const thrust = p.throttle * 8.5;
  const drag = 0.0028 * p.speed * p.speed + (controls.brake ? 4.5 : 0);
  const gravityAlong = Math.sin(p.pitch * Math.PI / 180) * 9.81;
  p.speed = Math.max(0, p.speed + (thrust - drag - gravityAlong) * dt);

  // Stall: below flying speed with the nose up, lift gives up.
  const flyingSpeed = 24; // ~47 kt
  p.stalled = p.airborne && p.speed < flyingSpeed && p.pitch > 4;
  if (p.stalled) p.pitch -= dt * 26;

  // Turning comes from bank, scaled by speed; on the ground, rudder steers.
  if (p.airborne) {
    p.heading = (p.heading + Math.tan(p.bank * Math.PI / 180) * 9.81 / Math.max(18, p.speed) * dt * 57.3 + 360) % 360;
  } else if (p.speed > 2) {
    p.heading = (p.heading + controls.bank * dt * 14 + 360) % 360;
  }

  const rad = p.heading * Math.PI / 180;
  const lift = p.airborne ? Math.sin(p.pitch * Math.PI / 180) * p.speed : 0;
  // Below best-glide speed the wing sinks even with the nose level, so a
  // flare bleeds speed and settles onto the strip instead of floating.
  const sink = p.airborne ? Math.max(0, 27 - p.speed) * 0.32 : 0;
  p.vspeed = p.airborne ? lift - sink - (p.stalled ? 7 : 0) : 0;

  p.x += (Math.sin(rad) * p.speed + wind.x) * dt;
  p.z += (Math.cos(rad) * p.speed + wind.z) * dt;
  p.y += p.vspeed * dt;

  const ground = groundHeight(p.x, p.z);
  const onStrip = Math.abs(p.x) < 30 && p.z > -460 && p.z < 460;
  const floor = onStrip ? 0 : ground;

  if (!p.airborne) {
    p.y = floor + 2;
    if (p.speed > 27 && p.pitch > 3) { p.airborne = true; p.y += 1; }
  } else if (p.y <= floor + 2) {
    // Touchdown: gentle, level and slow on the strip is a landing;
    // anything else is a story for the hangar wall.
    const gentle = p.vspeed > -4.2 && Math.abs(p.bank) < 14 && p.speed < 46;
    if (onStrip && gentle) { p.landed = true; p.y = 2; }
    else if (gentle && p.speed < 34) { p.landed = true; p.y = floor + 2; p.offField = true; }
    else { p.crashed = true; p.y = floor + 2; }
    p.airborne = false;
  }

  // Keep the courier inside the valley bowl.
  p.y = Math.min(p.y, 1650);
  const range = Math.hypot(p.x, p.z - 3200);
  if (range > 7600) {
    const back = Math.atan2(-p.x, 3200 - p.z) * 180 / Math.PI;
    p.heading += shortestTurn(p.heading, (back + 360) % 360) * dt * 0.5;
  }
}

export function shortestTurn(from, to) {
  return ((to - from + 540) % 360) - 180;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

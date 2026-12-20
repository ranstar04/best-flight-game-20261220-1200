// Renderer: a painterly pseudo-3D chase / cockpit view over Ember Valley.
// Everything is drawn with canvas paths — dusk sky, layered ridges, the
// patchwork valley floor, river, runway, courier rings, the aeroplane
// herself, and a lit instrument panel with HUD tapes.

import { RINGS, RUNWAY, HOUSES, PINES, CLOUDS, hash2, riverX, groundHeight } from './world.js';
import { KNOTS, shortestTurn, clamp } from './flight.js';

const W = 1280, H = 720;
const FIELD_COLORS = ['#5d7a3a', '#7a8c3f', '#a8893c', '#c2a24d', '#4e6e42', '#8a7a3b', '#67784a', '#97a04a'];

export function draw(ctx, s) {
  const p = s.plane;
  const horizon = 318 + p.pitch * 5.2 + (s.view === 'cockpit' ? 26 : 0);
  const camY = p.y + (s.view === 'cockpit' ? 3 : 9);

  drawSky(ctx, p, horizon, s.time);
  drawRidges(ctx, p, horizon);

  // The world rolls against the bank, the way a real horizon does.
  ctx.save();
  ctx.translate(W / 2, horizon);
  ctx.rotate(-p.bank * Math.PI / 180 * 0.62);
  ctx.translate(-W / 2, -horizon);
  const proj = makeProjector(p, horizon, camY);
  const soft = makeProjector(p, horizon, camY, true);
  drawGround(ctx, p, soft, horizon);
  drawRiver(ctx, p, soft);
  drawRunway(ctx, p, soft, s.time);
  drawHouses(ctx, p, proj);
  drawPines(ctx, p, proj);
  drawRings(ctx, s, proj);
  drawClouds(ctx, p, proj, s.time);
  ctx.restore();

  drawParticles(ctx, s);
  if (s.view === 'cockpit') drawCockpit(ctx, s);
  else drawAeroplane(ctx, s);

  drawHud(ctx, s);
  drawPanel(ctx, s);
  if (s.mode === 'title') drawTitle(ctx, s);
  if (s.mode === 'done') drawDone(ctx, s);
  if (s.mode === 'paused') drawPaused(ctx);
}

function makeProjector(p, horizon, camY, soft = false) {
  const rad = p.heading * Math.PI / 180;
  const sin = Math.sin(rad), cos = Math.cos(rad);
  const F = 780;
  return (x, y, z) => {
    const dx = x - p.x, dz = z - p.z;
    const rawForward = dx * sin + dz * cos;
    const right = dx * cos - dz * sin;
    if (rawForward < 9 && !soft) return null;
    const forward = soft ? Math.max(rawForward, 16) : rawForward;
    return {
      x: W / 2 + (right / forward) * F,
      y: horizon - ((y - camY) / forward) * F,
      scale: F / forward,
      forward: rawForward,
    };
  };
}

function drawSky(ctx, p, horizon, time) {
  const g = ctx.createLinearGradient(0, 0, 0, horizon + 90);
  g.addColorStop(0, '#241743');
  g.addColorStop(0.42, '#5b2560');
  g.addColorStop(0.72, '#b23a5e');
  g.addColorStop(0.92, '#ef7d4a');
  g.addColorStop(1, '#f9c06a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Early stars in the indigo overhead.
  ctx.fillStyle = 'rgba(255,244,214,.8)';
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 5) * W;
    const y = hash2(i, 9) * horizon * 0.55;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * (1 - y / (horizon * 0.7));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // The sun sits in the west; it swings across the sky as you turn.
  const sunTurn = shortestTurn(p.heading, 272);
  if (Math.abs(sunTurn) < 95) {
    const sx = W / 2 + Math.tan(sunTurn * Math.PI / 180) * 780;
    const sy = horizon - 46;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 330);
    glow.addColorStop(0, 'rgba(255,214,140,.95)');
    glow.addColorStop(0.18, 'rgba(255,160,90,.55)');
    glow.addColorStop(1, 'rgba(255,120,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 340, sy - 340, 680, 680);
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  }

  // A pale moon rising in the east, opposite the sunset.
  const moonTurn = shortestTurn(p.heading, 92);
  if (Math.abs(moonTurn) < 80) {
    const mx = W / 2 + Math.tan(moonTurn * Math.PI / 180) * 780;
    const my = horizon - 235;
    ctx.fillStyle = '#f4ecd8';
    ctx.beginPath(); ctx.arc(mx, my, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(91,37,96,.55)';
    ctx.beginPath(); ctx.arc(mx + 9, my - 5, 18, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRidges(ctx, p, horizon) {
  const layers = [
    { base: horizon + 6, amp: 118, color: '#4a2456', par: 6.5, seed: 3 },
    { base: horizon + 26, amp: 76, color: '#38204a', par: 11, seed: 17 },
  ];
  for (const L of layers) {
    ctx.fillStyle = L.color;
    ctx.beginPath();
    ctx.moveTo(-80, H);
    for (let x = -80; x <= W + 80; x += 32) {
      const t = (x + p.heading * L.par) * 0.004 + L.seed;
      const peak = Math.abs(Math.sin(t * 1.7)) * 0.65 + Math.abs(Math.sin(t * 4.3 + 1)) * 0.35;
      // Snow-free ember ridges, higher toward the valley walls.
      ctx.lineTo(x, L.base - peak * L.amp - Math.max(0, Math.abs(x - W / 2) - 430) * 0.16);
    }
    ctx.lineTo(W + 80, H);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGround(ctx, p, proj, horizon) {
  ctx.fillStyle = '#46543a';
  ctx.fillRect(-500, horizon, W + 1000, H - horizon + 500);

  // Patchwork fields as perspective bands ahead of the aeroplane: each
  // band is a strip of ground at a fixed distance, split into fields by
  // the world grid, so the foreground fills cleanly at any bank angle.
  const rad = p.heading * Math.PI / 180;
  const fx = Math.sin(rad), fz = Math.cos(rad);   // forward
  const rx = Math.cos(rad), rz = -Math.sin(rad);  // right
  const bands = [18, 34, 56, 88, 134, 198, 288, 416, 600, 868, 1260, 1840, 2700, 4000, 6000];
  const cell = 260;
  for (let bi = bands.length - 2; bi >= 0; bi--) {
    const d0 = bands[bi], d1 = bands[bi + 1];
    const reach = d1 * 1.45 + 320;
    for (let r = -Math.ceil(reach / cell) * cell; r < reach; r += cell) {
      const corners = [[d0, r], [d0, r + cell], [d1, r + cell], [d1, r]].map(([d, rr]) => {
        const wx = p.x + fx * d + rx * rr;
        const wz = p.z + fz * d + rz * rr;
        return proj(wx, Math.min(groundHeight(wx, wz) * 0.55, 86), wz);
      });
      if (corners.some(c => !c)) continue;
      if (corners.every(c => c.x < -160 || c.x > W + 160)) continue;
      const midX = p.x + fx * (d0 + d1) / 2 + rx * (r + cell / 2);
      const midZ = p.z + fz * (d0 + d1) / 2 + rz * (r + cell / 2);
      const h = hash2(Math.floor(midX / cell), Math.floor(midZ / cell));
      ctx.fillStyle = FIELD_COLORS[Math.floor(h * FIELD_COLORS.length)];
      // Dusk haze eats the far fields first.
      ctx.globalAlpha = clamp(1.12 - d1 / 5600, 0.22, 1);
      ctx.beginPath();
      corners.forEach((c, i) => i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y));
      ctx.closePath();
      ctx.fill();
      if (d1 < 2400) {
        ctx.globalAlpha *= 0.45;
        ctx.strokeStyle = '#2e3d28';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawRiver(ctx, p, proj) {
  const zStart = Math.floor((p.z - 600) / 220) * 220;
  for (let z = zStart + 5200; z >= zStart; z -= 220) {
    const a = proj(riverX(z) - 46, 1, z);
    const b = proj(riverX(z) + 46, 1, z);
    const c = proj(riverX(z + 220) + 46, 1, z + 220);
    const d = proj(riverX(z + 220) - 46, 1, z + 220);
    if (!a || !b || !c || !d) continue;
    if (Math.max(a.forward, b.forward, c.forward, d.forward) < 0) continue;
    const g = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
    g.addColorStop(0, '#e8875a');
    g.addColorStop(0.5, '#7a4a7e');
    g.addColorStop(1, '#3c3a6e');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRunway(ctx, p, proj, time) {
  const { x, z0, z1, halfWidth } = RUNWAY;
  ctx.fillStyle = '#33313d';
  for (let z = z0; z < z1; z += 60) {
    const a = proj(x - halfWidth, 0.4, z), b = proj(x + halfWidth, 0.4, z);
    const c = proj(x + halfWidth, 0.4, z + 60), d = proj(x - halfWidth, 0.4, z + 60);
    if (!a || !b || !c || !d) continue;
    if (Math.max(a.forward, b.forward, c.forward, d.forward) < 0) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(244,227,178,.85)';
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    let started = false;
    for (let z = z0; z <= z1; z += 60) {
      const pt = proj(x + side * halfWidth, 0.5, z);
      if (!pt) continue;
      if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
  }

  // Centreline dashes and threshold bars.
  ctx.fillStyle = '#f7ecd0';
  for (let z = z0 + 40; z < z1 - 30; z += 72) {
    const p1 = proj(x - 1.6, 0.6, z), p2 = proj(x + 1.6, 0.6, z);
    const p3 = proj(x + 1.6, 0.6, z + 34), p4 = proj(x - 1.6, 0.6, z + 34);
    if (!p1 || !p2 || !p3 || !p4) continue;
    if (Math.max(p1.forward, p2.forward, p3.forward, p4.forward) < 0) continue;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y);
    ctx.closePath(); ctx.fill();
  }
  // Edge lights, amber and alive.
  for (let z = z0; z <= z1; z += 84) {
    for (const side of [-1, 1]) {
      const pt = proj(x + side * (halfWidth + 5), 1.6, z);
      if (!pt) continue;
      const r = clamp(pt.scale * 2.4, 1.2, 7);
      const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * 4);
      glow.addColorStop(0, 'rgba(255,196,92,.95)');
      glow.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // The little hangar and windsock beside the strip.
  const hangar = proj(-120, 0, -260);
  if (hangar) {
    const w = 90 * hangar.scale, h = 34 * hangar.scale;
    ctx.fillStyle = '#5a3a4e';
    ctx.fillRect(hangar.x - w / 2, hangar.y - h, w, h);
    ctx.fillStyle = '#7a4a56';
    ctx.beginPath();
    ctx.moveTo(hangar.x - w / 2 - 4, hangar.y - h);
    ctx.lineTo(hangar.x, hangar.y - h - h * 0.55);
    ctx.lineTo(hangar.x + w / 2 + 4, hangar.y - h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(hangar.x - w * 0.18, hangar.y - h * 0.62, w * 0.36, h * 0.62);
  }
  const sock = proj(64, 0, -180);
  if (sock) {
    const h = 26 * sock.scale;
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = Math.max(1, sock.scale * 1.2);
    ctx.beginPath(); ctx.moveTo(sock.x, sock.y); ctx.lineTo(sock.x, sock.y - h); ctx.stroke();
    const flap = Math.sin(time * 3.1) * 3 * sock.scale;
    ctx.fillStyle = '#ef7d4a';
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y - h);
    ctx.lineTo(sock.x + 22 * sock.scale, sock.y - h + 4 * sock.scale + flap);
    ctx.lineTo(sock.x, sock.y - h + 8 * sock.scale);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouses(ctx, p, proj) {
  const near = HOUSES
    .map(h => ({ h, d: Math.hypot(h.x - p.x, h.z - p.z) }))
    .filter(o => o.d < 4200)
    .sort((a, b) => b.d - a.d);
  for (const { h } of near) {
    const base = proj(h.x, groundHeight(h.x, h.z), h.z);
    if (!base || base.x < -80 || base.x > W + 80) continue;
    const w = h.w * base.scale, ht = h.h * base.scale;
    if (w < 2) continue;
    ctx.fillStyle = h.hue > 0.5 ? '#6e4a52' : '#7a5a48';
    ctx.fillRect(base.x - w / 2, base.y - ht, w, ht);
    ctx.fillStyle = '#46304a';
    ctx.beginPath();
    ctx.moveTo(base.x - w / 2 - 2, base.y - ht);
    ctx.lineTo(base.x, base.y - ht - ht * 0.6);
    ctx.lineTo(base.x + w / 2 + 2, base.y - ht);
    ctx.closePath(); ctx.fill();
    if (w > 9) {
      ctx.fillStyle = '#ffd98a';
      ctx.fillRect(base.x - w * 0.28, base.y - ht * 0.68, Math.max(2, w * 0.16), Math.max(2, ht * 0.24));
      ctx.fillRect(base.x + w * 0.12, base.y - ht * 0.68, Math.max(2, w * 0.16), Math.max(2, ht * 0.24));
    }
  }
}

function drawPines(ctx, p, proj) {
  const near = PINES
    .map(t => ({ t, d: Math.hypot(t.x - p.x, t.z - p.z) }))
    .filter(o => o.d < 3600)
    .sort((a, b) => b.d - a.d);
  for (const { t } of near) {
    const base = proj(t.x, groundHeight(t.x, t.z), t.z);
    if (!base || base.x < -60 || base.x > W + 60) continue;
    const h = 30 * t.s * base.scale;
    if (h < 3) continue;
    const w = h * 0.34;
    ctx.fillStyle = '#24382e';
    for (let tier = 0; tier < 3; tier++) {
      const ty = base.y - h * (0.25 + tier * 0.26);
      const tw = w * (1 - tier * 0.26);
      ctx.beginPath();
      ctx.moveTo(base.x - tw, ty);
      ctx.lineTo(base.x, ty - h * 0.42);
      ctx.lineTo(base.x + tw, ty);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawRings(ctx, s, proj) {
  RINGS.forEach((ring, i) => {
    const c = proj(ring.x, ring.y, ring.z);
    if (!c) return;
    const r = ring.r * c.scale;
    if (r < 3 || c.x < -r - 60 || c.x > W + r + 60) return;
    const isNext = i === s.ringIndex;
    const done = i < s.ringIndex;
    const pulse = isNext ? 1 + Math.sin(s.time * 3.4) * 0.045 : 1;
    ctx.save();
    if (isNext) {
      ctx.shadowColor = 'rgba(255,190,80,.95)';
      ctx.shadowBlur = 34;
    }
    ctx.strokeStyle = done ? 'rgba(150,220,190,.35)' : isNext ? '#ffcf6e' : 'rgba(110,230,205,.55)';
    ctx.lineWidth = clamp(r * 0.085, 2, 17);
    ctx.beginPath(); ctx.arc(c.x, c.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = done ? 'rgba(150,220,190,.2)' : isNext ? 'rgba(255,240,200,.95)' : 'rgba(200,255,240,.5)';
    ctx.lineWidth = clamp(r * 0.03, 1, 6);
    ctx.beginPath(); ctx.arc(c.x, c.y, r * pulse * 0.9, 0, Math.PI * 2); ctx.stroke();
    // Lanterns around the rim.
    const lanterns = 10;
    for (let k = 0; k < lanterns; k++) {
      const a = (k / lanterns) * Math.PI * 2 + s.time * (isNext ? 0.35 : 0.08);
      const lx = c.x + Math.cos(a) * r * pulse;
      const ly = c.y + Math.sin(a) * r * pulse;
      ctx.fillStyle = isNext ? '#ffe9a8' : 'rgba(190,255,235,.75)';
      ctx.beginPath(); ctx.arc(lx, ly, clamp(r * 0.045, 1.4, 6), 0, Math.PI * 2); ctx.fill();
    }
    if (isNext && r > 26) {
      ctx.fillStyle = 'rgba(255,240,205,.95)';
      ctx.font = `600 ${clamp(r * 0.24, 13, 30)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText(ring.name, c.x, c.y - r * pulse - 14);
    }
    ctx.restore();
  });
}

function drawClouds(ctx, p, proj, time) {
  for (const cloud of CLOUDS) {
    const x = cloud.x + ((time * cloud.drift) % 9000);
    const c = proj(x > 4500 ? x - 9000 : x, cloud.y, cloud.z);
    if (!c) continue;
    const w = cloud.s * c.scale;
    if (w < 14 || c.forward < 700 || c.x < -w || c.x > W + w) continue;
    ctx.save();
    ctx.globalAlpha = clamp(0.5 - c.forward / 14000, 0.1, 0.42);
    for (let i = 0; i < 5; i++) {
      const ox = (hash2(i, cloud.z) - 0.5) * w * 1.15;
      const oy = (hash2(cloud.x, i) - 0.5) * w * 0.16;
      const rr = w * (0.22 + hash2(i * 3, cloud.y) * 0.2);
      const g = ctx.createRadialGradient(c.x + ox, c.y + oy - rr * 0.3, 2, c.x + ox, c.y + oy, rr);
      g.addColorStop(0, 'rgba(255,205,170,.9)');
      g.addColorStop(0.6, 'rgba(214,130,150,.55)');
      g.addColorStop(1, 'rgba(160,90,140,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(c.x + ox, c.y + oy, rr * 1.5, rr * 0.52, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, s) {
  for (const pt of s.particles) {
    ctx.globalAlpha = clamp(pt.life, 0, 1) * 0.75;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The aeroplane herself, seen from behind and slightly above: ember wings,
// cream fuselage, teal tail, blinking nav lights, gear down for landing.
function drawAeroplane(ctx, s) {
  const p = s.plane;
  const cx = W / 2;
  const cy = 478 - p.pitch * 1.6 + Math.sin(s.time * 2.2) * 2.2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.bank * Math.PI / 180 * 0.88);

  // Soft shadow of the wings on the dusk air.
  ctx.fillStyle = 'rgba(30,10,40,.28)';
  ctx.beginPath(); ctx.ellipse(0, 44, 215, 26, 0, 0, Math.PI * 2); ctx.fill();

  // Main wing, ember gradient with cream tips.
  const wing = ctx.createLinearGradient(-235, 0, 235, 0);
  wing.addColorStop(0, '#f2d492');
  wing.addColorStop(0.16, '#e86a3a');
  wing.addColorStop(0.5, '#c94a34');
  wing.addColorStop(0.84, '#e86a3a');
  wing.addColorStop(1, '#f2d492');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-238, 6); ctx.lineTo(-70, -16); ctx.lineTo(70, -16); ctx.lineTo(238, 6);
  ctx.lineTo(226, 26); ctx.lineTo(64, 16); ctx.lineTo(-64, 16); ctx.lineTo(-226, 26);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,30,30,.55)'; ctx.lineWidth = 2; ctx.stroke();
  // Rib stitching on the fabric wing.
  ctx.strokeStyle = 'rgba(255,220,170,.35)'; ctx.lineWidth = 1.4;
  for (let x = -210; x <= 210; x += 30) {
    if (Math.abs(x) < 55) continue;
    ctx.beginPath(); ctx.moveTo(x, -8 + Math.abs(x) * 0.05); ctx.lineTo(x * 0.96, 20); ctx.stroke();
  }
  // Ailerons lift against the bank.
  ctx.fillStyle = '#a83e2e';
  const ail = clamp(p.bank, -40, 40) * 0.22;
  ctx.fillRect(-232, 14 + ail, 74, 9);
  ctx.fillRect(158, 14 - ail, 74, 9);

  // Tailplane and fin.
  ctx.fillStyle = '#2e7d7a';
  ctx.beginPath();
  ctx.moveTo(-88, 66); ctx.lineTo(88, 66); ctx.lineTo(76, 82); ctx.lineTo(-76, 82);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#35938c';
  ctx.beginPath();
  ctx.moveTo(-7, 82); ctx.lineTo(-4, 18); ctx.lineTo(10, 6); ctx.lineTo(16, 82);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2d492';
  ctx.beginPath(); ctx.arc(5, 40, 7, 0, Math.PI * 2); ctx.fill();

  // Fuselage tapering to the tail, cream with an ember cheatline.
  const body = ctx.createLinearGradient(0, -70, 0, 86);
  body.addColorStop(0, '#f7ead0');
  body.addColorStop(0.55, '#ecd3a4');
  body.addColorStop(1, '#c9a06a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-30, -64);
  ctx.bezierCurveTo(-38, -10, -26, 46, -9, 84);
  ctx.lineTo(13, 84);
  ctx.bezierCurveTo(30, 44, 38, -12, 30, -64);
  ctx.bezierCurveTo(14, -76, -14, -76, -30, -64);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c94a34';
  ctx.fillRect(-33, -2, 66, 9);

  // Canopy glass catching the sunset, pilot silhouette inside.
  const glass = ctx.createLinearGradient(0, -66, 0, -18);
  glass.addColorStop(0, '#ffd9a0');
  glass.addColorStop(0.45, '#7a4a7e');
  glass.addColorStop(1, '#2e2a55');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-21, -20);
  ctx.bezierCurveTo(-23, -52, -10, -66, 0, -66);
  ctx.bezierCurveTo(12, -66, 23, -50, 21, -20);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(30,18,40,.85)';
  ctx.beginPath(); ctx.arc(0, -40, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-11, -33, 22, 13);
  ctx.strokeStyle = 'rgba(255,240,210,.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-14, -58); ctx.quadraticCurveTo(-4, -64, 6, -60); ctx.stroke();

  // Propeller blur ahead of the cowling.
  if (p.throttle > 0.03 || p.speed > 4) {
    ctx.save();
    ctx.globalAlpha = 0.16 + p.throttle * 0.14;
    ctx.fillStyle = '#ffe6c0';
    ctx.beginPath(); ctx.ellipse(0, -72, 86, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Fixed gear with spats.
  ctx.strokeStyle = '#4a3548'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-34, 22); ctx.lineTo(-52, 58); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(34, 22); ctx.lineTo(52, 58); ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#2e7d7a';
    ctx.beginPath(); ctx.ellipse(side * 54, 64, 13, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241c2e';
    ctx.beginPath(); ctx.ellipse(side * 54, 74, 10, 11, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Nav lights: port red, starboard green, tail white strobe.
  const blink = (s.time % 1.4) < 0.12;
  ctx.fillStyle = '#ff4a4a';
  ctx.shadowColor = '#ff4a4a'; ctx.shadowBlur = blink ? 22 : 8;
  ctx.beginPath(); ctx.arc(-236, 12, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4aff8a'; ctx.shadowColor = '#4aff8a';
  ctx.beginPath(); ctx.arc(236, 12, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6dd'; ctx.shadowColor = '#fff6dd'; ctx.shadowBlur = blink ? 26 : 4;
  ctx.beginPath(); ctx.arc(2, 86, 4, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawCockpit(ctx, s) {
  const p = s.plane;
  // Nose and spinning prop ahead, canopy frame around the edges.
  ctx.save();
  ctx.translate(W / 2, 560 - p.pitch * 2);
  ctx.rotate(p.bank * Math.PI / 180 * 0.25);
  ctx.fillStyle = '#ecd3a4';
  ctx.beginPath();
  ctx.moveTo(-95, 130); ctx.quadraticCurveTo(-70, -30, 0, -52);
  ctx.quadraticCurveTo(70, -30, 95, 130);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c94a34';
  ctx.fillRect(-88, 62, 176, 16);
  if (p.throttle > 0.03) {
    ctx.globalAlpha = 0.13 + p.throttle * 0.12;
    ctx.fillStyle = '#ffe6c0';
    ctx.beginPath(); ctx.ellipse(0, -58, 250, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#8a4a34';
  ctx.beginPath(); ctx.arc(0, -56, 17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(38,24,44,.92)';
  ctx.lineWidth = 22;
  ctx.beginPath(); ctx.moveTo(-10, H); ctx.quadraticCurveTo(120, 210, 330, -10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W + 10, H); ctx.quadraticCurveTo(W - 120, 210, W - 330, -10); ctx.stroke();
  ctx.lineWidth = 16;
  ctx.beginPath(); ctx.moveTo(W / 2, -8); ctx.lineTo(W / 2, 120); ctx.stroke();
}

// ---- HUD -----------------------------------------------------------------

function drawHud(ctx, s) {
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1;
  const p = s.plane;
  const knots = p.speed * KNOTS;
  const feet = Math.max(0, p.y) * 3.281;

  // Compass tape across the top.
  ctx.save();
  ctx.fillStyle = 'rgba(24,14,36,.62)';
  roundRect(ctx, W / 2 - 250, 14, 500, 40, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,.5)'; ctx.stroke();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const heading = ((Math.round(p.heading / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (d - (p.heading % 5)) * 4.1;
    const major = heading % 30 === 0;
    ctx.strokeStyle = 'rgba(255,232,190,.85)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, 46); ctx.lineTo(x, major ? 34 : 40); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading] ?? String(heading / 10).padStart(2, '0');
      ctx.fillStyle = heading === 0 ? '#ffcf6e' : '#f4e3c2';
      ctx.font = '600 15px Georgia, serif';
      ctx.fillText(label, x, 31);
    }
  }
  ctx.fillStyle = '#ffcf6e';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 7, 14); ctx.lineTo(W / 2 + 7, 14); ctx.lineTo(W / 2, 25);
  ctx.closePath(); ctx.fill();
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText(`${String(Math.round(p.heading)).padStart(3, '0')}°`, W / 2, 72);
  ctx.restore();

  // Speed tape left, altitude tape right.
  tape(ctx, 26, 150, knots, 10, 'KT', '#8ae8c8');
  tape(ctx, W - 96, 150, feet, 200, 'FT', '#ffcf6e');

  // Objective card.
  ctx.save();
  ctx.fillStyle = 'rgba(24,14,36,.62)';
  roundRect(ctx, 22, 66, 300, 66, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,.45)'; ctx.stroke();
  ctx.fillStyle = '#ffcf6e';
  ctx.font = '700 15px Georgia, serif';
  ctx.textAlign = 'left';
  const target = s.ringIndex < RINGS.length ? RINGS[s.ringIndex] : null;
  ctx.fillText(target ? `RING ${s.ringIndex + 1} / ${RINGS.length} — ${target.name}` : 'FINAL — LAND ON THE STRIP', 38, 92);
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '15px Georgia, serif';
  const dist = target
    ? Math.hypot(target.x - p.x, target.z - p.z)
    : Math.hypot(p.x, p.z);
  ctx.fillText(`${(dist / 1000).toFixed(2)} km · wind ${s.windLabel}`, 38, 116);
  // Ring pips.
  RINGS.forEach((_, i) => {
    ctx.fillStyle = i < s.ringIndex ? '#8ae8c8' : i === s.ringIndex ? '#ffcf6e' : 'rgba(244,227,194,.3)';
    ctx.beginPath(); ctx.arc(232 + i * 10, 112, 3.4, 0, Math.PI * 2); ctx.fill();
  });
  ctx.restore();

  // Score and daylight clock.
  ctx.save();
  ctx.fillStyle = 'rgba(24,14,36,.62)';
  roundRect(ctx, W - 252, 66, 230, 66, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,.45)'; ctx.stroke();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffcf6e';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText(`${s.score}`, W - 42, 94);
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '14px Georgia, serif';
  const mins = Math.floor(s.elapsed / 60), secs = Math.floor(s.elapsed % 60);
  ctx.fillText(`score · ${mins}:${String(secs).padStart(2, '0')} · best ${s.best}`, W - 42, 118);
  ctx.restore();

  // Pointer to the next ring when it is off-screen or behind.
  if (target && s.mode === 'playing') {
    const turn = shortestTurn(p.heading, (Math.atan2(target.x - p.x, target.z - p.z) * 180 / Math.PI + 360) % 360);
    const climb = target.y - p.y;
    if (Math.abs(turn) > 26 || Math.abs(climb) > 240) {
      const ax = W / 2 + clamp(turn, -70, 70) * 5.2;
      const ay = 150 - clamp(climb / 14, -46, 46);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(clamp(turn, -80, 80) * Math.PI / 180);
      ctx.fillStyle = '#ffcf6e';
      ctx.shadowColor = 'rgba(255,190,80,.9)'; ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(0, -17); ctx.lineTo(11, 9); ctx.lineTo(0, 3); ctx.lineTo(-11, 9);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // Centre message, stall warning, controls hint.
  ctx.textAlign = 'center';
  if (s.message && s.time < s.messageUntil) {
    ctx.fillStyle = 'rgba(255,240,205,.97)';
    ctx.font = '700 30px Georgia, serif';
    ctx.shadowColor = 'rgba(60,20,60,.8)'; ctx.shadowBlur = 12;
    ctx.fillText(s.message, W / 2, 128);
    ctx.shadowBlur = 0;
  }
  if (p.stalled) {
    ctx.fillStyle = (s.time % 0.6) < 0.36 ? '#ff5a4a' : '#ffd0c8';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText('STALL — NOSE DOWN, POWER ON', W / 2, 172);
  }
  ctx.fillStyle = 'rgba(244,227,194,.72)';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('mouse / ←→↑↓ steer · W/S throttle · space brake · C view · P pause · R restart', W / 2, H - 132);
}

function tape(ctx, x, y, value, step, unit, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(24,14,36,.58)';
  roundRect(ctx, x, y, 70, 300, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,130,.4)'; ctx.stroke();
  ctx.beginPath(); roundRect(ctx, x, y, 70, 300, 10); ctx.clip();
  ctx.textAlign = 'center';
  const base = Math.round(value / step) * step;
  for (let d = -6; d <= 6; d++) {
    const v = base + d * step;
    if (v < 0) continue;
    const ty = y + 150 - (v - value) / step * 42;
    ctx.strokeStyle = 'rgba(244,227,194,.7)';
    ctx.beginPath(); ctx.moveTo(x + 8, ty); ctx.lineTo(x + 24, ty); ctx.stroke();
    ctx.fillStyle = '#f4e3c2';
    ctx.font = '13px Georgia, serif';
    ctx.fillText(String(Math.round(v)), x + 46, ty + 4);
  }
  ctx.restore();
  ctx.save();
  ctx.fillStyle = '#241436';
  roundRect(ctx, x - 4, y + 132, 78, 36, 8); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = '700 19px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(value)}`, x + 35, y + 151);
  ctx.font = '10px Georgia, serif';
  ctx.fillText(unit, x + 35, y + 163);
  ctx.restore();
}

// ---- Instrument panel ----------------------------------------------------

function drawPanel(ctx, s) {
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1;
  const p = s.plane;
  const top = H - 118;
  const g = ctx.createLinearGradient(0, top, 0, H);
  g.addColorStop(0, '#3a2748');
  g.addColorStop(0.12, '#2c1c3a');
  g.addColorStop(1, '#1c1228');
  ctx.fillStyle = g;
  ctx.fillRect(0, top, W, 118);
  ctx.fillStyle = '#c98a4a';
  ctx.fillRect(0, top, W, 3);
  // Panel screws.
  ctx.fillStyle = '#8a6a8e';
  for (const x of [26, 330, 950, W - 26]) {
    ctx.beginPath(); ctx.arc(x, top + 18, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, H - 16, 4, 0, Math.PI * 2); ctx.fill();
  }

  const knots = p.speed * KNOTS;
  const feet = Math.max(0, p.y) * 3.281;
  gauge(ctx, 448, top + 52, 43, 'AIRSPEED', (c, r) => {
    dialFace(c, r, 0, 160, 20, v => String(v));
    needle(c, r, -225 + clamp(knots, 0, 160) / 160 * 270, '#ffcf6e');
    c.fillStyle = '#f4e3c2'; c.font = '700 15px Georgia, serif'; c.textAlign = 'center';
    c.fillText(`${Math.round(knots)} kt`, 0, 30);
  });
  gauge(ctx, 566, top + 52, 43, 'HORIZON', (c, r) => {
    c.save();
    c.beginPath(); c.arc(0, 0, r - 5, 0, Math.PI * 2); c.clip();
    c.rotate(-p.bank * Math.PI / 180);
    const pitchPx = clamp(p.pitch, -20, 20) * 1.7;
    c.fillStyle = '#7a9ec9'; c.fillRect(-r, -r + pitchPx, r * 2, r);
    c.fillStyle = '#8a5a3b'; c.fillRect(-r, pitchPx, r * 2, r);
    c.strokeStyle = '#fff3d8'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-r, pitchPx); c.lineTo(r, pitchPx); c.stroke();
    c.restore();
    c.strokeStyle = '#ffcf6e'; c.lineWidth = 3.4;
    c.beginPath(); c.moveTo(-26, 0); c.lineTo(-8, 0); c.lineTo(0, 6); c.lineTo(8, 0); c.lineTo(26, 0); c.stroke();
  });
  gauge(ctx, 684, top + 52, 43, 'ALTITUDE', (c, r) => {
    roundDial(c, r, 10, v => String(v));
    needle(c, r, -90 + (feet % 1000) / 1000 * 360, '#f4e3c2');
    needle(c, r * 0.62, -90 + (feet % 10000) / 10000 * 360, '#ffcf6e');
    c.fillStyle = '#f4e3c2'; c.font = '700 14px Georgia, serif'; c.textAlign = 'center';
    c.fillText(`${Math.round(feet)} ft`, 0, 30);
  });
  gauge(ctx, 802, top + 52, 43, 'HEADING', (c, r) => {
    c.save();
    c.rotate(-p.heading * Math.PI / 180);
    roundDial(c, r, 12, v => ({ 0: 'N', 3: 'E', 6: 'S', 9: 'W' }[v] ?? String(v * 3).padStart(2, '0')));
    c.restore();
    c.fillStyle = '#ffcf6e';
    c.beginPath(); c.moveTo(-6, -r + 2); c.lineTo(6, -r + 2); c.lineTo(0, -r + 13); c.closePath(); c.fill();
    c.fillStyle = '#f4e3c2'; c.font = '700 14px Georgia, serif'; c.textAlign = 'center';
    c.fillText(`${String(Math.round(p.heading)).padStart(3, '0')}°`, 0, 30);
  });

  // Throttle quadrant and vertical-speed readout on the panel wings.
  ctx.save();
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '700 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('THROTTLE', 120, top + 34);
  ctx.fillStyle = 'rgba(244,227,194,.18)';
  roundRect(ctx, 120, top + 46, 240, 20, 9); ctx.fill();
  const tg = ctx.createLinearGradient(120, 0, 360, 0);
  tg.addColorStop(0, '#8ae8c8'); tg.addColorStop(0.7, '#ffcf6e'); tg.addColorStop(1, '#ff7a4a');
  ctx.fillStyle = tg;
  if (p.throttle > 0.01) { roundRect(ctx, 120, top + 46, 240 * p.throttle, 20, 9); ctx.fill(); }
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(`${Math.round(p.throttle * 100)}%  ·  ${p.airborne ? 'airborne' : 'on the strip'}${p.stalled ? '  ·  STALL' : ''}`, 120, top + 92);

  const fpm = Math.round(p.vspeed * 196.85);
  ctx.textAlign = 'right';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('VERTICAL SPEED', W - 120, top + 34);
  ctx.font = '700 24px Georgia, serif';
  ctx.fillStyle = fpm >= 0 ? '#8ae8c8' : '#ff9a7a';
  ctx.fillText(`${fpm > 0 ? '+' : ''}${fpm} ft/min`, W - 120, top + 68);
  ctx.fillStyle = '#f4e3c2';
  ctx.font = '15px Georgia, serif';
  ctx.fillText(s.view === 'cockpit' ? 'cockpit view · C for chase' : 'chase view · C for cockpit', W - 120, top + 92);
  ctx.restore();
}

function gauge(ctx, x, y, r, label, drawFace) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(255,190,100,.35)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#17102a';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#c98a4a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  drawFace(ctx, r);
  ctx.fillStyle = '#ffcf6e';
  ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(244,227,194,.85)';
  ctx.font = '700 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, r + 15);
  ctx.restore();
}

function dialFace(ctx, r, min, max, step, labelFn) {
  ctx.textAlign = 'center';
  for (let v = min; v <= max; v += step) {
    const a = (-225 + (v - min) / (max - min) * 270) * Math.PI / 180;
    const x1 = Math.cos(a) * (r - 9), y1 = Math.sin(a) * (r - 9);
    const x2 = Math.cos(a) * (r - 15), y2 = Math.sin(a) * (r - 15);
    ctx.strokeStyle = 'rgba(244,227,194,.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.fillStyle = '#f4e3c2';
    ctx.font = '600 11px Georgia, serif';
    ctx.fillText(labelFn(v), Math.cos(a) * (r - 25), Math.sin(a) * (r - 25) + 4);
  }
}

// A full-circle dial: `steps` labelled positions, first at the top.
function roundDial(ctx, r, steps, labelFn) {
  ctx.textAlign = 'center';
  for (let v = 0; v < steps; v++) {
    const a = (-90 + v / steps * 360) * Math.PI / 180;
    ctx.strokeStyle = 'rgba(244,227,194,.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
    ctx.lineTo(Math.cos(a) * (r - 14), Math.sin(a) * (r - 14));
    ctx.stroke();
    ctx.fillStyle = v === 0 ? '#ffcf6e' : '#f4e3c2';
    ctx.font = '600 10.5px Georgia, serif';
    ctx.fillText(labelFn(v), Math.cos(a) * (r - 23), Math.sin(a) * (r - 23) + 3.5);
  }
}

function needle(ctx, r, degrees, color) {
  const a = degrees * Math.PI / 180;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-Math.cos(a) * 8, -Math.sin(a) * 8);
  ctx.lineTo(Math.cos(a) * (r - 13), Math.sin(a) * (r - 13));
  ctx.stroke();
  ctx.lineCap = 'butt';
}

// ---- Screens -------------------------------------------------------------

function drawTitle(ctx, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(22,10,34,.42)';
  ctx.fillRect(0, 0, W, H - 118);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255,150,70,.75)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '700 84px Georgia, serif';
  ctx.fillText('EMBERWING', W / 2, 205);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffcf6e';
  ctx.font = 'italic 600 30px Georgia, serif';
  ctx.fillText('— Dusk Courier —', W / 2, 250);
  ctx.fillStyle = '#f7ecd0';
  ctx.font = '20px Georgia, serif';
  ctx.fillText('Thread eight courier rings over Ember Valley, then land her home before dark.', W / 2, 302);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = 'rgba(247,236,208,.88)';
  ctx.fillText('Mouse or arrow keys steer · W / S throttle · Space air brake · C cockpit view', W / 2, 338);
  const pulse = 0.72 + Math.sin(s.time * 2.6) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#8ae8c8';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText('Press ENTER or click to fly', W / 2, 402);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawDone(ctx, s) {
  ctx.save();
  ctx.fillStyle = 'rgba(22,10,34,.55)';
  ctx.fillRect(0, 0, W, H - 118);
  ctx.textAlign = 'center';
  const p = s.plane;
  ctx.fillStyle = p.crashed ? '#ff9a7a' : '#ffe9b8';
  ctx.font = '700 58px Georgia, serif';
  ctx.shadowColor = 'rgba(255,150,70,.6)'; ctx.shadowBlur = 22;
  ctx.fillText(p.crashed ? 'A ROUGH ARRIVAL' : p.offField ? 'DOWN IN THE MEADOW' : 'HOME BEFORE DARK', W / 2, 215);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f7ecd0';
  ctx.font = '21px Georgia, serif';
  const lines = s.resultLines ?? [];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 272 + i * 32));
  ctx.fillStyle = '#8ae8c8';
  ctx.font = '700 24px Georgia, serif';
  ctx.fillText('Press R to fly again', W / 2, 272 + lines.length * 32 + 34);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(22,10,34,.5)';
  ctx.fillRect(0, 0, W, H - 118);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '700 52px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, 300);
  ctx.font = '19px Georgia, serif';
  ctx.fillStyle = '#f7ecd0';
  ctx.fillText('P to resume · R to restart', W / 2, 342);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

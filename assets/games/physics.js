export const W = 304, H = 168;

const camY = -0.96;
const camZ = 0.88;
const focal = 180;
const horizonY = 24;

export function project(x, y, z) {
  const dy = Math.max(0.16, y - camY);
  const s = focal / dy;
  return { x: W / 2 + x * 0.44 * s, y: horizonY + (camZ - z) * 0.50 * s, s };
}

export function pointerTarget(mx, my) {
  const depth = camY + (camZ - 0.16) * 0.5 * focal / Math.max(24, my - horizonY);
  const y = Math.max(-0.10, Math.min(0.24, depth));
  const x = (mx - W / 2) * (y - camY) / (0.44 * focal);
  return { x: Math.max(-1.46, Math.min(1.46, x)), y };
}

export function ballRadius(scale) {
  return Math.max(1, Math.round(3.1 * scale / 215));
}

export const FIXED_DT = 1 / 60;
export const G = 2.50;
export const netH = 0.095;
export const WIN_SCORE = 5;
export const SIDE_KICK = 0.34, SIDE_RETAIN = 0.68;
export const TOP_KICK = 0.16, TOP_RETAIN = 0.74;

export function solveSafeVerticalArc(y0, z0, targetY, tFlight, gShot, minNetClearance = 0.048) {
  let t = tFlight;
  for (let i = 0; i < 6; i++) {
    const vz = (0 - z0 + 0.5 * gShot * t * t) / t;
    const vy = (targetY - y0) / t;
    const tNet = (0.5 - y0) / vy;
    const zNet = z0 + vz * tNet - 0.5 * gShot * tNet * tNet;
    if (zNet >= netH + minNetClearance) {
      return { vy, vz, t };
    }
    // Slightly lengthen flight arc so it clears the white net tape cleanly!
    t += 0.045;
  }
  const vz = (0 - z0 + 0.5 * gShot * t * t) / t;
  return { vy: (targetY - y0) / t, vz, t };
}

export function isPunch(type) {
  return type === 'line' || type === 'cross';
}

// Use the same spin response for the opponent's prediction and the bounce.
export function bounceSpeed(vy, topspin, type) {
  if (type === 'drop') return vy * 0.42;
  if (topspin >= 0) return vy + Math.sign(vy) * topspin * TOP_KICK;
  return vy * Math.max(0.58, 1 + topspin * 0.52);
}

// Solve the lateral path through the bounce and the player's contact zone.
export function solveCaptainTrajectory(x0, y0, z0, bounceY, tBounce, arriveX, spinX, topspin, type) {
  const isDrop = type === 'drop';
  const gShot = Math.max(1.45, G + topspin * 0.55);
  const clearance = isPunch(type) ? 0.035 : 0.055;
  const vert = solveSafeVerticalArc(y0, z0, bounceY, tBounce, gShot, clearance);
  const vy = vert.vy;
  const vz = vert.vz;
  const tB = vert.t;

  const vyAfter = bounceSpeed(vy, topspin, type);
  const timeToBaseline = bounceY / Math.max(0.35, Math.abs(vyAfter));
  const tPost = isDrop ? Math.min(0.48, timeToBaseline) : timeToBaseline;

  let sx = spinX;
  let targetArrive = arriveX;
  let vx = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    const spinShiftBefore = 0.5 * sx * tB * tB;
    const spinKick = sx * tB + sx * SIDE_KICK;
    const spinAfter = sx * SIDE_RETAIN;
    const totalSpinOffset = spinShiftBefore + spinKick * tPost + 0.5 * spinAfter * tPost * tPost;
    vx = (targetArrive - x0 - totalSpinOffset) / (tB + tPost);
    const xBounce = x0 + vx * tB + spinShiftBefore;
    if (Math.abs(xBounce) <= 0.92 || attempt === 5) break;
    sx *= 0.45;
    if (attempt >= 2) targetArrive *= 0.84; // guarantee legal in-table bounce even when stretched wide!
  }
  return { vx, vy, vz, spinX: sx };
}

export function predictBounce(ball) {
  const gEff = Math.max(1.45, G + ball.spinY * 0.55);
  const disc = ball.vz * ball.vz + 2 * gEff * Math.max(0, ball.z);
  const tHit = (ball.vz + Math.sqrt(disc)) / gEff;
  const ly = ball.y + ball.vy * tHit;
  const lx = ball.x + ball.vx * tHit + 0.5 * ball.spinX * tHit * tHit;
  return { x: lx, y: ly, time: tHit };
}

export function predictNearBounce({ state, ball }) {
  if (state !== 'play' || ball.vy >= 0 || ball.bouncesNear > 0) return null;
  if (ball.isServe && ball.bouncesFar === 0) return null;
  const land = predictBounce(ball);
  if (land.y < 0.01 || land.y > 0.49 || Math.abs(land.x) > 1) return null;
  return land;
}

export function playerBlade(pad) {
  const p = project(pad.x, pad.y, pad.z);
  const baseRx = Math.round(11 * (p.s / 215));
  const baseRy = Math.round(12 * (p.s / 215));
  const tilt = pad.x < -0.10 ? -1 : 1;
  const swingFrac = pad.swingVisual / 0.16;

  // Expressive blade pitch & follow-through depending on stroke & live mouse motion!
  let pitchY = Math.max(-2, Math.min(2, Math.round(pad.vy * 1.4)));
  let sweepX = Math.max(-2, Math.min(2, Math.round(pad.vx * 0.7)));
  let lift = Math.round(swingFrac * 4);
  if (swingFrac > 0) {
    if (['smash', 'loop', 'counter', 'flick'].includes(pad.lastStroke)) {
      pitchY = 2;
      lift = Math.round(swingFrac * 6);
    } else if (pad.lastStroke === 'chop' || pad.lastStroke === 'drop') {
      pitchY = -2;
      lift = -Math.round(swingFrac * 2);
    } else if (pad.lastStroke === 'curve') {
      sweepX += Math.round(Math.sign(pad.vx || tilt) * swingFrac * 3);
    }
  }

  const rx = Math.max(7, baseRx + (pitchY > 0 ? 1 : 0));
  const ry = Math.max(7, baseRy - Math.abs(pitchY));
  const cx = Math.round(p.x + sweepX);
  const cy = Math.round(p.y - lift);
  return { cx, cy, rx, ry, tilt, pitchY };
}

// Test the visible rubber, not the handle or shadow. Depth prevents false
// hits when perspective puts a distant ball on top of the blade.
function overlaps(ball, pad) {
  if (ball.z <= 0 || Math.abs(ball.y - pad.y) > 0.085 || Math.abs(ball.x - pad.x) > 0.165) return false;
  const blade = playerBlade(pad);
  const center = project(ball.x, ball.y, ball.z);
  const radius = ballRadius(center.s);
  const dx = (Math.round(center.x) - blade.cx) / (blade.rx + radius);
  const dy = (Math.round(center.y) - blade.cy) / (blade.ry + radius);
  return dx * dx + dy * dy <= 1;
}

// A fast swipe can cross the entire ball between simulation ticks. Test the
// relative motion in small steps and stop both objects at the point of impact.
export function playerContact(ball, pad, previousPad) {
  if (ball.vy >= 0 || ball.bouncesNear !== 1 || ball.timeSinceNearBounce <= 0) return false;
  if (overlaps(ball, pad)) return true;
  const near = ball.prevY - previousPad.y;
  const far = ball.y - pad.y;
  if (Math.min(near, far) > 0.085 || Math.max(near, far) < -0.085) return false;

  const travel = Math.abs(ball.x - ball.prevX - pad.x + previousPad.x)
    + Math.abs(far - near) + Math.abs(ball.z - ball.prevZ - pad.z + previousPad.z);
  const samples = Math.ceil(travel / 0.03);
  const blade = { ...pad };
  const point = {};
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    point.x = ball.prevX + (ball.x - ball.prevX) * t;
    point.y = ball.prevY + (ball.y - ball.prevY) * t;
    point.z = ball.prevZ + (ball.z - ball.prevZ) * t;
    blade.x = previousPad.x + (pad.x - previousPad.x) * t;
    blade.y = previousPad.y + (pad.y - previousPad.y) * t;
    blade.z = previousPad.z + (pad.z - previousPad.z) * t;
    if (overlaps(point, blade)) {
      Object.assign(ball, point);
      Object.assign(pad, blade);
      if (ball.trail.length) ball.trail[ball.trail.length - 1] = point;
      return true;
    }
  }
  return false;
}

export function advanceBall(ball, dt) {
  // Integrate 3D ball physics
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.prevZ = ball.z;
  if (ball.bouncesNear >= 1) ball.timeSinceNearBounce += dt;
  const gEff = Math.max(1.45, G + ball.spinY * 0.55);
  ball.vx += ball.spinX * dt;
  ball.vz -= gEff * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 10) ball.trail.shift();
}

export function bounceBall(ball) {
  ball.z = 0;
  const isEdge = Math.abs(ball.x) >= 0.94;
  const isOwnServeBounce = ball.isServe && (
    (ball.lastHitter === 'player' && ball.y < 0.5 && ball.bouncesNear === 0) ||
    (ball.lastHitter === 'ai' && ball.y >= 0.5 && ball.bouncesFar === 0)
  );
  const rest = isOwnServeBounce
    ? ball.serveOwnRest
    : (isEdge ? 0.60 : (ball.shotType === 'popup' ? 0.90 : (ball.shotType === 'drop' ? 0.50 : 0.77)));
  ball.vz = -ball.vz * rest;

  if (!isOwnServeBounce) {
    ball.vy = bounceSpeed(ball.vy, ball.spinY, ball.shotType);
    ball.vx += ball.spinX * SIDE_KICK + (isEdge ? Math.sign(ball.x) * 0.14 : 0);
    ball.spinX *= SIDE_RETAIN;
    ball.spinY *= TOP_RETAIN;
  }
  return { isEdge, isOwnServeBounce };
}

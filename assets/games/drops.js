import { pRect, pLine, pEllipse, pEllipseRing } from './pixels.js';
import { sfxIronClank, sfxTennisPok } from './sound.js';

function drawPixelPlate(ctx, x, y, r, color, rim) {
  const cx = Math.round(x), cy = Math.round(y);
  pEllipse(ctx, cx, cy, r, r, rim);
  pEllipse(ctx, cx, cy, r - 1, r - 1, color);
  pEllipse(ctx, cx, cy, Math.max(1, r - 3), Math.max(1, r - 3), rim);
  pRect(ctx, cx - 1, cy - 1, 2, 2, '#f5f7fa');
  pRect(ctx, cx - r + 2, cy - r + 2, 2, 1, 'rgba(255,255,255,0.45)');
}

function drawPixelDumbbell(ctx, x, y, tilt) {
  const cx = Math.round(x), cy = Math.round(y);
  const dy = Math.round(Math.sin(tilt) * 2);
  pLine(ctx, cx - 5, cy - dy, cx + 5, cy + dy, '#9fb0bf', 2);
  pRect(ctx, cx - 8, cy - 3 - dy, 3, 7, '#17212a');
  pRect(ctx, cx - 6, cy - 2 - dy, 1, 5, '#3d5266');
  pRect(ctx, cx + 5, cy - 3 + dy, 3, 7, '#17212a');
  pRect(ctx, cx + 5, cy - 2 + dy, 1, 5, '#3d5266');
}

function drawPixelKettlebell(ctx, x, y, tilt) {
  const cx = Math.round(x), cy = Math.round(y);
  const ox = Math.round(Math.sin(tilt) * 1.5);
  pRect(ctx, cx - 3 + ox, cy - 7, 7, 1, '#26384a');
  pRect(ctx, cx - 3 + ox, cy - 6, 1, 3, '#26384a');
  pRect(ctx, cx + 3 + ox, cy - 6, 1, 3, '#26384a');
  pEllipse(ctx, cx, cy, 5, 4, '#17212a');
  pRect(ctx, cx - 4, cy + 3, 9, 1, '#17212a');
  pRect(ctx, cx - 3, cy - 2, 2, 1, '#596878');
}

function drawPixelShaker(ctx, x, y, tilt) {
  const cx = Math.round(x), cy = Math.round(y);
  const ox = Math.round(Math.sin(tilt) * 1.5);
  pRect(ctx, cx - 3, cy - 4, 6, 8, '#365c80');
  pRect(ctx, cx - 2, cy - 2, 4, 4, '#cfdbe6');
  pRect(ctx, cx - 3 + ox, cy - 6, 6, 2, '#17212a');
  pRect(ctx, cx - 1 + ox, cy - 7, 3, 1, '#596878');
}

function drawPixelTennisBall(ctx, x, y, rot) {
  const bx = Math.round(x), by = Math.round(y);
  pEllipse(ctx, bx, by, 3, 3, '#c8d64a');
  pRect(ctx, bx - 1, by - 2, 2, 1, '#e3ee7c');
  pRect(ctx, bx + 1, by + 2, 1, 1, '#9eac32');
  const seamShift = Math.round(Math.sin(rot));
  pRect(ctx, bx - 2 + seamShift, by, 1, 2, '#f5f8ee');
  pRect(ctx, bx + 1 + seamShift, by - 1, 1, 2, '#f5f8ee');
}

function drawPixelTennisRacket(ctx, x, y, tilt) {
  const cx = Math.round(x), cy = Math.round(y);
  const dy = Math.round(Math.sin(tilt) * 2);
  pLine(ctx, cx - 9, cy + dy, cx - 4, cy + Math.round(dy * 0.4), '#b88b5a', 2);
  pLine(ctx, cx - 4, cy + Math.round(dy * 0.4), cx - 1, cy, '#17212a', 1);
  pEllipseRing(ctx, cx + 4, cy - Math.round(dy * 0.4), 5, 3, '#365c80');
  pRect(ctx, cx + 1, cy - Math.round(dy * 0.4), 7, 1, '#e6ecf1');
  pRect(ctx, cx + 3, cy - 2 - Math.round(dy * 0.4), 1, 5, '#e6ecf1');
  pRect(ctx, cx + 6, cy - 2 - Math.round(dy * 0.4), 1, 5, '#e6ecf1');
}

function drawPixelBallCan(ctx, x, y, tilt) {
  const cx = Math.round(x), cy = Math.round(y);
  const ox = Math.round(Math.sin(tilt) * 1.5);
  pRect(ctx, cx - 3, cy - 6, 6, 11, '#dce4ed');
  pRect(ctx, cx - 3, cy - 6, 1, 11, '#8ea1b5');
  pRect(ctx, cx + 2, cy - 6, 1, 11, '#8ea1b5');
  pRect(ctx, cx - 2, cy - 3, 4, 3, '#c8d64a');
  pRect(ctx, cx - 2, cy + 1, 4, 3, '#c8d64a');
  pRect(ctx, cx - 3 + ox, cy - 7, 6, 2, '#b84a4a');
  pRect(ctx, cx - 3, cy + 4, 6, 1, '#596878');
}

function drawPixelWristband(ctx, x, y) {
  const cx = Math.round(x), cy = Math.round(y);
  pRect(ctx, cx - 4, cy - 2, 8, 5, '#ffffff');
  pRect(ctx, cx - 4, cy - 3, 8, 1, '#cfdbe6');
  pRect(ctx, cx - 4, cy + 3, 8, 1, '#cfdbe6');
  pRect(ctx, cx - 4, cy - 1, 8, 1, '#365c80');
  pRect(ctx, cx - 4, cy + 1, 8, 1, '#b84a4a');
}

function drawPixelVisor(ctx, x, y) {
  const cx = Math.round(x), cy = Math.round(y);
  pRect(ctx, cx - 4, cy - 3, 8, 3, '#ffffff');
  pRect(ctx, cx - 4, cy - 1, 8, 1, '#365c80');
  pRect(ctx, cx - 5, cy, 11, 2, '#e6ecf1');
  pRect(ctx, cx - 5, cy + 1, 11, 1, '#9fb0bf');
}

const gymGear = [
  { kind: 'plate25',    r: 5, rest: 0.28, grav: 560, note: '25 kg plate — don’t drop it!' },
  { kind: 'dumbbell',   r: 4, rest: 0.30, grav: 540, note: 'heavy iron (no GPU required)' },
  { kind: 'plate20',    r: 5, rest: 0.28, grav: 560, note: '20 kg calibrated plate' },
  { kind: 'kettlebell', r: 4, rest: 0.24, grav: 590, note: 'no chalk allowed in the library' },
  { kind: 'plate15',    r: 4, rest: 0.32, grav: 530, note: 'lightweight baby! (15 kg)' },
  { kind: 'shaker',     r: 4, rest: 0.44, grav: 440, note: 'protein shake — rest day? never' },
];

const tennisGear = [
  { kind: 'ball',      r: 3, rest: 0.56, grav: 440, note: 'double fault (still learning)' },
  { kind: 'racket',    r: 4, rest: 0.34, grav: 500, note: 'racket survived — into the net.' },
  { kind: 'can',       r: 5, rest: 0.36, grav: 480, note: 'fresh can — mostly chasing balls for cardio' },
  { kind: 'wristband', r: 3, rest: 0.24, grav: 380, note: 'at least the outfit looks pro' },
  { kind: 'visor',     r: 3, rest: 0.26, grav: 340, note: 'wait — that one landed in!' },
];

const sprites = {
  plate25: (ctx, x, y) => drawPixelPlate(ctx, x, y, 5, '#b84a4a', '#7c2f2f'),
  plate20: (ctx, x, y) => drawPixelPlate(ctx, x, y, 5, '#365c80', '#213a52'),
  plate15: (ctx, x, y) => drawPixelPlate(ctx, x, y, 4, '#c4983d', '#856524'),
  dumbbell: drawPixelDumbbell,
  kettlebell: drawPixelKettlebell,
  shaker: drawPixelShaker,
  ball: drawPixelTennisBall,
  racket: drawPixelTennisRacket,
  can: drawPixelBallCan,
  wristband: drawPixelWristband,
  visor: drawPixelVisor,
};

const settings = {
  workout: {
    gear: gymGear, sound: sfxIronClank, hold: 2500, friction: 0.008, stop: 5,
    bounceSpeed: 36, damping: 0.65, speed: 26, spread: 28, lift: 60,
  },
  tennis: {
    gear: tennisGear, sound: sfxTennisPok, hold: 2600, friction: 0.015, stop: 8,
    bounceSpeed: 30, damping: 0.72, speed: 34, spread: 26, lift: 58,
  },
};

// Both triggers use one landing area and caption, but keep separate gear cycles.
export function createDropEgg(section) {
  const counts = { workout: 0, tennis: 0 };
  const items = [], puffs = [];
  let layer, note, ctx, frame, hideTimer, removeTimer;
  let width, height, floor, lastTime;

  function cancelFade() {
    clearTimeout(hideTimer);
    clearTimeout(removeTimer);
  }

  function clear() {
    cancelFade();
    cancelAnimationFrame(frame);
    layer?.remove();
    layer = note = ctx = frame = null;
    items.length = puffs.length = 0;
  }

  function open() {
    const rect = section.getBoundingClientRect();
    const bottom = section.querySelector('.misc-text').getBoundingClientRect().bottom - rect.top;
    width = Math.max(20, Math.ceil(rect.width / 2));
    height = Math.ceil((bottom + 32) / 2);
    floor = (bottom + 16) / 2;
    layer = document.createElement('div');
    layer.className = 'egg-float-layer';
    layer.style.height = `${height * 2}px`;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    note = document.createElement('span');
    note.className = 'egg-float-note';
    note.hidden = true;
    layer.append(canvas, note);
    section.appendChild(layer);
    ctx = canvas.getContext('2d');
  }

  function impact(item) {
    const { config, name } = item;
    item.vy *= -item.rest;
    item.vx *= config.damping;
    item.turn *= 0.5;
    item.bounces++;
    config.sound(name === 'tennis' ? Math.max(0.25, 1 - item.bounces * 0.24) : Math.min(1, -item.vy / 110));
    for (let i = 0; i < 4; i++) {
      puffs.push({
        x: item.x + Math.random() * 6 - 3, y: floor - 1,
        vx: Math.random() * 30 - 15, vy: -11 - Math.random() * 14, life: 0.28,
      });
    }
  }

  function advance(item, dt) {
    if (item.settled) return;
    const { config } = item;
    item.vy += item.grav * dt;
    item.x += item.vx * dt;
    item.y += item.vy * dt;
    item.angle += item.turn * dt;
    if (item.x < 10 || item.x > width - 10) {
      item.x = Math.max(10, Math.min(width - 10, item.x));
      item.vx *= -0.55;
    }
    if (item.y < floor - item.r) return;
    item.y = floor - item.r;
    if (item.vy > config.bounceSpeed) {
      impact(item);
    } else {
      item.vy = 0;
      item.vx *= Math.pow(config.friction, dt);
      item.angle *= Math.pow(0.04, dt);
      if (Math.abs(item.vx) < config.stop) {
        item.settled = true;
        if (item.kind !== 'ball') item.angle = 0;
      }
    }
  }

  function tick(now) {
    const dt = Math.min(0.035, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    ctx.clearRect(0, 0, width, height);
    for (const item of items) {
      advance(item, dt);
      const radius = item.kind === 'racket' ? 7 : item.r + 1;
      const shadow = Math.max(2, radius - (floor - item.r - item.y) * 0.05);
      pEllipse(ctx, item.x, floor, shadow, 1, 'rgba(23, 33, 42, 0.16)');
      sprites[item.kind](ctx, item.x, item.y, item.angle);
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 65 * dt;
      p.life -= dt;
      if (p.life <= 0) puffs.splice(i, 1);
      else pRect(ctx, p.x, p.y, 1, 1, '#9fb0bf');
    }
    if (puffs.length || items.some(item => !item.settled)) {
      frame = requestAnimationFrame(tick);
      return;
    }

    frame = null;
    const latest = items.at(-1);
    note.textContent = latest.note;
    note.hidden = false;
    const margin = note.offsetWidth / 2 + 4;
    const x = latest.x * 2;
    note.style.left = `${Math.max(margin, Math.min(width * 2 - margin, x))}px`;
    hideTimer = setTimeout(() => {
      layer.style.transition = 'opacity 0.35s ease';
      layer.style.opacity = '0';
      removeTimer = setTimeout(clear, 380);
    }, latest.config.hold);
  }

  function drop(name, button) {
    cancelFade();
    if (!layer) open();
    note.hidden = true;
    layer.style.transition = '';
    layer.style.opacity = '1';
    const rect = section.getBoundingClientRect(), btn = button.getBoundingClientRect();
    const x = (btn.left - rect.left + btn.width / 2) / 2;
    const config = settings[name];
    const spec = config.gear[counts[name]++ % config.gear.length];
    const dir = (counts[name] % 2 || (name === 'tennis' && x > width * 0.55)) ? -1 : 1;
    const ball = spec.kind === 'ball';
    items.push({
      ...spec, name, config, x: Math.max(10, Math.min(width - 10, x)),
      y: (btn.top - rect.top + btn.height * 0.35) / 2,
      vx: dir * (ball ? 68 + Math.random() * 18 : config.speed + Math.random() * config.spread),
      vy: ball ? -76 : -config.lift - Math.random() * 22,
      angle: 0, turn: dir * (ball ? 8 : 5), bounces: 0, settled: false,
    });
    if (items.length > 6) items.shift();
    config.sound(name === 'tennis' ? 0.95 : 0.6);
    if (frame == null) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  return { drop, clear };
}

import { W, H, netH, project, playerBlade, ballRadius, predictNearBounce } from './physics.js';
import { pRect, pLine, pEllipse, pEllipseRing, pQuad, quadRows, pText } from './pixels.js';

export function createEffects() {
  const ripples = [];
  const sparks = [];
  const popups = [];

  function addPopup(text, wx, wy, wz, color = '#17212a') {
    const p = project(wx, wy, wz);
    const half = text.length * 2;
    const besideCaptain = wy > 0.60;
    const x = besideCaptain ? p.x + (p.x < W / 2 ? 1 : -1) * (half + 20) : p.x;
    popups.push({
      text, x: Math.max(half + 2, Math.min(W - half - 2, x)),
      y: p.y - 13, vy: -15, life: 0.78, maxLife: 0.78, color,
    });
  }

  function addSparks(wx, wy, wz, count, color) {
    const p = project(wx, wy, wz);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 22 + Math.random() * 34;
      sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 10, life: 0.34 + Math.random() * 0.16, color });
    }
  }

  function step(dt) {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += dt * 0.48; rp.life -= dt;
      if (rp.life <= 0) ripples.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 85 * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.y += p.vy * dt; p.vy *= 0.94; p.life -= dt;
      if (p.life <= 0) popups.splice(i, 1);
    }
  }

  return {
    ripples, sparks, popups, addPopup, addSparks, step,
    addRipple(ripple) { ripples.push(ripple); },
    clear() { ripples.length = sparks.length = popups.length = 0; },
  };
}

export function createRenderer(ctx, game, effects, touch) {
  const { pad, ball, ai } = game;
  const { ripples, sparks, popups } = effects;
  const servePrompt = touch ? 'TAP TO SERVE' : 'CLICK TO SERVE';
  ctx.imageSmoothingEnabled = false;

  function captainPose(now) {
    // Anchor the entire sprite to the paddle. The two passes only control
    // which parts are occluded by the far edge of the table.
    const base = project(ai.x, ai.y + 0.04, 0);
    const win = ai.emote === 'win', lose = ai.emote === 'lose';
    return {
      x: Math.round(base.x) - 2, y: Math.round(base.y),
      win, lose, blink: now % 3600 < 95,
    };
  }

  function drawCaptainBody({ x, y, win, lose, blink }) {
    const ink = '#17212a', skin = '#edc2a1', blue = '#365c80';
    pRect(ctx, x - 6, y - 6, 12, 4, ink);
    pRect(ctx, x - 7, y - 3, 6, 6, ink);
    pRect(ctx, x + 1, y - 3, 6, 6, ink);

    pRect(ctx, x - 9, y - 14, 2, 5, skin);
    pRect(ctx, x - 8, y - 10, 3, 2, skin);
    pRect(ctx, x + 6, y - 14, 2, 9, skin);
    pRect(ctx, x + 4, y - 6, 3, 2, skin);
    pRect(ctx, x - 8, y - 18, 16, 5, blue);
    pRect(ctx, x - 6, y - 19, 12, 14, blue);
    pRect(ctx, x - 6, y - 13, 2, 8, '#2a4866');
    pRect(ctx, x + 3, y - 18, 4, 1, '#557a9a');
    pRect(ctx, x - 3, y - 19, 6, 1, '#f9fbfd');
    pRect(ctx, x - 2, y - 18, 4, 1, '#f9fbfd');
    pRect(ctx, x - 2, y - 21, 4, 2, '#d6a17f');

    const top = y - 32 + (lose ? 1 : 0);
    pRect(ctx, x - 4, top + 3, 8, 7, skin);
    pRect(ctx, x - 3, top + 10, 6, 1, skin);
    pRect(ctx, x - 3, top, 6, 1, ink);
    pRect(ctx, x - 4, top + 1, 8, 3, ink);
    pRect(ctx, x - 5, top + 3, 2, 3, ink);
    pRect(ctx, x + 3, top + 3, 2, 3, ink);
    pRect(ctx, x - 3, top + 4, 2, 1, ink);
    pRect(ctx, x - 2, top + 1, 3, 1, '#364656');
    const gaze = Math.sign(Math.round((ball.x - ai.x) * 1.5));
    const eyeH = blink || win ? 1 : 2;
    pRect(ctx, x - 2 + gaze, top + 6, 1, eyeH, ink);
    pRect(ctx, x + 1 + gaze, top + 6, 1, eyeH, ink);
    if (win) pRect(ctx, x - 1, top + 9, 2, 1, '#fff');
  }

  function drawCaptainPaddle({ x, y }) {
    const cx = x + 2, cy = y - 9;
    pLine(ctx, cx, cy, cx + 2, cy + 7, '#b88b5a', 2);
    pEllipse(ctx, cx, cy + 1, 5, 5, '#d7b086');
    pEllipse(ctx, cx, cy, 4, 5, '#17212a');
    pRect(ctx, cx - 2, cy - 2, 2, 1, ai.contactGlint > 0 ? '#fff' : '#596878');
  }

  function drawPlayerPaddle({ cx, cy, rx, ry, tilt, pitchY }) {
    const { contactGlint: glint, attackFlash: flash } = pad;
    const hx0 = cx + tilt * 2;
    const hy0 = cy + ry - 2;
    pLine(ctx, hx0, hy0, hx0 + tilt * 4, hy0 + 9, '#b88b5a', 4);
    pLine(ctx, hx0 + 1, hy0, hx0 + tilt * 4 + 1, hy0 + 9, '#8c643b', 1);

    if (flash > 0) pEllipseRing(ctx, cx, cy, rx + 3, ry + 3, '#c4983d');

    pEllipse(ctx, cx + tilt, cy + (pitchY < 0 ? -1 : 1), rx + 1, ry + 1, '#d7b086');
    pEllipse(ctx, cx, cy, rx, ry, '#b84a4a');
    pRect(ctx, cx - Math.floor(rx * 0.45), cy - Math.floor(ry * 0.45), 3, 2, glint > 0 ? '#ffffff' : '#d87272');
    if (glint > 0) pEllipseRing(ctx, cx, cy, rx, ry, '#f5f7fa');
  }

  const fl = project(-1, 1, 0), fr = project(1, 1, 0);
  const nl = project(-1, 0, 0), nr = project(1, 0, 0);
  const ml = project(-1, 0.5, 0), mr = project(1, 0.5, 0);
  const fmid = project(0, 1, 0), nmid = project(0, 0, 0);
  const tableRows = quadRows(fl, fr, nr, nl);
  const farRows = quadRows(fl, fr, mr, ml);

  function drawTableShadows(blade, holding) {
    const padShadow = project(pad.x, pad.y, 0);
    pEllipse(ctx, blade.cx, padShadow.y, blade.rx * 0.7, blade.rx * 0.3,
      'rgba(20, 40, 64, 0.35)', tableRows);
    if (holding || ball.y >= 0) {
      const sh = project(ball.x, holding ? Math.max(0.01, ball.y) : ball.y, 0);
      const sr = Math.max(1, Math.round((3.4 - ball.z * 3.2) * (sh.s / 215)));
      pEllipse(ctx, sh.x, sh.y, sr + 1, sr * 0.45, '#12263c', tableRows);
    }
  }

  function drawPixelBall() {
    // Spin-coded pixel trail dots
    const spinColor = (ball.shotType === 'smash' || ball.shotType === 'loop' || ball.shotType === 'counter')
      ? '#e5bf73'
      : (ball.shotType === 'curve' ? '#8ec3f0' : ((ball.shotType === 'chop' || ball.shotType === 'drop' || ball.shotType === 'serve_short') ? '#a6c9b8' : '#8fb4d8'));
    for (let i = 0; i < ball.trail.length - 1; i += 2) {
      const t = ball.trail[i];
      const tp = project(t.x, t.y, t.z);
      pRect(ctx, tp.x, tp.y, (ball.shotType === 'smash' || ball.shotType === 'counter') ? 2 : 1, 1, spinColor);
    }

    const bp = project(ball.x, ball.y, ball.z);
    const br = ballRadius(bp.s);
    if (ball.shotType === 'popup' && ball.vy < 0 && game.state === 'play') {
      pEllipseRing(ctx, bp.x, bp.y, br + 2, br + 2, '#e5bf73');
    }
    // A quiet outline only when the white ball would blend into the wall or tape.
    if (bp.y <= fl.y + br || Math.abs(bp.y - netTop.y) <= br + 2) {
      pEllipse(ctx, bp.x, bp.y, br + 1, br + 1, '#8ba1b6');
    }
    pEllipse(ctx, bp.x, bp.y, br, br, '#ffffff');
    if (br >= 2) pRect(ctx, bp.x + br - 1, bp.y + br - 1, 1, 1, '#cfdbe6');
  }

  function drawScoreboard() {
    const sx = W - 40, sy = 76;
    pRect(ctx, sx, sy, 34, 17, '#17212a');
    pRect(ctx, sx + 1, sy + 1, 32, 15, '#243342');
    pRect(ctx, sx + 3, sy + 17, 2, 5, '#17212a');
    pRect(ctx, sx + 29, sy + 17, 2, 5, '#17212a');
    pRect(ctx, sx + 3, sy + 3, 13, 11, '#f5f7fa');
    pRect(ctx, sx + 18, sy + 3, 13, 11, '#f5f7fa');
    pRect(ctx, sx + 3, sy + 2, 13, 1, '#b84a4a');
    pRect(ctx, sx + 18, sy + 2, 13, 1, '#365c80');
    pText(ctx, game.pScore, sx + 9.5, sy + 6, '#17212a');
    pText(ctx, game.aiScore, sx + 24.5, sy + 6, '#17212a');
  }

  const netTop = project(-1.07, 0.5, netH);

  function draw(now) {
    ctx.save();
    if (game.shakeAmt > 0.1) {
      ctx.translate(Math.round(Math.sin(now * 0.14) * game.shakeAmt), Math.round(Math.cos(now * 0.18) * game.shakeAmt));
    }

    pRect(ctx, -3, -3, W + 6, 65, '#f9fbfd');
    pRect(ctx, 18, 46, W - 36, 16, '#edf2f7');
    pRect(ctx, 18, 46, W - 36, 1, '#d8e1eb');
    pRect(ctx, -3, 62, W + 6, 1, '#dce4ed');
    pRect(ctx, -3, 63, W + 6, H - 60, '#f2f5f9');
    const holding = game.state === 'serve_ready' || game.state === 'serve_drop';
    if (!holding && ball.y > -0.25 && ball.y < 0) {
      const sh = project(ball.x, ball.y, 0);
      pEllipse(ctx, sh.x, sh.y + 18, 3, 1, '#d2dce6');
    }
    drawScoreboard();

    // Captain stands naturally behind the far endline
    const pose = captainPose(now);
    drawCaptainBody(pose);

    pRect(ctx, fl.x + 8, fl.y + 1, 3, 22, '#2b3e50');
    pRect(ctx, fr.x - 11, fr.y + 1, 3, 22, '#2b3e50');
    pRect(ctx, nl.x + 14, nl.y + 4, 4, 24, '#17212a');
    pRect(ctx, nr.x - 18, nr.y + 4, 4, 24, '#17212a');
    pRect(ctx, nl.x + 12, nl.y + 25, nr.x - nl.x - 24, 3, '#dde5ee');
    pRect(ctx, nl.x, nl.y, nr.x - nl.x + 1, 5, '#17212a');

    const blade = playerBlade(pad);
    pQuad(ctx, tableRows, '#2b4f73');
    pQuad(ctx, farRows, '#244566');
    drawTableShadows(blade, holding);

    pLine(ctx, fl.x, fl.y, fr.x, fr.y, '#e8f0f7', 1);
    pLine(ctx, nl.x, nl.y, nr.x, nr.y, '#ffffff', 1);
    pLine(ctx, fl.x, fl.y, nl.x, nl.y, '#ffffff', 1);
    pLine(ctx, fr.x, fr.y, nr.x, nr.y, '#ffffff', 1);
    pLine(ctx, fmid.x, fmid.y, nmid.x, nmid.y, '#5a80a6', 1);

    // Subtle landing prediction `+` crosshair on your half (pulses amber if you stepped ahead of a deep bounce!)
    const land = predictNearBounce(game);
    if (land) {
      const lp = project(land.x, land.y, 0);
      const lx = Math.round(lp.x), ly = Math.round(lp.y);
      const behindPad = land.y < pad.y - 0.03;
      const pulse = behindPad && (Math.floor(now / 110) % 2 === 0);
      const c = (ball.shotType === 'popup' || pulse) ? '#e5bf73' : '#7ea5cc';
      pRect(ctx, lx - 3, ly, 7, 1, c);
      pRect(ctx, lx, ly - 1, 1, 3, c);
    }

    for (const rp of ripples) {
      const c = project(rp.x, rp.y, 0);
      const rad = Math.round(rp.r * c.s * 0.44);
      pEllipseRing(ctx, c.x, c.y, rad, Math.max(1, Math.round(rad * 0.45)), rp.edge ? '#e8c474' : '#c8dcf0');
    }

    // The blade stays in front of the tabletop.
    drawCaptainPaddle(pose);
    if (ball.y >= 0.5) drawPixelBall();

    // Pixel net mesh
    const netBL = project(-1.07, 0.5, 0), netBR = project(1.07, 0.5, 0);
    const nx0 = Math.round(netBL.x), nx1 = Math.round(netBR.x);
    const netOff = game.netShake > 0.05 ? Math.round(Math.sin(game.netShake * 38) * 1.4) : 0;
    const ny0 = Math.round(netTop.y) + netOff, ny1 = Math.round(netBL.y);
    ctx.fillStyle = 'rgba(232, 240, 247, 0.48)';
    for (let y = ny0 + 2; y <= ny1; y += 2) {
      for (let x = nx0 + (y % 4 === 0 ? 0 : 1); x <= nx1; x += 2) ctx.fillRect(x, y, 1, 1);
    }
    pRect(ctx, nx0, ny0, nx1 - nx0 + 1, 2, '#ffffff');
    pRect(ctx, nx0 - 1, Math.round(netTop.y), 2, ny1 - Math.round(netTop.y) + 2, '#17212a');
    pRect(ctx, nx1, Math.round(netTop.y), 2, ny1 - Math.round(netTop.y) + 2, '#17212a');

    const ballInFront = holding || ball.y < pad.y;
    if (ball.y < 0.5 && !ballInFront) drawPixelBall();
    drawPlayerPaddle(blade);
    if (ball.y < 0.5 && ballInFront) drawPixelBall();

    if (game.state === 'serve_ready' || game.state === 'match_over') {
      const prompt = game.state === 'serve_ready' ? servePrompt : (touch ? 'TAP FOR REMATCH' : 'CLICK FOR REMATCH');
      pText(ctx, prompt, W / 2, 16, '#596878');
    }

    // Impact pixel sparks
    for (const s of sparks) pRect(ctx, s.x, s.y, 2, 2, s.color);

    // Crisp floating pixel callouts
    for (const p of popups) {
      ctx.globalAlpha = Math.min(1, p.life / (p.maxLife * 0.45));
      pText(ctx, p.text, p.x, p.y, p.color, '#ffffff');
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  return draw;
}

import {
  FIXED_DT, G, netH, WIN_SCORE, solveSafeVerticalArc, solveCaptainTrajectory,
  advanceBall, bounceBall, playerContact, isPunch,
} from './physics.js';
import { AI_STYLES, moveCaptain, readPlacement, chooseReply, captainPlacement } from './captain.js';

// Only the simulation draws from this stream. Rendering, audio and gear
// animations can run at any frame rate without changing a seeded match.
function randomStream(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const SERVE_WIDTH = 0.76;
const SERVE_DEPTH = 0.08;
const DROP_TIME = 0.13;
const CONTACT_HEIGHT = 0.22;

export function createMatch({ seed = Math.random() * 4294967296, stats = {}, style = 0, effects = {}, touch = false } = {}) {
  const random = randomStream(seed);
  let styleIdx = style;
  let curStyle = AI_STYLES[styleIdx];
  let pScore = 0, aiScore = 0, rally = 0;
  let { bestRally = 0, wins = 0, losses = 0 } = stats;
  let state = 'serve_ready'; // serve_ready | serve_drop | ai_serve_wait | play | point_pause | match_over
  let stateTimer = 0;
  let hitstop = 0;
  let shakeAmt = 0;
  let netShake = 0;
  let statusNote = '';
  let statusNoteTimer = 0;

  const ball = {
    x: 0, y: 0, z: 0.35,
    prevX: 0, prevY: 0, prevZ: 0.35,
    vx: 0, vy: 0, vz: 0,
    spinX: 0, spinY: 0,
    shotType: 'drive',
    bouncesNear: 0, bouncesFar: 0,
    timeSinceNearBounce: 0,
    isServe: false,
    serveOwnRest: 0.63,
    fromChance: false,
    strikeHeight: 0,
    lastHitter: 'player',
    trail: [],
  };

  const pad = {
    x: 0, y: 0.0, z: 0.16,
    vx: 0, vy: 0,
    swingVisual: 0,
    forwardWindow: 0,
    lastStroke: 'drive',
    contactGlint: 0,
    attackFlash: 0,
  };
  const pointer = { x: 0, y: 0.0 };
  const keys = { left: false, right: false, up: false, down: false };

  const ai = {
    x: 0, y: curStyle.baseY,
    vx: 0, vy: 0,
    recoveryTimer: 0,
    contactGlint: 0,
    targetX: 0,
    targetY: curStyle.baseY,
    reactTimer: 0,
    pressure: 0,
    openCorner: 0,
    wide: false,
    lastAim: null,
    pattern: 'neutral',
    lastReply: null,
    lastLob: -Infinity,
    lastPunch: -Infinity,
    smashChain: 0,
    jamTimer: 0,
    emote: null,      // 'win' | 'lose' | null
    emoteTimer: 0,
  };

  function setNote(msg, sec = 1.4) {
    statusNote = msg;
    statusNoteTimer = sec;
  }

  function clearInput() {
    keys.left = keys.right = keys.up = keys.down = false;
    pointer.x = pad.x;
    pointer.y = pad.y;
    pad.vx = pad.vy = pad.forwardWindow = 0;
  }

  function holdBall(progress = 0) {
    ball.x = ball.prevX = pad.x;
    ball.y = ball.prevY = pad.y;
    ball.z = ball.prevZ = 0.35 - (0.35 - CONTACT_HEIGHT) * progress * progress;
  }

  function readyPlayerServe() {
    state = 'serve_ready';
    stateTimer = 0;
    pad.x = Math.max(-SERVE_WIDTH, Math.min(SERVE_WIDTH, pad.x));
    pad.y = Math.max(-SERVE_DEPTH, Math.min(SERVE_DEPTH, pad.y));
    pad.z = 0.16;
    pad.vx = pad.vy = 0;
    ball.trail.length = 0;
    holdBall();
  }

  function resetMatch() {
    styleIdx = (styleIdx + 1) % AI_STYLES.length;
    curStyle = AI_STYLES[styleIdx];
    pScore = 0; aiScore = 0; rally = 0;
    readyPlayerServe();
    ai.x = 0; ai.y = curStyle.baseY; ai.targetX = 0; ai.targetY = curStyle.baseY;
    ai.pressure = 0; ai.jamTimer = 0; ai.emote = null; ai.emoteTimer = 0;
    effects.clear?.();
    setNote(`New match: ${curStyle.name}. First to five, win by two.`, 3.5);
  }

  function checkMatchEnd() {
    if ((pScore >= WIN_SCORE || aiScore >= WIN_SCORE) && Math.abs(pScore - aiScore) >= 2) {
      const matchWinner = pScore > aiScore ? 'player' : 'ai';
      state = 'match_over';
      if (matchWinner === 'player') {
        wins++;
        ai.emote = 'lose'; ai.emoteTimer = 1.8;
        effects.addSparks?.(0, 0.45, 0.35, 14, '#c4983d');
        effects.addSparks?.(0, 0.45, 0.35, 10, '#365c80');
        effects.addPopup?.('YOU WIN!', 0, 0.45, 0.38, '#365c80');
        setNote('You beat the captain!', Infinity);
      } else {
        losses++;
        ai.emote = 'win'; ai.emoteTimer = 1.8;
        effects.addPopup?.('GOOD GAME!', 0, 0.45, 0.38, '#17212a');
        setNote('The captain takes the match.', Infinity);
      }
      return true;
    }
    return false;
  }

  function awardPoint(winner, reason, popupLabel = null) {
    if (state !== 'play') return;
    if (winner === 'player') pScore++; else aiScore++;
    rally = 0;
    ball.trail.length = 0;
    ai.vx = ai.vy = ai.reactTimer = 0;
    ai.pressure = 0;
    ai.openCorner = 0;
    ai.wide = false;
    ai.lastAim = ai.lastReply = null;
    ai.pattern = 'neutral';
    ai.lastLob = -Infinity;
    ai.lastPunch = -Infinity;
    ai.smashChain = 0;
    ai.recoveryTimer = 0;
    pad.forwardWindow = 0;
    ai.emote = winner === 'ai' ? 'win' : 'lose';
    ai.emoteTimer = 0.72;
    effects.sfxPoint?.(winner === 'player');
    if (popupLabel) {
      effects.addPopup?.(
        popupLabel,
        Math.max(-0.82, Math.min(0.82, ball.x)),
        Math.max(0.12, Math.min(0.92, ball.y)),
        Math.max(0.12, ball.z),
        winner === 'player' ? '#365c80' : '#b84a4a'
      );
    }
    if (checkMatchEnd()) return;

    // Match tension callouts (Deuce / Match Point)
    const isDeuce = pScore >= WIN_SCORE - 1 && aiScore >= WIN_SCORE - 1 && pScore === aiScore;
    const isPlayerMP = pScore >= WIN_SCORE - 1 && pScore > aiScore;
    const isAiMP = aiScore >= WIN_SCORE - 1 && aiScore > pScore;
    if (isDeuce) {
      effects.sfxTension?.();
      effects.addPopup?.('DEUCE!', 0, 0.5, 0.36, '#365c80');
      setNote('Deuce — win by 2!', 1.5);
    } else if (isPlayerMP || isAiMP) {
      effects.sfxTension?.();
      effects.addPopup?.('MATCH POINT!', 0, 0.5, 0.36, isPlayerMP ? '#c4983d' : '#b84a4a');
      setNote(isPlayerMP ? 'Match point (You)' : 'Match point (Qianrui)', 1.5);
    } else {
      setNote(`${reason} (${winner === 'player' ? 'Your point' : 'Qianrui'})`, 1.3);
    }

    state = 'point_pause';
    stateTimer = 0.85;
  }

  function launchCaptainError(missLong) {
    if (missLong) {
      const flight = 0.80;
      ball.vy = -(ball.y + 0.14) / flight;
      ball.vx = -ball.x * 0.55;
      ball.vz = 0.5 * G * flight - ball.z / flight;
    } else {
      // Aim cleanly into the middle of the net mesh from any Captain depth (0.75..1.24)!
      const tNet = Math.max(0.24, (ball.y - 0.50) / 1.35);
      ball.vy = -(ball.y - 0.50) / tNet;
      ball.vx = (random() - 0.5) * 0.45;
      ball.vz = (0.048 - ball.z + 0.5 * G * tNet * tNet) / tNet;
    }
    ball.shotType = 'drive';
    ball.fromChance = false;
    ball.spinX = 0; ball.spinY = 0; ball.bouncesNear = 0; ball.bouncesFar = 0;
    ball.lastHitter = 'ai'; ai.recoveryTimer = 0.15; ai.contactGlint = 0.08;
  }

  let serveIntent = { vx: 0, vy: 0 };

  // Start crisp drop from above the paddle down onto the rubber, capturing click-time swing intent!
  function startPlayerServeDrop() {
    if (state !== 'serve_ready') return;
    state = 'serve_drop';
    stateTimer = DROP_TIME;
    serveIntent = { vx: pad.vx, vy: pad.vy };
    holdBall();
  }

  // Varied double-bounce serve struck right off the crimson blade face as the dropped ball meets it!
  function launchPlayerServe() {
    state = 'play';
    const { x: sx, y: sy, z: z0 } = ball;
    // Merge click-time swipe & drop-time swipe so sidespin / fast / short serves register reliably!
    const effVx = Math.abs(pad.vx) > Math.abs(serveIntent.vx) ? pad.vx : serveIntent.vx;
    const effVy = Math.abs(pad.vy) > Math.abs(serveIntent.vy) ? pad.vy : serveIntent.vy;
    const isSide = Math.abs(effVx) > 0.85;
    const isShort = !isSide && sy >= 0.06;
    const isFastDeep = !isSide && !isShort && (sy <= -0.04 || effVy > 0.40);

    const vy = isShort ? 0.68 : (isFastDeep ? 0.92 : 0.84);
    const spinX = isSide ? Math.max(-0.78, Math.min(0.78, effVx * 0.26)) : Math.max(-0.35, Math.min(0.35, effVx * 0.12));
    const spinY = isShort ? -0.18 : (isFastDeep ? 0.26 : 0.14);
    const gEff = Math.max(1.45, G + spinY * 0.55);

    const yB1 = Math.min(0.28, Math.max(sy + 0.14, 0.24));
    const yB2Target = isShort ? 0.76 : (isFastDeep ? 0.88 : 0.84);
    const t1 = (yB1 - sy) / vy;
    const vz0 = (0 - z0 + 0.5 * gEff * t1 * t1) / t1;
    const vzHit = vz0 - gEff * t1;
    const tAir = (yB2Target - yB1) / vy;
    const ownRest = (0.5 * gEff * tAir) / Math.abs(vzHit);

    const aimX = Math.max(-0.82, Math.min(0.82, -sx * 0.55 + effVx * 0.24 + (random() - 0.5) * 0.28));
    const tTotal = (yB2Target - sy) / vy;

    ball.vx = (aimX - sx - 0.32 * spinX * tTotal * tTotal) / tTotal;
    ball.vy = vy;
    ball.vz = vz0;
    ball.spinX = spinX;
    ball.spinY = spinY;
    ball.shotType = isSide ? 'curve' : (isShort ? 'serve_short' : (isFastDeep ? 'loop' : 'drive'));
    ball.fromChance = false;
    ball.bouncesNear = 0;
    ball.bouncesFar = 0;
    ball.timeSinceNearBounce = 0;
    ball.isServe = true;
    ball.serveOwnRest = ownRest;
    ball.lastHitter = 'player';
    ball.trail.length = 0;

    ai.reactTimer = 0.055;
    ai.pressure = isFastDeep || isSide ? 0.15 : 0;
    pad.swingVisual = 0.16;
    pad.lastStroke = isShort ? 'chop' : ball.shotType;
    pad.contactGlint = 0.085;
    rally = 1;
    bestRally = Math.max(bestRally, rally);
    if (isShort) effects.sfxChop?.();
    else effects.sfxPaddle?.(isFastDeep ? 1.15 : 0.9);
    effects.addSparks?.(ball.x, ball.y, ball.z, 4, '#ffffff');
    const label = isSide ? 'Sidespin serve!' : (isShort ? 'Short serve!' : (isFastDeep ? 'Fast deep serve!' : 'Serve!'));
    setNote(label, 0.9);
  }

  function queueAIServe() {
    state = 'ai_serve_wait';
    stateTimer = 0.34;
    const sx = (random() - 0.5) * 0.76;
    ai.x = sx;
    ai.y = 1.00;
    ai.targetX = sx;
    ai.targetY = 1.00;
    ai.vx = 0; ai.vy = 0;
    ball.x = sx - 0.12; ball.y = 0.93; ball.z = 0.24;
    ball.prevX = ball.x; ball.prevY = ball.y; ball.prevZ = ball.z;
    ball.trail.length = 0;
    setNote('Qianrui serving…', 0.75);
  }

  function launchAIServe() {
    state = 'play';
    const sx = ai.x - 0.12;
    const sy = 0.93;
    const z0 = 0.24;
    // Pair serve speed with length so the slower underspin serve lands
    // short without grazing the tape. The first bounce stays on his half.
    const serve = random();
    const short = serve < 0.32;
    const deep = serve > 0.72;
    const vy = short ? -0.68 : deep ? -0.92 : -0.84;
    const spinX = short || deep ? (random() - 0.5) * 0.14
      : (random() < 0.5 ? -1 : 1) * (0.45 + random() * 0.35);
    const spinY = short ? -0.24 : deep ? 0.28 : 0.12;
    const gEff = Math.max(1.45, G + spinY * 0.55);

    const yB1 = 0.74;
    const yB2Target = short ? 0.29 : deep ? 0.13 : 0.18;
    const t1 = (sy - yB1) / Math.abs(vy);
    const vz0 = (0 - z0 + 0.5 * gEff * t1 * t1) / t1;
    const vzHit = vz0 - gEff * t1;
    const tAir = (yB1 - yB2Target) / Math.abs(vy);
    const ownRest = (0.5 * gEff * tAir) / Math.abs(vzHit);

    const arriveX = (random() * 2 - 1) * (short ? 0.64 : 0.90);
    const tTotal = sy / Math.abs(vy);

    ball.x = sx; ball.y = sy; ball.z = z0;
    ball.prevX = sx; ball.prevY = sy; ball.prevZ = z0;
    ball.vx = (arriveX - sx - 0.32 * spinX * tTotal * tTotal) / tTotal;
    ball.vy = vy;
    ball.vz = vz0;
    ball.spinX = spinX;
    ball.spinY = spinY;
    ball.shotType = short ? 'chop' : deep ? 'drive' : 'curve';
    ball.fromChance = false;
    ball.bouncesNear = 0;
    ball.bouncesFar = 0;
    ball.timeSinceNearBounce = 0;
    ball.isServe = true;
    ball.serveOwnRest = ownRest;
    ball.lastHitter = 'ai';
    ball.trail.length = 0;

    ai.recoveryTimer = 0.15;
    ai.contactGlint = 0.08;
    ai.pressure = 0;
    rally = 1;
    bestRally = Math.max(bestRally, rally);
    if (short) effects.sfxChop?.();
    else effects.sfxPaddle?.(deep ? 1.12 : 0.85);
    setNote(short ? 'Short backspin serve' : deep ? 'Fast deep serve' : 'Sidespin serve', 0.9);
  }

  function returnCaptainShot(type) {
    ai.lastReply = type;
    if (type === 'error') {
      launchCaptainError(ball.spinY > 0 && random() < 0.6);
      effects.sfxPaddle?.(0.5);
      effects.addPopup?.(ai.jamTimer > 0 ? 'JAMMED!' : 'FORCED!', ai.x, ai.y, 0.22, '#365c80');
      setNote('Forced error', 0.9);
      return;
    }

    const base = Math.max(0.49, 0.63 - rally * 0.010);
    const rand = (min, span) => min + random() * span;
    let time = base, depth = rand(0.19, 0.14), spin = 0.3, side = rand(-0.11, 0.22);
    let note = 'Drive';
    switch (type) {
      case 'popup': {
        // A floating deep save or a shorter, quicker ball to step into.
        const high = random() < (ai.wide ? 0.65 : 0.40);
        time = high ? rand(0.99, 0.08) : rand(0.84, 0.09);
        depth = high ? rand(0.21, 0.05) : rand(0.27, 0.06);
        spin = high ? -0.14 : 0.08;
        side = rand(-0.16, 0.32);
        ai.lastLob = rally + 1;
        ai.pressure *= 0.48;
        effects.addPopup?.('CHANCE!', ai.x, ai.y, 0.26, '#a36c16');
        note = touch ? 'Swipe up to smash.' : 'Push forward to smash.';
        break;
      }
      case 'line':
      case 'cross': {
        const line = type === 'line';
        ai.lastPunch = rally;
        time = line ? rand(0.46, 0.04) : rand(0.53, 0.05);
        depth = line ? rand(0.15, 0.05) : rand(0.18, 0.06);
        spin = line ? 0.92 : 0.65;
        side = line ? 0 : -Math.sign(ball.x) * rand(0.42, 0.26);
        ai.pressure *= 0.65;
        effects.addPopup?.(line ? 'LINE!' : 'CROSS!', ai.x, ai.y, 0.24, '#365c80');
        note = line ? 'Down the line' : 'Quick crosscourt';
        break;
      }
      case 'counter':
      case 'smash':
        time = base * (type === 'counter' ? 0.85 : 0.80);
        depth = rand(0.15, 0.09); spin = type === 'counter' ? 0.95 : 1.05;
        ai.pressure *= 0.52;
        effects.addSparks?.(ball.x, ball.y, ball.z, 6, '#c4983d');
        effects.addPopup?.(type === 'counter' ? 'COUNTER!' : 'SMASH!', ai.x, ai.y, 0.25, '#b84a4a');
        note = type === 'counter' ? 'Counter-loop' : 'Smash';
        break;
      case 'block':
        time = rand(0.57, 0.11); depth = rand(0.19, 0.11); spin = 0.08;
        side = ball.spinX * -0.3;
        ai.pressure *= 0.80;
        note = 'Block';
        break;
      case 'flick':
        time = 0.53; depth = rand(0.16, 0.08); spin = 0.62;
        side = rand(-0.38, 0.76);
        note = 'Flick';
        break;
      case 'drop':
        time = 0.72; depth = Math.min(0.39, 0.27 + 0.10 * ball.y) - rand(0, 0.05);
        spin = -0.62;
        note = 'Short ball — step in.';
        break;
      case 'loop':
        time = base * 0.88; depth = rand(0.15, 0.11); spin = 0.88;
        note = 'Topspin';
        break;
      case 'curve':
        time = base * 0.98; depth = rand(0.19, 0.13); spin = 0.24;
        side = (random() < 0.5 ? -1 : 1) * rand(0.76, 0.38);
        note = 'Sidespin';
        break;
      case 'chop':
        time = base * 1.20; depth = rand(0.28, 0.10); spin = -0.54;
        note = 'Backspin';
        break;
    }

    const target = captainPlacement(game, type, random);
    const velocity = solveCaptainTrajectory(ball.x, ball.y, ball.z, depth, time, target, side, spin, type);
    Object.assign(ball, velocity, {
      spinY: spin, shotType: type, fromChance: false, isServe: false, lastHitter: 'ai',
      bouncesNear: 0, bouncesFar: 0, timeSinceNearBounce: 0,
    });
    ai.recoveryTimer = 0.16;
    ai.contactGlint = 0.085;
    rally++;
    bestRally = Math.max(bestRally, rally);
    if (type === 'smash' || type === 'counter') effects.sfxSmash?.();
    else if (type === 'chop' || type === 'drop') effects.sfxChop?.();
    else if (isPunch(type)) effects.sfxPaddle?.(1.24);
    else effects.sfxPaddle?.(type === 'block' ? 0.58 : type === 'loop' ? 1.15 : 0.9);
    setNote(note, type === 'popup' ? 1.35 : 0.78);
  }

  function returnPlayerShot() {
    const contactX = ball.x;
    const punch = isPunch(ball.shotType);
    // A short ball that pulled the player to one side sets up the
    // opposite corner for the next stroke, not the rest of the point.
    ai.openCorner = ball.shotType === 'drop' && Math.abs(contactX) > 0.14
      ? -Math.sign(contactX) : 0;
    const forwardSpeed = pad.vy;
    const wasChance = ball.shotType === 'popup';
    const highChance = wasChance || ball.z > 0.26;
    const incomingHeavy = punch || ['loop', 'smash', 'counter'].includes(ball.shotType);
    const onTheRise = ball.vz > 0.16 && ball.timeSinceNearBounce <= 0.21;

    const isFlick = (ball.shotType === 'drop' || ball.shotType === 'chop')
      && pad.y > 0.11 && forwardSpeed > 0.18;
    const isCounter = onTheRise && incomingHeavy && (forwardSpeed > 0.24 || (punch && pad.forwardWindow > 0));
    const isSmash = !isCounter && !isFlick && ((forwardSpeed > 0.85 && ball.z > 0.10) || (forwardSpeed > 0.30 && highChance)
      || (wasChance && pad.forwardWindow > 0));
    const isLoop = !isFlick && !isCounter && !isSmash && forwardSpeed > 0.30;
    const isChop = !isCounter && !isSmash && !isLoop && forwardSpeed < -0.28;
    const isDrop = isChop && (pad.y > 0.06 || forwardSpeed < -0.58);
    const swipeSpin = !isChop && Math.abs(pad.vx) > 1.10;
    const isEarly = onTheRise && !isFlick && !isCounter && !isSmash && !isChop;
    const isBlock = incomingHeavy && isEarly && !isLoop && !swipeSpin;

    const baseT = Math.max(0.50, 0.63 - rally * 0.011);
    let tFlight = baseT;
    let targetY = 0.78 + random() * 0.13;
    let topspin = 0.28;
    let shotType = 'drive';

    if (isFlick) {
      tFlight = baseT * 0.83;
      targetY = 0.84 + random() * 0.08;
      topspin = 0.65;
      shotType = 'flick';
    } else if (isBlock) {
      targetY = 0.73 + random() * 0.11;
      topspin = 0.10;
      shotType = 'block';
    } else if (isCounter) {
      tFlight = baseT * 0.76;
      targetY = 0.87 + random() * 0.07;
      topspin = 1.12;
      shotType = 'counter';
    } else if (isSmash) {
      tFlight = baseT * (wasChance ? 0.68 : 0.76);
      targetY = 0.86 + random() * 0.08;
      topspin = wasChance ? 1.20 : 1.05;
      shotType = 'smash';
    } else if (isLoop) {
      tFlight = baseT * 0.86;
      targetY = 0.84 + random() * 0.09;
      topspin = 0.84;
      shotType = 'loop';
    } else if (isDrop) {
      // Crisp dead short backspin drop shot — checks right behind the net!
      tFlight = 0.66;
      targetY = 0.57 + random() * 0.06;
      topspin = -0.68;
      shotType = 'drop';
    } else if (isChop) {
      tFlight = baseT * 1.24;
      targetY = 0.64 + random() * 0.10;
      topspin = -0.60;
      shotType = 'chop';
    } else if (swipeSpin) {
      tFlight = baseT * 0.94;
      targetY = 0.75 + random() * 0.15;
      topspin = 0.34;
      shotType = 'curve';
    }

    if (isEarly) tFlight *= 0.89;

    // Intuitive aiming: blade offset + directional swing + subtle cross-court flow (center/body is now tactical too!)
    const crossCourtBias = Math.abs(pad.x) > 0.28 ? (-pad.x * 0.24) : 0;
    const aimRaw = (contactX - pad.x) * 4.1 + pad.vx * 0.30 + crossCourtBias;
    const aimX = Math.max(-0.94, Math.min(0.94, aimRaw));
    const spinX = Math.max(-1.20, Math.min(1.20, pad.vx * 0.28));
    const gShot = Math.max(1.45, G + topspin * 0.55);

    const minClear = (isSmash || isCounter) ? 0.036 : 0.052;
    const vert = solveSafeVerticalArc(ball.y, ball.z, targetY, tFlight, gShot, minClear);
    ball.vy = vert.vy;
    ball.vz = vert.vz;
    ball.vx = (aimX - ball.x - 0.5 * spinX * vert.t * vert.t) / vert.t;
    ball.spinX = spinX;
    ball.spinY = topspin;
    ball.shotType = shotType;
    ball.fromChance = wasChance;
    ball.strikeHeight = ball.z;
    ball.bouncesNear = 0;
    ball.bouncesFar = 0;
    ball.timeSinceNearBounce = 0;
    ball.isServe = false;
    ball.lastHitter = 'player';

    ai.wide = Math.abs(aimX) >= (isChop ? 0.65 : 0.76);
    ai.pattern = readPlacement(ai, aimX);
    ai.smashChain = isSmash && (wasChance || ai.smashChain > 0) ? ai.smashChain + 1 : 0;
    // Reading a repeated line is easier than changing direction.
    ai.reactTimer = (ai.pattern === 'repeat' ? 0.03 : ai.pattern === 'switch' ? 0.075 : 0.045)
      + (isCounter ? 0.048 : 0)
      + (isEarly || isFlick ? 0.028 : 0)
      + (isSmash ? 0.020 : 0);
    // A high contact gives the defender less time to read the angle. Let
    // the flight and actual reach decide the winner after a legal bounce.
    if (wasChance && isSmash && ai.pattern !== 'repeat') {
      ai.reactTimer += 0.11 + Math.min(0.08, ball.strikeHeight * 0.5);
    }
    const cornerStress = Math.abs(aimX - ai.x) > 0.82 ? 0.26 : 0.06;
    const retention = ai.pattern === 'repeat' ? 0.42 : 0.68;
    ai.pressure = Math.min(1.6, ai.pressure * retention + cornerStress
      + (ai.pattern === 'switch' || isFlick ? 0.22 : 0)
      + (isCounter ? 0.46 : 0)
      + (isSmash ? 0.40 : (isLoop ? 0.25 : 0))
      + (isEarly ? 0.18 : 0)
      + (swipeSpin ? 0.20 : 0)
      + (isChop ? 0.16 : 0));

    pad.swingVisual = 0.16;
    pad.lastStroke = shotType;
    pad.contactGlint = 0.085;
    rally++;
    bestRally = Math.max(bestRally, rally);

    if (isFlick) {
      effects.sfxPaddle?.(1.15);
      effects.addSparks?.(ball.x, ball.y, ball.z, 4, '#6d94ba');
      effects.addPopup?.('FLICK!', ball.x, ball.y, ball.z + 0.05, '#365c80');
      setNote('Quick flick', 0.75);
    } else if (isBlock) {
      effects.sfxPaddle?.(0.65);
      effects.addSparks?.(ball.x, ball.y, ball.z, 3, '#ffffff');
      setNote('Early block', 0.7);
    } else if (isCounter) {
      pad.attackFlash = 0.22;
      hitstop = 0.032;
      shakeAmt = 1.9;
      effects.sfxSmash?.();
      effects.addSparks?.(ball.x, ball.y, ball.z, 9, '#c4983d');
      effects.addPopup?.('COUNTER!', ball.x, ball.y + 0.05, ball.z + 0.06, '#b84a4a');
      setNote('Rising counter-loop!', 0.95);
    } else if (isSmash) {
      pad.attackFlash = 0.20;
      hitstop = 0.028;
      shakeAmt = wasChance ? 2.1 : 1.5;
      effects.sfxSmash?.();
      effects.addSparks?.(ball.x, ball.y, ball.z, wasChance ? 10 : 8, '#c4983d');
      const label = ai.smashChain > 1 ? `SMASH X${ai.smashChain}!` : 'SMASH!';
      effects.addPopup?.(label, ball.x, ball.y + 0.05, ball.z + 0.06, '#b84a4a');
      setNote(wasChance ? 'Smash!' : 'Topspin smash!', 0.9);
    } else if (isLoop) {
      pad.attackFlash = 0.15;
      effects.sfxPaddle?.(1.2);
      effects.addSparks?.(ball.x, ball.y, ball.z, 6, '#c4983d');
      effects.addPopup?.(isEarly ? 'EARLY LOOP!' : 'LOOP!', ball.x, ball.y + 0.05, ball.z + 0.05, '#b84a4a');
      setNote('Topspin loop!', 0.85);
    } else if (isDrop) {
      effects.sfxChop?.();
      effects.addSparks?.(ball.x, ball.y, ball.z, 4, '#596878');
      effects.addPopup?.('DROP!', ball.x, ball.y + 0.05, ball.z + 0.05, '#466958');
      setNote('Short backspin drop!', 0.9);
    } else if (isChop) {
      effects.sfxChop?.();
      effects.addSparks?.(ball.x, ball.y, ball.z, 4, '#596878');
      effects.addPopup?.('CHOP!', ball.x, ball.y + 0.05, ball.z + 0.05, '#466958');
      setNote('Heavy backspin chop!', 0.85);
    } else if (swipeSpin) {
      effects.sfxPaddle?.(1.05);
      effects.addSparks?.(ball.x, ball.y, ball.z, 5, '#6d94ba');
      effects.addPopup?.('CURVE!', ball.x, ball.y + 0.05, ball.z + 0.05, '#365c80');
      setNote('Sidespin curve!', 0.85);
    } else if (isEarly) {
      effects.sfxPaddle?.(1.08);
      effects.addSparks?.(ball.x, ball.y, ball.z, 4, '#6d94ba');
      effects.addPopup?.('EARLY!', ball.x, ball.y + 0.05, ball.z + 0.05, '#365c80');
      setNote('Quick rising return!', 0.8);
    } else {
      effects.sfxPaddle?.(0.88);
      effects.addSparks?.(ball.x, ball.y, ball.z, 3, '#ffffff');
      setNote('', 0);
    }
  }

  function step() {
    const dt = FIXED_DT;
    if (statusNoteTimer > 0) {
      statusNoteTimer = Math.max(0, statusNoteTimer - dt);
    }
    if (pad.swingVisual > 0) pad.swingVisual = Math.max(0, pad.swingVisual - dt);
    if (pad.contactGlint > 0) pad.contactGlint = Math.max(0, pad.contactGlint - dt);
    if (pad.attackFlash > 0) pad.attackFlash = Math.max(0, pad.attackFlash - dt);
    if (ai.recoveryTimer > 0) ai.recoveryTimer = Math.max(0, ai.recoveryTimer - dt);
    if (ai.contactGlint > 0) ai.contactGlint = Math.max(0, ai.contactGlint - dt);
    if (ai.jamTimer > 0) ai.jamTimer = Math.max(0, ai.jamTimer - dt);
    if (ai.emoteTimer > 0) {
      ai.emoteTimer = Math.max(0, ai.emoteTimer - dt);
      if (ai.emoteTimer === 0) ai.emote = null;
    }
    shakeAmt = Math.max(0, shakeAmt - dt * 11);
    netShake = Math.max(0, netShake - dt * 5);
    effects.step?.(dt);

    if (hitstop > 0) { hitstop = Math.max(0, hitstop - dt); return; }

    if (keys.left) pointer.x = Math.max(-1.46, pointer.x - 2.9 * dt);
    if (keys.right) pointer.x = Math.min(1.46, pointer.x + 2.9 * dt);
    if (keys.up) pointer.y = Math.min(0.24, pointer.y + 1.1 * dt);
    if (keys.down) pointer.y = Math.max(-0.10, pointer.y - 1.1 * dt);

    const previousPad = { ...pad };
    const follow = Math.min(1, 24 * dt);
    // Clamp the target before smoothing. The ball shares the blade's x/y
    // throughout the drop, including at the very edges of the canvas.
    const inServeStance = state === 'serve_ready' || state === 'serve_drop';
    const targetPadX = inServeStance ? Math.max(-SERVE_WIDTH, Math.min(SERVE_WIDTH, pointer.x)) : pointer.x;
    const targetPadY = inServeStance ? Math.max(-SERVE_DEPTH, Math.min(SERVE_DEPTH, pointer.y)) : pointer.y;
    pad.x += (targetPadX - pad.x) * follow;
    pad.y += (targetPadY - pad.y) * follow;
    pad.vx = (pad.x - previousPad.x) / dt;
    pad.vy = (pad.y - previousPad.y) / dt;
    // A short forward stroke can finish a lob or catch a quick drive on
    // the rise, even when the hand slows just before contact.
    const punch = isPunch(ball.shotType);
    if (state === 'play' && ball.vy < 0 && ball.y < 0.5 && (punch || ball.shotType === 'popup')) {
      if (pad.vy > (punch ? 0.24 : 0.30)) pad.forwardWindow = punch ? 0.09 : 0.15;
      else if (pad.vy < -0.28) pad.forwardWindow = 0;
      else pad.forwardWindow = Math.max(0, pad.forwardWindow - dt);
    } else {
      pad.forwardWindow = 0;
    }
    const desiredPadZ = (state === 'play' && ball.vy < 0 && ball.y < 0.55)
      ? Math.max(0.10, Math.min(0.36, ball.z + 0.01))
      : 0.16;
    pad.z += (desiredPadZ - pad.z) * Math.min(1, 18 * dt);

    if (state === 'serve_ready') {
      ai.x += (0 - ai.x) * Math.min(1, 6 * dt);
      ai.y += (curStyle.baseY - ai.y) * Math.min(1, 6 * dt);
      ai.targetX = ai.x;
      ai.targetY = ai.y;
      holdBall();
      return;
    }

    if (state === 'serve_drop') {
      // Snappy gravity drop straight down onto the crimson blade, then strike!
      stateTimer -= dt;
      holdBall(1 - Math.max(0, stateTimer / DROP_TIME));
      if (stateTimer <= 0) launchPlayerServe();
      return;
    }

    if (state === 'ai_serve_wait') {
      stateTimer -= dt;
      ball.x = ai.x - 0.12; ball.y = 0.93; ball.z = 0.24;
      ball.prevX = ball.x; ball.prevY = ball.y; ball.prevZ = ball.z;
      if (stateTimer <= 0) launchAIServe();
      return;
    }

    if (state === 'point_pause') {
      stateTimer -= dt;
      if (stateTimer <= 0) {
        const total = pScore + aiScore;
        const deuce = Math.min(pScore, aiScore) >= WIN_SCORE - 1;
        const serverIsPlayer = (deuce ? total : Math.floor(total / 2)) % 2 === 0;
        if (serverIsPlayer) {
          readyPlayerServe();
          setNote('', 0);
        } else {
          queueAIServe();
        }
      }
      return;
    }

    if (state === 'match_over') return;

    moveCaptain(game, dt);
    advanceBall(ball, dt);
    // Net crossing check — realistic tight tape band (only rare dramatic grazes!)
    if ((ball.prevY < 0.5 && ball.y >= 0.5) || (ball.prevY > 0.5 && ball.y <= 0.5)) {
      if (Math.abs(ball.x) <= 1.07) {
        if (ball.z < netH - 0.005) {
          netShake = 1.0;
          effects.sfxNet?.();
          effects.addSparks?.(ball.x, 0.5, ball.z, 6, '#ffffff');
          awardPoint(ball.lastHitter === 'player' ? 'ai' : 'player', 'Into the net', 'NET!');
          return;
        }
        if (ball.z < netH + 0.005) {
          netShake = 0.85;
          ball.vy *= 0.80;
          ball.vz = Math.max(ball.vz, 0.44);
          effects.sfxNet?.();
          effects.addPopup?.('NET CORD!', ball.x, 0.5, netH + 0.06, '#365c80');
          setNote('Net cord!', 0.9);
        }
      }
    }

    // Table bounce
    if (ball.z <= 0 && ball.vz < 0) {
      if (Math.abs(ball.x) <= 1.02 && ball.y >= 0 && ball.y <= 1.0) {
        const { isEdge, isOwnServeBounce } = bounceBall(ball);
        effects.sfxBounce?.(isEdge ? 0.075 : 0.055);
        effects.addRipple?.({ x: ball.x, y: ball.y, r: 0.025, life: 0.28, edge: isEdge });
        if (isEdge && !isOwnServeBounce) {
          effects.addPopup?.('EDGE!', ball.x, ball.y, 0.08, '#c4983d');
          setNote('Edge ball!', 1.0);
        }

        if (ball.y < 0.5) {
          ball.bouncesNear++;
          if (ball.bouncesNear === 1) ball.timeSinceNearBounce = 0;
          if (ball.lastHitter === 'player' && !isOwnServeBounce && ball.bouncesFar === 0) {
            awardPoint('ai', 'Short!'); return;
          }
          if (ball.bouncesNear >= 2) {
            awardPoint('ai', 'Double bounce'); return;
          }
        } else {
          ball.bouncesFar++;
          if (ball.lastHitter === 'ai' && !isOwnServeBounce && ball.bouncesNear === 0) {
            awardPoint('player', 'Short!'); return;
          }
          if (ball.bouncesFar >= 2) {
            const isDropWin = ball.shotType === 'drop' || ball.shotType === 'chop';
            awardPoint('player', isDropWin ? 'Drop winner!' : 'Winner!', isDropWin ? 'DROP WIN!' : 'WINNER!');
            return;
          }
        }
      } else {
        if (ball.lastHitter === 'player' && ball.bouncesFar === 0) awardPoint('ai', 'Long / Out', 'OUT!');
        else if (ball.lastHitter === 'ai' && ball.bouncesNear === 0) awardPoint('player', 'Qianrui out!', 'OUT!');
        else awardPoint(ball.lastHitter === 'player' ? 'player' : 'ai', 'Winner!', 'WINNER!');
        return;
      }
    }

    if (playerContact(ball, pad, previousPad)) {
      returnPlayerShot();
      return;
    }

    // First check physical reach. Tactical choices never grant a free save.
    if (ball.vy > 0 && ball.bouncesFar === 1 && ball.z > 0) {
      const crossedAiY = ball.prevY <= ai.y + 0.05 && ball.y >= ai.y - 0.04 && ball.y <= ai.y + 0.12;
      const stretch = Math.abs(ball.x - ai.x);
      const reach = ai.wide ? 0.27
        : (ball.shotType === 'smash' || ball.shotType === 'counter' ? 0.21 : 0.23);
      if (crossedAiY && stretch < reach) {
        returnCaptainShot(chooseReply(game, stretch, random));
        return;
      }
    }

    if (ball.y < -0.34) {
      if (ball.bouncesNear) awardPoint('ai', 'Missed');
      else awardPoint('player', 'Qianrui long!', 'LONG!');
    } else if (ball.y > 1.34) {
      if (ball.bouncesFar) awardPoint('player', 'Clean winner!', 'WINNER!');
      else awardPoint('ai', 'Long!', 'LONG!');
    }
  }

  const game = {
    ball, pad, ai, pointer, keys, step, clearInput,
    get style() { return curStyle; },
    get state() { return state; },
    get pScore() { return pScore; },
    get aiScore() { return aiScore; },
    get rally() { return rally; },
    get bestRally() { return bestRally; },
    get wins() { return wins; },
    get losses() { return losses; },
    get note() { return statusNoteTimer > 0 ? statusNote : ''; },
    get shakeAmt() { return shakeAmt; },
    get netShake() { return netShake; },
    serve() {
      if (state === 'match_over') resetMatch();
      else if (state === 'serve_ready') startPlayerServeDrop();
    },
  };
  return game;
}

import { predictBounce, bounceSpeed, isPunch, SIDE_RETAIN, SIDE_KICK, TOP_RETAIN } from './physics.js';

export const AI_STYLES = [
  { name: 'All-round',   baseY: 1.04, speedX: 2.12, speedY: 0.70, loopBias: 0.32, curveBias: 0.24, chopBias: 0.16, aggro: 0.34 },
  { name: 'Close-table', baseY: 0.93, speedX: 2.20, speedY: 0.80, loopBias: 0.26, curveBias: 0.22, chopBias: 0.10, aggro: 0.44 },
  { name: 'Mid-looper',  baseY: 1.14, speedX: 2.15, speedY: 0.64, loopBias: 0.44, curveBias: 0.22, chopBias: 0.14, aggro: 0.38 },
];

function captainContactDepth({ ball, ai, style: curStyle }) {
  // Commit to a fixed short-ball intercept. Chasing a moving point just
  // beyond the ball can keep the paddle outside the hit window forever.
  if (ball.shotType === 'drop') {
    if (ai.wide) return ball.y < 0.35 ? ai.y : 0.65;
    return ball.y < 0.475 ? ai.y : 0.70;
  }
  if ((ball.shotType === 'chop' && !ai.wide) || ball.shotType === 'serve_short') {
    return Math.min(curStyle.baseY, 0.94);
  }
  if (ball.bouncesFar) return ai.targetY;

  const deep = ['smash', 'loop', 'counter'].includes(ball.shotType);
  const depth = deep ? Math.min(1.22, curStyle.baseY + 0.14) : curStyle.baseY;
  if (ball.isServe && !ball.bouncesNear) return depth;

  // Step in on balls that would kick past the sideline at normal depth.
  // Allow for the speed reduction on a sliced cross-court shot.
  const land = predictBounce(ball);
  const outward = Math.sign(land.x) * (ball.vx + ball.spinX * (land.time + SIDE_KICK));
  const speed = bounceSpeed(ball.vy, ball.spinY, ball.shotType);
  const timeAfterBounce = Math.max(0, depth - land.y) / speed;
  if (outward <= 0 || Math.abs(land.x) + outward * timeAfterBounce <= 1.02) return depth;

  // Cut off the angle just after the bounce. Repeated smashes gradually
  // push the defender back, but the first put-away is still defendable.
  const fatigue = Math.min(3, Math.max(0, ai.smashChain - 1));
  const intercept = ai.wide ? 0.085 + fatigue * 0.032 : (deep ? 0.15 : 0.19);
  return Math.min(depth, land.y + intercept);
}

export function readPlacement(ai, aim) {
  const previous = ai.lastAim;
  ai.lastAim = aim;
  if (previous === null) return 'neutral';
  if (Math.abs(previous - aim) < 0.32) return 'repeat';
  if (Math.abs(previous) > 0.58 && Math.abs(aim) < 0.24) return 'elbow';
  if (Math.abs(previous - aim) > 1.04) return 'switch';
  return 'neutral';
}

// Choose a response once, at contact. A lob is one way out of trouble;
// an opponent who read the placement can block or take the initiative.
export function chooseReply({ ball, ai, pad, style: curStyle, rally }, stretch, roll) {
  const attack = curStyle.aggro;
  const short = ball.shotType === 'drop' || ball.shotType === 'chop';
  const fast = ['counter', 'smash', 'loop', 'flick'].includes(ball.shotType) || ball.vy > 1.38;
  const repeat = ai.pattern === 'repeat';
  const switched = ai.pattern === 'switch';
  const reaching = stretch > 0.16 || Math.abs(ai.vx) > curStyle.speedX;
  const lunging = short && ai.vy < -0.50;
  const jammed = fast && ai.pattern === 'elbow' && Math.abs(ball.x) < 0.35;
  const loaded = ai.pressure > 1.05;
  const spin = Math.abs(ball.spinX) >= SIDE_RETAIN || ball.spinY <= -0.59 * TOP_RETAIN;
  const balanced = !reaching && !lunging && !jammed;

  if (ball.isServe) {
    if (ball.shotType === 'serve_short') return roll() < attack ? 'flick' : 'chop';
    if (Math.abs(ball.spinX) >= 0.70 * SIDE_RETAIN && roll() < 0.04) return 'popup';
    return roll() < attack ? 'loop' : 'drive';
  }

  if (jammed) ai.jamTimer = 0.26;
  // Reward a change of line, a quick counter or a short-to-deep attack.
  // A single wide shot against a settled defender is rarely a winner.
  const counter = ball.shotType === 'counter' || ball.shotType === 'flick';
  const wrongFooted = switched || jammed || lunging;
  let error = 0;
  if (ai.smashChain) {
    error = 0.08 + (ai.smashChain - 1) * 0.14 + (wrongFooted ? 0.10 : 0);
    // Only reward an actual put-away, not a later smash against a block.
    if (ball.fromChance) error += (ball.strikeHeight >= 0.16 || wrongFooted) ? 0.21 : 0.17;
  } else if (wrongFooted || (loaded && !repeat)) {
    error = 0.04 + (fast ? 0.05 : 0) + (loaded ? 0.06 : 0) + (reaching ? 0.06 : 0);
  }
  if (spin && !balanced && !repeat) error += 0.045;
  if (roll() < Math.min(error, 0.58)) return 'error';

  // Changing direction can pin the defender into another lob. Taper
  // the odds as the chain grows, without limiting its length.
  let lob;
  if (ball.fromChance && ai.smashChain > 0) {
    const pinned = wrongFooted || reaching;
    const save = 0.57 + (pinned ? 0.10 : 0) + (ai.wide ? 0.06 : 0) - (repeat ? 0.19 : 0);
    lob = save * Math.pow(0.86, ai.smashChain - 1);
  } else {
    lob = (ai.wide ? 0.32 : 0) + (reaching || lunging ? 0.18 : 0)
      + (jammed ? 0.34 : 0) + (loaded ? 0.15 : 0) + (spin && wrongFooted ? 0.10 : 0)
      + (counter ? 0.11 : 0);
    if (repeat) lob *= 0.55;
    if (ball.fromChance) lob *= 0.30;
    else if (rally - ai.lastLob < 5) lob *= 0.70;
  }
  if (roll() < Math.min(lob, 0.70)) return 'popup';

  if (!balanced) return short ? 'chop' : 'block';
  if (ai.openCorner && ball.shotType !== 'flick' && !short) return 'loop';
  if (short && ball.y < 0.91 && roll() < attack + 0.18) return 'flick';

  // Redirect a rising ball from the wing before it gets high. A player
  // covering the line leaves a cross-court angle, and vice versa.
  // Rally counts both players' strokes. Leave four other captain returns
  // between these changes of pace, and never interrupt a chance smash.
  const canPunch = rally >= 4 && rally - ai.lastPunch >= 10 && !short && !ball.fromChance
    && ball.vz > 0.12 && Math.abs(ball.x) > 0.48;
  if (canPunch) {
    const lineOpen = pad.x * Math.sign(ball.x) < 0.15;
    const punch = attack * 1.65 + (lineOpen ? 0.15 : 0) + (repeat ? 0.10 : 0);
    if (roll() < punch) return roll() < (lineOpen ? 0.82 : 0.22) ? 'line' : 'cross';
  }
  const lastAttack = isPunch(ai.lastReply) || ai.lastReply === 'smash' || ai.lastReply === 'counter';
  const initiative = (attack + (repeat ? 0.21 : 0)) * (lastAttack ? 0.60 : 1);
  if (fast && roll() < initiative * (loaded ? 0.65 : 1)) return 'counter';
  if (ball.shotType === 'smash' || ball.shotType === 'counter') {
    // Change tempo after trading power shots instead of always feeding
    // another ball at the same speed to the same spot.
    if (ai.lastReply === 'block' || lastAttack) return roll() < 0.5 ? 'curve' : 'chop';
    return 'block';
  }
  if ((ball.shotType === 'drive' || ball.z > 0.24) && roll() < initiative + 0.10) return 'smash';
  if (pad.y <= 0.04 && ai.lastReply !== 'drop' && roll() < 0.23) return 'drop';

  const r = roll();
  if (r < curStyle.loopBias) return 'loop';
  if (r < curStyle.loopBias + curStyle.curveBias) return 'curve';
  if (r < curStyle.loopBias + curStyle.curveBias + curStyle.chopBias) return 'chop';
  return 'drive';
}

export function captainPlacement({ ball, ai, pad }, type, random) {
  if (type === 'line') return Math.max(-0.90, Math.min(0.90, ball.x));
  if (type === 'cross') return -Math.sign(ball.x) * (0.68 + random() * 0.26);
  const away = Math.abs(pad.x) > 0.14 ? -Math.sign(pad.x) : (random() < 0.5 ? -1 : 1);
  if (type === 'popup') {
    // The first opening is usually central. Follow-up saves tend to drift
    // across the table, still comfortably inside the player's reach.
    const drift = ai.smashChain > 0 ? 0.65 : 0.25;
    return random() < drift ? away * (0.28 + random() * 0.34) : (random() - 0.5) * 0.74;
  }
  if (type === 'drop') return away * (0.32 + random() * 0.40);
  if (type === 'block') {
    // Take pace off the ball or redirect it down the line.
    return random() < 0.5 ? ball.x * 0.66 : away * (0.25 + random() * 0.45);
  }
  if (ai.openCorner && type === 'loop') return ai.openCorner * (0.68 + random() * 0.30);
  if (type === 'counter' || type === 'smash' || type === 'flick') {
    // Occasionally attack the crossover instead of always playing the open corner.
    if (random() < 0.26) return Math.max(-0.88, Math.min(0.88, pad.x + away * 0.19));
    return away * (0.58 + random() * 0.43);
  }
  return random() < 0.64 ? away * (0.38 + random() * 0.60) : (random() * 2 - 1) * 0.92;
}

export function moveCaptain(game, dt) {
  const { ball, ai, style: curStyle } = game;
  if (ai.reactTimer > 0) {
    ai.reactTimer = Math.max(0, ai.reactTimer - dt);
  } else if (ball.vy > 0) {
    const aimDepth = captainContactDepth(game);
    const tToAi = Math.max(0, Math.min(0.65, (aimDepth - ball.y) / Math.max(0.25, ball.vy)));
    const spinRead = ball.y >= 0.52 ? 0.62 : 0.20;
    ai.targetX = Math.max(-1.14, Math.min(1.14, ball.x + ball.vx * tToAi + spinRead * ball.spinX * tToAi * tToAi));
    ai.targetY = aimDepth;
  } else {
    ai.targetX = ai.x * 0.15;
    ai.targetY = curStyle.baseY;
  }

  const prevAiX = ai.x, prevAiY = ai.y;
  const chasing = ball.vy > 0 && ai.reactTimer <= 0;
  // After a lob, only a correctly anticipated smash permits a full sprint.
  // Otherwise the captain is still on the back foot and can move at recovery speed.
  const caughtBack = ball.fromChance && ball.shotType === 'smash' && ai.pattern !== 'repeat';
  const sprint = chasing && ai.wide && !caughtBack;
  // A stretched save leaves the opposite lane open during recovery.
  const recovering = ai.recoveryTimer > 0 && (ai.wide || ai.y < 0.88);
  const aiMaxSpeedX = chasing && !caughtBack ? curStyle.speedX * (sprint ? 1.38 : 1) : (recovering ? 0.40 : 1.42);
  const aiMaxSpeedY = chasing ? curStyle.speedY * (sprint ? 1.4 : 1) : (recovering ? 0.15 : 0.58);
  const dxAi = ai.targetX - ai.x;
  const dyAi = ai.targetY - ai.y;
  ai.x += Math.sign(dxAi) * Math.min(Math.abs(dxAi), aiMaxSpeedX * dt);
  ai.y += Math.sign(dyAi) * Math.min(Math.abs(dyAi), aiMaxSpeedY * dt);
  ai.y = Math.max(0.65, Math.min(1.24, ai.y));
  ai.vx = (ai.x - prevAiX) / dt;
  ai.vy = (ai.y - prevAiY) / dt;
}

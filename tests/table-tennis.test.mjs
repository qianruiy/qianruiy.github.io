// Run with Node 22.7+ from the site root: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch } from '../assets/games/match.js';
import { AI_STYLES, chooseReply } from '../assets/games/captain.js';
import { FIXED_DT, ballRadius, isPunch, playerBlade, playerContact, project } from '../assets/games/physics.js';
import { createEffects, createRenderer } from '../assets/games/renderer.js';

test('serve drop follows the blade at both sidelines and all depths', () => {
  for (const x of [-1.46, 0, 1.46]) {
    for (const y of [-0.10, 0, 0.24]) {
      const g = createMatch({ seed: 42 });
      const { ball, pad } = g;
      Object.assign(g.pointer, { x, y });
      for (let i = 0; i < 40; i++) g.step();
      const check = () => {
        assert.equal(ball.x, pad.x);
        assert.equal(ball.y, pad.y);
        const center = project(ball.x, ball.y, ball.z);
        assert.ok(Math.abs(center.x - playerBlade(pad).cx) <= 1);
      };
      check();
      g.serve();
      for (let i = 0; i < 12 && g.state === 'serve_drop'; i++) {
        const height = ball.z;
        g.step();
        check();
        assert.ok(ball.z <= height);
      }
      assert.equal(g.state, 'play');
      assert.equal(ball.z, 0.22);
      let first = false, second = false;
      for (let i = 0; i < 130 && ball.lastHitter === 'player'; i++) {
        g.step();
        if (ball.bouncesNear === 1) first = true;
        if (first && ball.bouncesFar === 1) second = true;
      }
      assert.ok(first && second, `invalid serve at ${x}, ${y}`);
    }
  }
});

test('contact needs a bounce, matching depth and visible overlap with the rubber', () => {
  const { pad, ball } = createMatch({ seed: 1 });
  Object.assign(pad, { x: 0, y: 0.24, z: 0.1 });
  Object.assign(ball, { x: -0.14, y: 0.188, z: 0, vy: -1, bouncesNear: 1 });
  assert.equal(playerContact(ball, pad, pad), false);
  const at = (x, y, z) => Object.assign(ball, {
    x, y, z, prevX: x, prevY: y, prevZ: z, timeSinceNearBounce: FIXED_DT,
  });
  assert.equal(playerContact(at(0, 0.24, 0.40), pad, pad), false);
  assert.equal(playerContact(at(0, 0.10, 0.18), pad, pad), false);
  assert.equal(playerContact(at(-0.14, 0.188, 0.01), pad, pad), false);
  assert.equal(playerContact(at(0, 0.24, 0.10), pad, pad), true);
  ball.bouncesNear = 0;
  assert.equal(playerContact(ball, pad, pad), false);
});

test('a swipe crossing the ball between frames resolves at the contact, not at the pointer', () => {
  const { pad, ball } = createMatch({ seed: 1 });
  Object.assign(pad, { x: 0.30, vx: 12 });
  Object.assign(ball, {
    x: 0, y: 0, z: 0.16, vy: -1, bouncesNear: 1, timeSinceNearBounce: 0.1,
    prevX: 0, prevY: 0.02, prevZ: 0.15, trail: [{}],
  });
  assert.equal(playerContact(ball, pad, { ...pad, x: -0.30 }), true);
  const center = project(ball.x, ball.y, ball.z);
  const blade = playerBlade(pad);
  assert.ok(Math.abs(center.x - blade.cx) <= blade.rx + ballRadius(center.s) + 0.5);
  assert.equal(ball.trail.at(-1).x, ball.x);
});

test('the first point clears trail, shot memory and held gestures before the next serve', () => {
  const g = createMatch({ seed: 33 });
  g.serve();
  for (let i = 0; i < 10; i++) g.step();
  g.pointer.x = 1.46;
  let moving = false;
  for (let i = 0; i < 360 && g.state !== 'serve_ready'; i++) {
    g.step();
    if (g.ball.trail.length > 1) moving = true;
  }
  assert.ok(moving);
  assert.equal(g.pScore + g.aiScore, 1);
  assert.equal(g.state, 'serve_ready');
  assert.equal(g.ball.trail.length, 0);
  assert.equal(g.ai.lastPunch, -Infinity);
  assert.equal(g.ai.lastLob, -Infinity);
  assert.equal(g.ai.lastAim, null);
  assert.equal(g.ai.smashChain, 0);
  assert.equal(g.pad.forwardWindow, 0);
  assert.equal(g.ball.x, g.pad.x);
});

test('chance bonus is conditional; quick shots respect the cooldown and do not interrupt a put-away', () => {
  const g = createMatch({ seed: 1 });
  const fixture = { ...g, rally: 8 };
  Object.assign(g.ball, { shotType: 'smash', x: 0.72, vz: 0.4, strikeHeight: 0.2, fromChance: true });
  g.ai.smashChain = 1;
  assert.equal(chooseReply(fixture, 0.04, () => 0.20), 'error');
  g.ball.fromChance = false;
  assert.notEqual(chooseReply(fixture, 0.04, () => 0.20), 'error');
  g.ai.smashChain = 0;
  assert.equal(chooseReply(fixture, 0.04, () => 0.19), 'line');
  g.ai.lastPunch = 0;
  assert.ok(!isPunch(chooseReply(fixture, 0.04, () => 0.19)));
});

// A bounded-speed player with a reaction delay. The controller sees the
// ball, not the opponent's planned placement or the next random number.
function play(mode, index, drawsPerTick = 0) {
  const effects = drawsPerTick ? createEffects() : {};
  const g = createMatch({ seed: 125412 + index * 5123789, style: index % AI_STYLES.length, effects });
  const ctx = { save() {}, restore() {}, fillRect() {}, translate() {} };
  const draw = drawsPerTick && createRenderer(ctx, g, effects, false);
  const { pointer, ball, ai } = g;
  const counts = {
    points: 0, contacts: 0, punches: 0, chances: 0, smashes: 0,
    converted: 0, clean: 0, firstBallWinners: 0, longest: 0,
  };
  const log = [];
  let wait = 0, reaction = 0, shots = 0, consecutive = 0, lastPunch = -Infinity;
  let putAway = 0;
  for (let tick = 0; tick < 40000 && g.state !== 'match_over'; tick++) {
    const playing = g.state === 'play';
    const incoming = ball.lastHitter === 'ai';
    const chance = ball.shotType === 'popup';
    const protectedShot = ball.isServe || ball.fromChance;
    const previousScore = g.pScore;
    if (g.state === 'serve_ready') {
      pointer.x = 0;
      pointer.y = 0.02;
      if (++wait > 24) {
        g.serve();
        wait = 0;
      }
    } else if (playing && incoming) {
      reaction += FIXED_DT;
      if (reaction > 0.17) {
        const lead = Math.max(0, Math.min(0.17, (ball.y - 0.145) / Math.abs(ball.vy)));
        const n = index + shots;
        const goal = ball.x + lead * ball.vx + Math.sin(n * 19.123) * 0.075;
        pointer.x += Math.max(-0.067, Math.min(0.067, goal - pointer.x));
        pointer.y = ball.shotType === 'drop' ? 0.22 : 0.035;
        if (ball.bouncesNear && ball.y < 0.27 && ball.y > 0.11) {
          if (n % 4) pointer.x += n % 2 ? 0.105 : -0.105;
          if (mode === 'attack' || (mode === 'chance' && chance) || n % 3 === 0) pointer.y = 0.17;
          if (mode === 'vary') pointer.y = chance ? 0.23 : [-0.09, 0.21, 0.075, 0.14, 0.08][n % 5];
        }
      }
    } else if (playing) {
      pointer.x *= 0.91;
      pointer.y = 0.02;
      reaction = 0;
    }
    g.step();
    for (let i = 0; i < drawsPerTick; i++) draw((tick + i / drawsPerTick) * FIXED_DT * 1000);
    if (!Number.isFinite(ball.x + ball.y + ball.z + ai.x + ai.y)) assert.fail(`invalid state at ${tick}`);
    if (!playing) continue;
    if (g.state !== 'play') {
      if (putAway && g.pScore > previousScore) {
        counts.converted++;
        if (ball.lastHitter === 'player') {
          assert.ok(ball.bouncesFar >= 1, 'a clean winner must first land on the far half');
          counts.clean++;
          if (putAway === 1) counts.firstBallWinners++;
        }
      }
      counts.points++;
      putAway = 0;
      consecutive = shots = reaction = 0;
      lastPunch = -Infinity;
      assert.equal(g.ball.trail.length, 0);
      assert.equal(ai.lastReply, null);
    } else if (incoming !== (ball.lastHitter === 'ai')) {
      if (drawsPerTick) log.push([tick, ball.shotType, ball.vx, ball.vy, ball.vz]);
      if (incoming) {
        shots++;
        putAway = chance && ball.shotType === 'smash' ? ai.smashChain : 0;
        if (putAway) counts.smashes++;
      } else {
        counts.contacts++;
        if (ball.shotType === 'popup') {
          counts.chances++;
          counts.longest = Math.max(counts.longest, ++consecutive);
        } else consecutive = 0;
        if (isPunch(ball.shotType)) {
          assert.ok(!protectedShot && g.rally - lastPunch >= 10);
          lastPunch = g.rally;
          counts.punches++;
        }
      }
    }
  }
  assert.equal(g.state, 'match_over', `timeout: ${mode}/${index}`);
  assert.ok(Math.max(g.pScore, g.aiScore) >= 5 && Math.abs(g.pScore - g.aiScore) >= 2);
  return { counts, log, score: [g.pScore, g.aiScore] };
}

test('60 and 120 Hz rendering leave the full seeded shot sequence identical', () => {
  let attacks = 0;
  for (const [index, mode] of ['attack', 'chance', 'vary'].entries()) {
    const normal = play(mode, index, 1);
    attacks += normal.log.filter(([, shot]) => shot === 'smash' || shot === 'counter').length;
    assert.deepEqual(play(mode, index, 2), normal);
  }
  assert.ok(attacks > 0, 'exercise camera shake as well as regular rendering');
});

test('120 seeded matches across four strategies and three opponents', t => {
  let points = 0, smashes = 0, converted = 0, clean = 0, firstBallWinners = 0;
  let contacts = 0, punches = 0, chances = 0, longest = 0;
  for (const mode of ['chance', 'attack', 'mixed', 'vary']) {
    for (let i = 0; i < 30; i++) {
      const { counts } = play(mode, i);
      points += counts.points;
      smashes += counts.smashes;
      converted += counts.converted;
      clean += counts.clean;
      firstBallWinners += counts.firstBallWinners;
      contacts += counts.contacts;
      punches += counts.punches;
      chances += counts.chances;
      longest = Math.max(longest, counts.longest);
    }
  }
  const pct = (n, d) => `${(100 * n / d).toFixed(2)}%`;
  t.diagnostic(`${points} points; CHANCE finishes ${converted}/${smashes} (${pct(converted, smashes)}), ` +
    `${clean} untouched (${firstBallWinners} on the first smash); ` +
    `quick returns ${punches}/${contacts} (${pct(punches, contacts)}); lobs ${pct(chances, contacts)}, longest run ${longest}`);
  assert.ok(firstBallWinners > 0 && clean < converted && converted < smashes);
  assert.ok(longest >= 3);
  // Balance targets apply across all four strategies, not to individual rallies.
  assert.ok(Math.abs(converted / smashes - 0.35) < 0.03, 'CHANCE finish rate should stay near 35%');
  assert.ok(Math.abs(punches / contacts - 0.10) < 0.01, 'quick returns should stay near 10%');
});

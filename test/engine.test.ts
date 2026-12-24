import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FOUNDATION, STOCK, WASTE, applyMove, applyStep, autoCompletePlan, canDraw, canMove, canRecycle, deal,
  drawStock, isValidState, isWon, shuffledDeck, targets, usefulTargets,
  type DrawCount, type Scoring, type State,
} from '../src/engine.ts';

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const S = 0, H = 13, C = 26, D = 39; // suit offsets; S + 0 is the ace of spades

function board(piles: Record<number, number[]>, extra: Partial<State> = {}): State {
  const base = deal(shuffledDeck(rng(1)), 1, 'standard');
  return { ...base, piles: Array.from({ length: 13 }, (_, i) => piles[i] ?? []), down: Array(7).fill(0), ...extra };
}

test('deals 28 tableau cards and 24 stock cards', () => {
  const s = deal(shuffledDeck(rng(7)), 1, 'none');
  assert.deepEqual(s.piles.map((p) => p.length), [1, 2, 3, 4, 5, 6, 7, 0, 0, 0, 0, 0, 24]);
  assert.ok(isValidState(s));
});

test('tableau builds down in alternating colours, kings only on empty columns', () => {
  const s = board({ 0: [S + 7], 1: [H + 6], 2: [C + 6], 4: [D + 12], 5: [S + 11] });
  assert.ok(canMove(s, { from: 1, index: 0, to: 0 }));
  assert.ok(!canMove(s, { from: 2, index: 0, to: 0 }));
  assert.ok(!canMove(s, { from: 1, index: 0, to: 3 }));
  assert.ok(canMove(s, { from: 4, index: 0, to: 3 }));
  assert.ok(canMove(s, { from: 5, index: 0, to: 4 }));
  assert.deepEqual(usefulTargets(s, 4, 0), []);
});

test('foundations build up by suit and only take single cards', () => {
  const s = board({ 0: [S + 1, H], 1: [S], [FOUNDATION]: [] });
  assert.deepEqual(targets(s, 1, 0), [FOUNDATION]);
  assert.ok(!canMove(s, { from: 0, index: 0, to: FOUNDATION }));
  const t = applyMove(applyMove(s, { from: 1, index: 0, to: FOUNDATION }), { from: 0, index: 1, to: FOUNDATION + 1 });
  assert.ok(canMove(t, { from: 0, index: 0, to: FOUNDATION }));
});

test('moving a run flips the card underneath and scores it', () => {
  const s = board({ 0: [D + 3, S + 6, H + 5], 1: [H + 7] }, { down: [1, 0, 0, 0, 0, 0, 0] });
  const t = applyMove(s, { from: 0, index: 1, to: 1 });
  assert.deepEqual(t.piles[1], [H + 7, S + 6, H + 5]);
  assert.equal(t.down[0], 0);
  assert.equal(t.score, 5);
  assert.deepEqual(s.piles[0].length, 3, 'input state is untouched');
});

test('recycling preserves stock order, draw 3 turns three', () => {
  const first = deal(shuffledDeck(rng(3)), 3, 'none');
  let s = first;
  for (let i = 0; i < 8; i++) s = drawStock(s);
  assert.equal(s.fan, 3);
  assert.equal(s.piles[STOCK].length, 0);
  assert.deepEqual(drawStock(s).piles[STOCK], first.piles[STOCK]);
});

test('vegas limits passes: one for draw 1, three for draw 3', () => {
  for (const [draw, passes] of [[1, 1], [3, 3]] as [DrawCount, number][]) {
    let s = deal(shuffledDeck(rng(4)), draw, 'vegas');
    assert.equal(s.score, -52);
    let recycles = 0;
    while (canDraw(s)) {
      if (!s.piles[STOCK].length) recycles++;
      s = drawStock(s);
    }
    assert.equal(recycles + 1, passes);
    assert.ok(!canRecycle(s));
  }
});

test('auto-complete finishes from the waste in draw 1', () => {
  const s = board({ [WASTE]: shuffledDeck(rng(9)) });
  const plan = autoCompletePlan(s);
  assert.ok(plan);
  assert.ok(isWon(plan.reduce(applyStep, s)));
});

test('auto-complete is unavailable while cards are hidden or in the stock', () => {
  assert.equal(autoCompletePlan(deal(shuffledDeck(rng(2)), 1, 'none')), null);
});

test('random play keeps the deck intact and every offered plan wins', () => {
  let plans = 0, wins = 0;
  for (let seed = 0; seed < 400; seed++) {
    const random = rng(seed);
    const draw: DrawCount = seed % 2 ? 3 : 1;
    const scoring = (['none', 'standard', 'vegas'] as Scoring[])[seed % 3];
    let s = deal(shuffledDeck(random), draw, scoring);
    for (let i = 0; i < 400; i++) {
      const options = [];
      for (let from = 0; from <= WASTE; from++) {
        if (from >= FOUNDATION && from < WASTE) continue;
        for (let index = 0; index < s.piles[from].length; index++) {
          for (const to of usefulTargets(s, from, index)) {
            // Favour moves that make progress so some games get finished.
            const reveals = from < 7 && index === s.down[from] && index > 0;
            if (to >= FOUNDATION || reveals || from === WASTE) options.push({ from, index, to });
          }
        }
      }
      if (options.length && (random() < 0.9 || !canDraw(s))) s = applyMove(s, options[Math.floor(random() * options.length)]);
      else if (canDraw(s)) s = drawStock(s);
      else break;
      assert.ok(isValidState(s));
      const plan = autoCompletePlan(s);
      if (plan) {
        plans++;
        assert.ok(isWon(plan.reduce(applyStep, s)));
      }
      if (isWon(s)) { wins++; break; }
    }
  }
  assert.ok(plans > 0 && wins > 0, `expected some finished games, got ${plans} plans, ${wins} wins`);
});

/** Pure Klondike rules. No DOM, no randomness except in shuffledDeck(). */

export type DrawCount = 1 | 3;
export type Scoring = 'none' | 'standard' | 'vegas';

/** Pile indexes: 0-6 tableau, 7-10 foundations (one per suit), 11 waste, 12 stock. */
export const FOUNDATION = 7;
export const WASTE = 11;
export const STOCK = 12;

/** Suits: 0 spades, 1 hearts, 2 clubs, 3 diamonds. A card is suit * 13 + (rank - 1). */
export const suitOf = (card: number) => Math.floor(card / 13);
export const rankOf = (card: number) => (card % 13) + 1;
export const isRed = (card: number) => suitOf(card) % 2 === 1;
export const isTableau = (pile: number) => pile < FOUNDATION;
export const isFoundation = (pile: number) => pile >= FOUNDATION && pile < WASTE;

export interface State {
  /** Each pile is ordered bottom to top. */
  piles: number[][];
  /** Number of face-down cards at the bottom of each tableau column. */
  down: number[];
  /** How many waste cards are currently fanned out. */
  fan: number;
  moves: number;
  score: number;
  recycles: number;
  draw: DrawCount;
  scoring: Scoring;
}

export interface Move {
  from: number;
  /** Index in the source pile of the lowest card being moved. */
  index: number;
  to: number;
}

export type Step = Move | 'draw';

export function shuffledDeck(random: () => number = Math.random): number[] {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function deal(deck: number[], draw: DrawCount, scoring: Scoring): State {
  const stock = [...deck];
  const piles: number[][] = Array.from({ length: 13 }, () => []);
  for (let row = 0; row < 7; row++) {
    for (let col = row; col < 7; col++) piles[col].push(stock.pop()!);
  }
  piles[STOCK] = stock;
  return {
    piles,
    down: [0, 1, 2, 3, 4, 5, 6],
    fan: 0,
    moves: 0,
    score: scoring === 'vegas' ? -52 : 0,
    recycles: 0,
    draw,
    scoring,
  };
}

const clone = (s: State): State => ({ ...s, piles: s.piles.map((p) => [...p]), down: [...s.down] });

function addScore(s: State, standard: number, vegas: number) {
  if (s.scoring === 'standard') s.score = Math.max(0, s.score + standard);
  if (s.scoring === 'vegas') s.score += vegas;
}

/** Can the card at this position (plus everything on top of it) be picked up? */
export function canPick(s: State, from: number, index: number): boolean {
  const pile = s.piles[from];
  if (from === STOCK || index < 0 || index >= pile.length) return false;
  return isTableau(from) ? index >= s.down[from] : index === pile.length - 1;
}

export function canMove(s: State, { from, index, to }: Move): boolean {
  if (from === to || !canPick(s, from, index)) return false;
  const card = s.piles[from][index];
  const dest = s.piles[to];
  if (isFoundation(to)) {
    return (
      !isFoundation(from) &&
      index === s.piles[from].length - 1 &&
      to === FOUNDATION + suitOf(card) &&
      rankOf(card) === dest.length + 1
    );
  }
  if (!isTableau(to)) return false;
  if (dest.length === 0) return rankOf(card) === 13;
  const top = dest[dest.length - 1];
  return isRed(top) !== isRed(card) && rankOf(top) === rankOf(card) + 1;
}

/** Every legal destination for a card. */
export function targets(s: State, from: number, index: number): number[] {
  const result: number[] = [];
  for (let to = 0; to < WASTE; to++) if (canMove(s, { from, index, to })) result.push(to);
  return result;
}

/** Legal destinations worth offering on a tap: no pointless king shuffles, one empty column at most. */
export function usefulTargets(s: State, from: number, index: number): number[] {
  let sawEmpty = isTableau(from) && index === 0;
  return targets(s, from, index).filter((to) => {
    if (!isTableau(to) || s.piles[to].length > 0) return true;
    if (sawEmpty) return false;
    return (sawEmpty = true);
  });
}

export function applyMove(state: State, move: Move): State {
  const { from, index, to } = move;
  if (!canMove(state, move)) throw new Error('Illegal move');
  const s = clone(state);
  s.piles[to].push(...s.piles[from].splice(index));
  s.moves++;
  if (from === WASTE) s.fan = s.piles[WASTE].length ? Math.max(1, s.fan - 1) : 0;

  if (isFoundation(to)) addScore(s, 10, 5);
  else if (isFoundation(from)) addScore(s, -15, -5);
  else if (from === WASTE) addScore(s, 5, 0);

  if (isTableau(from) && s.piles[from].length > 0 && s.down[from] === s.piles[from].length) {
    s.down[from]--;
    addScore(s, 5, 0);
  }
  return s;
}

/** Vegas allows as many passes through the stock as cards drawn at a time. */
export function canRecycle(s: State): boolean {
  return s.piles[WASTE].length > 0 && (s.scoring !== 'vegas' || s.recycles + 1 < s.draw);
}

export const canDraw = (s: State) => s.piles[STOCK].length > 0 || canRecycle(s);

/** Turn cards from the stock, or flip the waste back over when the stock is empty. */
export function drawStock(state: State): State {
  if (!canDraw(state)) throw new Error('Nothing to draw');
  const s = clone(state);
  s.moves++;
  if (s.piles[STOCK].length === 0) {
    s.piles[STOCK] = s.piles[WASTE].reverse();
    s.piles[WASTE] = [];
    s.fan = 0;
    s.recycles++;
    if (s.draw === 1) addScore(s, -100, 0);
    else if (s.recycles > 3) addScore(s, -20, 0);
    return s;
  }
  const count = Math.min(s.draw, s.piles[STOCK].length);
  for (let i = 0; i < count; i++) s.piles[WASTE].push(s.piles[STOCK].pop()!);
  s.fan = count;
  return s;
}

export function isWon(s: State): boolean {
  for (let f = FOUNDATION; f < WASTE; f++) if (s.piles[f].length !== 13) return false;
  return true;
}

export function applyStep(s: State, step: Step): State {
  return step === 'draw' ? drawStock(s) : applyMove(s, step);
}

/**
 * Once the stock is empty and every tableau card is face-up, returns the steps that finish
 * the game, or null. Cards left in the waste may need another trip through the stock.
 */
export function autoCompletePlan(start: State): Step[] | null {
  if (isWon(start) || start.piles[STOCK].length > 0 || start.down.some((d) => d > 0)) return null;
  let s = start;
  const plan: Step[] = [];
  let idleDraws = 0;

  while (!isWon(s)) {
    let step: Step | null = null;
    let lowest = 14;
    for (const from of [0, 1, 2, 3, 4, 5, 6, WASTE]) {
      const index = s.piles[from].length - 1;
      if (index < 0) continue;
      const card = s.piles[from][index];
      const move = { from, index, to: FOUNDATION + suitOf(card) };
      if (rankOf(card) < lowest && canMove(s, move)) {
        lowest = rankOf(card);
        step = move;
      }
    }
    // Two whole passes without progress means drawing alone will not free the next card.
    const loose = s.piles[STOCK].length + s.piles[WASTE].length;
    const patience = 2 * (Math.ceil(loose / s.draw) + 1);
    if (!step && (idleDraws >= patience || !canDraw(s)) && s.piles[WASTE].length > 0) {
      const index = s.piles[WASTE].length - 1;
      const to = targets(s, WASTE, index)[0];
      if (to !== undefined) step = { from: WASTE, index, to };
    }
    if (step) idleDraws = 0;
    else if (canDraw(s) && idleDraws < patience * 2) {
      step = 'draw';
      idleDraws++;
    } else return null;
    plan.push(step);
    s = applyStep(s, step);
  }
  return plan;
}

/** Guards against corrupt or outdated saves. */
export function isValidState(value: unknown): value is State {
  const s = value as State;
  if (!s || !Array.isArray(s.piles) || s.piles.length !== 13 || !s.piles.every(Array.isArray)) return false;
  const cards = s.piles.flat();
  if (cards.length !== 52 || new Set(cards).size !== 52) return false;
  if (!cards.every((c) => Number.isInteger(c) && c >= 0 && c < 52)) return false;
  if (!Array.isArray(s.down) || s.down.length !== 7) return false;
  if (!s.down.every((d, i) => Number.isInteger(d) && d >= 0 && d <= Math.max(0, s.piles[i].length - 1))) return false;
  return (
    [s.fan, s.moves, s.score, s.recycles].every(Number.isFinite) &&
    (s.draw === 1 || s.draw === 3) &&
    ['none', 'standard', 'vegas'].includes(s.scoring)
  );
}

import { createCard, suitSvg } from './cards.ts';
import {
  FOUNDATION, STOCK, WASTE, applyMove, applyStep, autoCompletePlan, canDraw, canMove, canPick, canRecycle, deal,
  drawStock, isFoundation, isTableau, isWon, rankOf, shuffledDeck, suitOf, targets, usefulTargets,
  type Move, type State, type Step,
} from './engine.ts';
import { cardName, money, percent, selectedText, setLang, stockText, t, winSummary } from './i18n.ts';
import { setMuted, sound } from './sound.ts';
import { loadGame, loadSettings, loadStats, save, type Game } from './storage.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const MOVE_MS = 230;
const THEME_COLORS = { slate: '#34414e', emerald: '#28533f', black: '#161617' };

const settings = loadSettings();
const stats = loadStats();
let game: Game = loadGame() ?? freshGame(shuffledDeck());

function freshGame(deck: number[]): Game {
  const state = deal(deck, settings.draw, settings.scoring);
  return { deck, state, history: [], elapsed: 0, touched: false, recorded: false };
}

// ---------------------------------------------------------------- Board elements

const board = $('board');
const RECYCLE_ICON = '<path d="M5 5v5h5M5.6 10A7.5 7.5 0 1 1 4.5 14"/>';
const BLOCKED_ICON = '<path d="m6 6 12 12M18 6 6 18"/>';

const slots = Array.from({ length: 13 }, (_, pile) => {
  const el = document.createElement('div');
  el.className = 'slot';
  el.dataset.pile = String(pile);
  if (isFoundation(pile)) el.innerHTML = suitSvg(pile - FOUNDATION);
  if (pile === WASTE) el.classList.add('waste');
  if (pile === STOCK) {
    el.classList.add('stock');
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
  }
  board.append(el);
  return el;
});
const cards = Array.from({ length: 52 }, (_, card) => {
  const el = createCard(card);
  board.append(el);
  return el;
});

// ---------------------------------------------------------------- Layout

interface Point { x: number; y: number }
const layout = { w: 100, h: 140, gap: 12, left: 0, top: 0, columnTop: 0, width: 0, height: 0, wasteFan: 28, up: 40, down: 16 };

function measure() {
  const W = board.clientWidth;
  const H = board.clientHeight;
  const compact = W < 640;
  const pad = compact ? 6 : 20;
  const gap = compact ? 4 : Math.min(20, W * 0.016);
  const top = compact ? 6 : Math.min(14, H * 0.02);
  const ratio = compact ? 1.45 : 1.4;
  const w = Math.floor(Math.min((W - pad * 2 - gap * 6) / 7, H / (H < 420 ? 4.2 : 3.7) / ratio, 138));
  const h = Math.round(w * ratio);
  Object.assign(layout, {
    w, h, gap, top,
    left: (W - (w * 7 + gap * 6)) / 2,
    columnTop: top + h + (compact ? 16 : Math.min(26, H * 0.035)),
    width: W,
    height: H,
    wasteFan: w * (compact ? 0.44 : 0.32),
    up: h * (compact ? 0.4 : 0.27),
    down: h * (compact ? 0.16 : 0.115),
  });
  board.style.setProperty('--w', `${w}px`);
  board.style.setProperty('--h', `${h}px`);
  board.style.setProperty('--rank', compact ? '0.4' : '0.27');
  board.style.setProperty('--pip', compact ? '0.29' : '0.2');
}

function pilePoint(pile: number): Point {
  if (isTableau(pile)) return { x: layout.left + pile * (layout.w + layout.gap), y: layout.columnTop };
  const column = pile === STOCK ? 0 : pile === WASTE ? 1 : pile - FOUNDATION + 3;
  return { x: layout.left + column * (layout.w + layout.gap), y: layout.top };
}

/** Squeezes long columns so they always fit on screen. */
function columnFan(s: State, pile: number) {
  const down = s.down[pile];
  const up = Math.max(0, s.piles[pile].length - 1 - down);
  const room = layout.height - layout.columnTop - layout.h - 8;
// Face-up ranks matter most, so hidden cards give up their space first.
  const spare = room - up * Math.min(layout.up, layout.h * 0.22);
  const hidden = down ? Math.max(2, Math.min(layout.down, spare / down)) : 0;
  return { down: hidden, up: Math.min(layout.up, up ? (room - hidden * down) / up : layout.up) };
}

function cardPoint(s: State, pile: number, index: number): Point {
  const p = pilePoint(pile);
  if (isTableau(pile)) {
    const fan = columnFan(s, pile);
    const down = Math.min(index, s.down[pile]);
    p.y += down * fan.down + (index - down) * fan.up;
  } else if (pile === WASTE) {
    p.x += Math.max(0, index - (s.piles[WASTE].length - s.fan)) * layout.wasteFan;
  }
  return p;
}

// ---------------------------------------------------------------- Rendering

const positions: Point[] = cards.map(() => ({ x: 0, y: 0 }));
const order: number[] = Array(52).fill(0);
const raisedUntil: number[] = Array(52).fill(0);
let selection: { pile: number; index: number } | null = null;

const place = (card: number, x: number, y: number) => {
  cards[card].style.transform = `translate3d(${x}px, ${y}px, 0)`;
};

/** Cards in flight sit above everything else until they land. */
function applyDepth() {
  const now = performance.now();
  cards.forEach((el, card) => (el.style.zIndex = String(order[card] + (now < raisedUntil[card] ? 1000 : 1))));
}

function locate(card: number): { pile: number; index: number } {
  const pile = game.state.piles.findIndex((p) => p.includes(card));
  return { pile, index: game.state.piles[pile].indexOf(card) };
}

function render() {
  const s = game.state;
  const now = performance.now();
  const targetPiles = new Set(selection ? targets(s, selection.pile, selection.index) : []);

  s.piles.forEach((pile, p) => {
    const at = pilePoint(p);
    slots[p].style.transform = `translate(${at.x}px, ${at.y}px)`;
    slots[p].classList.toggle('target', targetPiles.has(p) && pile.length === 0);
    const visible = p === WASTE ? Math.max(1, s.fan) + 1 : 2;

    pile.forEach((card, i) => {
      const el = cards[card];
      const top = i === pile.length - 1;
      const up = isTableau(p) ? i >= s.down[p] : p !== STOCK;
      const { x, y } = cardPoint(s, p, i);
      order[card] = p * 20 + i;
      if (positions[card].x !== x || positions[card].y !== y) raisedUntil[card] = now + MOVE_MS;
      positions[card] = { x, y };
      place(card, x, y);

      const buried = !isTableau(p) && i < pile.length - visible;
      el.classList.toggle('up', up);
      el.classList.toggle('draw', p === STOCK && top);
      el.classList.toggle('buried', buried);
      el.classList.toggle('flat', !isTableau(p) && !top && !(p === WASTE && i > pile.length - s.fan));
      el.classList.toggle('selected', selection?.pile === p && i >= selection.index);
      el.classList.toggle('target', top && targetPiles.has(p));
      const reachable = up && !buried && canPick(s, p, i);
      el.tabIndex = reachable ? 0 : -1;
      el.ariaHidden = reachable ? null : 'true';
      el.ariaLabel = up ? cardName(card) : t('faceDown');
    });
  });
  applyDepth();
  setTimeout(applyDepth, MOVE_MS + 20);

  const stockSlot = slots[STOCK];
  const icon = canRecycle(s) || !s.piles[WASTE].length ? RECYCLE_ICON : BLOCKED_ICON;
  stockSlot.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
  stockSlot.ariaLabel = s.piles[STOCK].length
    ? stockText(s.piles[STOCK].length)
    : canRecycle(s) ? t('stockRecycle') : t('stockDone');
  renderChrome();
}

function renderChrome() {
  const s = game.state;
  $('time').textContent = formatTime(game.elapsed);
  $('moves').textContent = String(s.moves);
  $('score-box').hidden = s.scoring === 'none';
  $('score').textContent = formatScore(s);
  $<HTMLButtonElement>('undo').disabled = game.history.length === 0;
  $<HTMLButtonElement>('restart').disabled = !game.touched;
  $('auto').hidden = autoRunning || !autoCompletePlan(s);
}

function formatTime(ms: number) {
  const total = Math.floor(ms / 1000);
  const [h, m, sec] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, String(total % 60).padStart(2, '0')];
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
const formatScore = (s: State) =>
  s.scoring === 'vegas' ? money(s.score) : String(s.score);

/** Gathers the deck at the stock, then deals it out row by row. */
function animateDeal() {
  cancelDrag();
  selection = null;
  board.classList.add('no-motion');
  const from = pilePoint(STOCK);
  cards.forEach((el, card) => {
    place(card, from.x, from.y);
    el.classList.remove('up', 'buried');
  });
  void board.offsetWidth;
  board.classList.remove('no-motion');

  let last = 0;
  if (!reducedMotion.matches) {
    let n = 0;
    for (let row = 0; row < 7; row++) {
      for (let col = row; col < 7; col++) {
        last = n++ * 18;
        cards[game.state.piles[col][row]].style.setProperty('--delay', `${last}ms`);
      }
    }
  }
  render();
  setTimeout(() => cards.forEach((el) => el.style.removeProperty('--delay')), last + 20);
  sound.deal();
}

// ---------------------------------------------------------------- Playing

function commit(next: State) {
  game.history.push(game.state);
  game.state = next;
  game.touched = true;
  selection = null;
  if (isWon(next)) finish();
  render();
  save('game', game);
}

function play(move: Move) {
  const card = game.state.piles[move.from][move.index];
  const flips = isTableau(move.from) && move.index > 0 && move.index === game.state.down[move.from];
  commit(applyMove(game.state, move));
  if (isFoundation(move.to)) sound.foundation(rankOf(card));
  else sound.snap();
  if (flips) setTimeout(sound.flip, 90);
}

function draw() {
  if (!canDraw(game.state)) return sound.deny();
  const recycling = game.state.piles[STOCK].length === 0;
  commit(drawStock(game.state));
  if (recycling) sound.slide();
  else sound.flip();
}

function undo() {
  cancelDrag();
  stopAuto();
  const previous = game.history.pop();
  if (!previous) return;
  game.state = previous;
  selection = null;
  sound.slide();
  render();
  save('game', game);
}

function finish() {
  stopAuto();
  game.history = [];
  const record = !game.recorded && (stats.best === null || game.elapsed < stats.best);
  if (!game.recorded) {
    stats.wins++;
    if (record) stats.best = game.elapsed;
    save('stats', stats);
  }
  game.recorded = true;
  const { state, elapsed } = game;
  const score = state.scoring === 'none' ? null : formatScore(state);
  $('win-text').textContent = winSummary(formatTime(elapsed), state.moves, score) + (record ? ` ${t('newBest')}` : '');
  setTimeout(() => {
    if (!isWon(game.state) || document.querySelector('dialog[open]')) return;
    sound.win();
    openDialog('win-dialog', (result) => {
      if (result === 'new') newGame();
      if (result === 'replay') restart();
    });
  }, 650);
}

function start(next: Game) {
  stopAuto();
  game = next;
  save('game', game);
  animateDeal();
}

function newGame() {
  if (game.touched && !game.recorded) {
    stats.losses++;
    save('stats', stats);
  }
  start(freshGame(shuffledDeck()));
}

/** Same cards, same rules, clean slate. The deal still counts only once in the stats. */
function restart() {
  const { deck, state, touched, recorded } = game;
  start({ ...freshGame(deck), state: deal(deck, state.draw, state.scoring), touched, recorded });
}

function askNewGame() {
  if (!game.touched || game.recorded) return newGame();
  confirmThen(t('newTitle'), t('newText'), t('newGame'), newGame);
}

function askRestart() {
  if (!game.touched) return;
  if (!game.history.length) return restart();
  confirmThen(t('restartTitle'), t('restartText'), t('restart'), restart);
}

// ---------------------------------------------------------------- Auto-complete

let autoRunning = false;
let autoTimer = 0;

function stopAuto() {
  clearTimeout(autoTimer);
  autoRunning = false;
}

function autoComplete() {
  const plan = autoCompletePlan(game.state);
  if (!plan || autoRunning) return;
  cancelDrag();
  autoRunning = true;
  const next = (i: number) => {
    const step: Step = plan[i];
    if (step === 'draw') {
      commit(applyStep(game.state, step));
      sound.flip();
    } else play(step);
    if (autoRunning && i + 1 < plan.length) autoTimer = setTimeout(next, step === 'draw' ? 60 : 95, i + 1);
  };
  next(0);
}

// ---------------------------------------------------------------- Tap and drag

interface Press {
  id: number;
  start: Point;
  /** What was under the pointer: a card, or an empty slot's pile. */
  card: number | null;
  pile: number;
  index: number;
  drag: number[] | null;
}
let press: Press | null = null;
let lastTap = { time: 0, x: 0, y: 0, card: null as number | null, moved: false };
const DOUBLE_MS = 380;

board.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || autoRunning || press) return;
  const el = (e.target as Element).closest<HTMLElement>('.card, .slot');
  if (!el) {
    if (selection) {
      selection = null;
      render();
    }
    return;
  }
  const card = el.dataset.card === undefined ? null : Number(el.dataset.card);
  const { pile, index } = card === null ? { pile: Number(el.dataset.pile), index: -1 } : locate(card);
  press = { id: e.pointerId, start: { x: e.clientX, y: e.clientY }, card, pile, index, drag: null };
  board.setPointerCapture(e.pointerId);
});

board.addEventListener('pointermove', (e) => {
  if (!press || e.pointerId !== press.id) return;
  const dx = e.clientX - press.start.x;
  const dy = e.clientY - press.start.y;
  if (!press.drag) {
    if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 5 : 9)) return;
    if (press.card === null || !canPick(game.state, press.pile, press.index)) return;
    if (selection) {
      selection = null;
      render();
    }
    press.drag = game.state.piles[press.pile].slice(press.index);
    press.drag.forEach((card, i) => {
      cards[card].classList.add('dragging');
      cards[card].style.zIndex = String(2000 + i);
    });
    sound.slide();
  }
  for (const card of press.drag) place(card, positions[card].x + dx, positions[card].y + dy);
  markDrop(dropTarget(dx, dy));
});

/** The legal pile that the dragged card overlaps the most. */
function dropTarget(dx: number, dy: number): number | null {
  if (!press?.drag) return null;
  const { w, h } = layout;
  const x = positions[press.drag[0]].x + dx;
  const y = positions[press.drag[0]].y + dy;
  let best: number | null = null;
  let bestArea = w * h * 0.06;
  for (const to of targets(game.state, press.pile, press.index)) {
    const p = pilePoint(to);
    const top = p.y;
    const bottom = isTableau(to) && game.state.piles[to].length
      ? cardPoint(game.state, to, game.state.piles[to].length - 1).y + h + layout.up
      : p.y + h;
    const area = Math.max(0, Math.min(x + w, p.x + w) - Math.max(x, p.x)) * Math.max(0, Math.min(y + h, bottom) - Math.max(y, top));
    if (area > bestArea) {
      bestArea = area;
      best = to;
    }
  }
  return best;
}

function markDrop(pile: number | null) {
  board.querySelectorAll('.target').forEach((el) => el.classList.remove('target'));
  if (pile === null) return;
  const top = game.state.piles[pile].at(-1);
  (top === undefined ? slots[pile] : cards[top]).classList.add('target');
}

function releaseDrag(drag: number[]) {
  drag.forEach((card) => {
    cards[card].classList.remove('dragging');
    raisedUntil[card] = performance.now() + MOVE_MS;
  });
  markDrop(null);
}

function cancelDrag() {
  const drag = press?.drag;
  press = null;
  if (drag) {
    releaseDrag(drag);
    render();
  }
}

board.addEventListener('pointerup', (e) => {
  if (!press || e.pointerId !== press.id) return;
  const { start: from, card, pile, index, drag } = press;
  if (!drag) {
    press = null;
    const moved = Math.hypot(e.clientX - from.x, e.clientY - from.y);
    if (moved < 24) tap(card, pile, index, e.clientX, e.clientY);
    return;
  }
  const to = dropTarget(e.clientX - from.x, e.clientY - from.y);
  press = null;
  releaseDrag(drag);
  if (to !== null) play({ from: pile, index, to });
  else {
    render();
    sound.slide();
  }
});
board.addEventListener('pointercancel', cancelDrag);
// Pointer play should not leave keyboard focus behind on a card or button.
board.addEventListener('mousedown', (e) => {
  e.preventDefault();
  (document.activeElement as HTMLElement | null)?.blur();
});
board.addEventListener('contextmenu', (e) => e.preventDefault());

function tap(card: number | null, pile: number, index: number, x: number, y: number) {
  const now = performance.now();
  const quick = now - lastTap.time < DOUBLE_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < 24;
  const isDouble = quick && card !== null && lastTap.card === card;
  // The first half of a double tap may already have moved a card away from under the pointer.
  const isEcho = quick && lastTap.moved && !isDouble;
  const before = game.state;
  if (!(isEcho && pile !== STOCK)) {
    if (isDouble && pile !== STOCK) {
      if (!sendToFoundation(card, pile, index) && !lastTap.moved) activate(card, pile, index);
    } else activate(card, pile, index);
  }
  lastTap = { time: now, x, y, card, moved: game.state !== before && pile !== STOCK };
}

function sendToFoundation(card: number, pile: number, index: number): boolean {
  const move = { from: pile, index, to: FOUNDATION + suitOf(card) };
  if (!canMove(game.state, move)) return false;
  play(move);
  return true;
}

/** A single tap or key press on a card or empty pile. */
function activate(card: number | null, pile: number, index: number) {
  if (selection) {
    const move = { from: selection.pile, index: selection.index, to: pile };
    if (canMove(game.state, move)) return play(move);
    const same = selection.pile === pile && selection.index === index;
    selection = null;
    if (same) return render();
  }
  if (pile === STOCK) return draw();
  if (card === null || !canPick(game.state, pile, index)) return render();

  const options = usefulTargets(game.state, pile, index);
  // Taking cards back off a foundation is never automatic.
  if (options.length === 1 && !isFoundation(pile)) return play({ from: pile, index, to: options[0] });
  if (options.length) {
    selection = { pile, index };
    $('live').textContent = selectedText(card);
    return render();
  }
  render();
  sound.deny();
  const el = cards[card];
  el.classList.remove('deny');
  void el.offsetWidth;
  el.classList.add('deny');
}

// ---------------------------------------------------------------- Dialogs and settings

function openDialog(id: string, onClose?: (result: string) => void) {
  const dialog = $<HTMLDialogElement>(id);
  if (document.querySelector('dialog[open]')) return;
  cancelDrag();
  dialog.returnValue = '';
  dialog.addEventListener('close', () => onClose?.(dialog.returnValue), { once: true });
  dialog.showModal();
}
document.querySelectorAll('dialog').forEach((dialog) =>
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  }),
);

function confirmThen(title: string, text: string, action: string, run: () => void) {
  $('confirm-title').textContent = title;
  $('confirm-text').textContent = text;
  $('confirm-ok').textContent = action;
  openDialog('confirm-dialog', (result) => result === 'ok' && run());
}

function applySettings() {
  document.documentElement.dataset.theme = settings.theme;
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = THEME_COLORS[settings.theme];
  setLang(settings.lang);
  setMuted(settings.muted);
  $('mute').setAttribute('aria-pressed', String(!settings.muted));
}

const settingsForm = $('settings-dialog').querySelector('form')!;

function showSettingsState() {
  for (const name of ['draw', 'scoring', 'theme', 'lang'] as const) {
    settingsForm.querySelector<HTMLInputElement>(`[name=${name}][value="${settings[name]}"]`)!.checked = true;
  }
  const { draw: activeDraw, scoring } = game.state;
  $('pending').hidden = settings.draw === activeDraw && settings.scoring === scoring;
  $('vegas-hint').hidden = settings.scoring !== 'vegas';
  const played = stats.wins + stats.losses;
  $('wins').textContent = String(stats.wins);
  $('losses').textContent = String(stats.losses);
  $('rate').textContent = played ? percent(Math.round((stats.wins / played) * 100)) : '–';
  $('best').textContent = stats.best === null ? '–' : formatTime(stats.best);
}

settingsForm.addEventListener('change', () => {
  const data = new FormData(settingsForm);
  settings.draw = Number(data.get('draw')) as typeof settings.draw;
  settings.scoring = data.get('scoring') as typeof settings.scoring;
  settings.theme = data.get('theme') as typeof settings.theme;
  settings.lang = data.get('lang') as typeof settings.lang;
  save('settings', settings);
  applySettings();
  // Nothing played yet, so the current deal can switch rules on the spot.
  if (!game.touched) {
    game = freshGame(game.deck);
    save('game', game);
  }
  render();
  showSettingsState();
});

function openSettings() {
  showSettingsState();
  openDialog('settings-dialog');
}

function toggleMute() {
  settings.muted = !settings.muted;
  save('settings', settings);
  applySettings();
  sound.snap();
}

$('reset-scores').addEventListener('click', () => {
  if (!confirm(t('resetConfirm'))) return;
  Object.assign(stats, { wins: 0, losses: 0, best: null });
  save('stats', stats);
  showSettingsState();
});
$('undo').addEventListener('click', undo);
$('restart').addEventListener('click', askRestart);
$('new').addEventListener('click', askNewGame);
$('settings').addEventListener('click', openSettings);
$('mute').addEventListener('click', toggleMute);
$('auto').addEventListener('click', autoComplete);

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.altKey) return;
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === 'z') {
    e.preventDefault();
    return undo();
  }
  if (e.ctrlKey || e.metaKey) return;
  const focused = document.activeElement as HTMLElement;
  if (key === 'enter' || key === ' ') {
    if (focused.tagName === 'BUTTON') return;
    e.preventDefault();
    if (autoRunning || press) return;
    if (focused.dataset.card !== undefined) {
      const card = Number(focused.dataset.card);
      const { pile, index } = locate(card);
      activate(card, pile, index);
    } else if (key === ' ' || focused === slots[STOCK]) draw();
    return;
  }
  if (e.repeat && key !== 'u') return;
  if (key === 'escape' && selection) {
    selection = null;
    render();
  }
  if (key === 'u') undo();
  if (key === 'r') askRestart();
  if (key === 'n') askNewGame();
  if (key === 'm') toggleMute();
  if (key === 's') openSettings();
});

// ---------------------------------------------------------------- Clock and startup

let lastTick = performance.now();
let sinceSave = 0;
setInterval(() => {
  const now = performance.now();
  const delta = now - lastTick;
  lastTick = now;
  // The clock runs once you have moved, and rests while the tab is hidden or a dialog is open.
  const running = game.state.moves > 0 && !isWon(game.state);
  if (!running || document.hidden || delta > 2000 || document.querySelector('dialog[open]')) return;
  game.elapsed += delta;
  $('time').textContent = formatTime(game.elapsed);
  sinceSave += delta;
  if (sinceSave > 5000) {
    sinceSave = 0;
    save('game', game);
  }
}, 250);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelDrag();
    save('game', game);
  }
});

new ResizeObserver(() => {
  if (board.clientWidth === layout.width && board.clientHeight === layout.height) return;
  cancelDrag();
  measure();
  board.classList.add('no-motion');
  render();
  void board.offsetWidth;
  board.classList.remove('no-motion');
}).observe(board);

applySettings();
measure();
if (game.touched) {
  board.classList.add('no-motion');
  render();
  void board.offsetWidth;
  board.classList.remove('no-motion');
} else animateDeal();

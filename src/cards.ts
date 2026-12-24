import { isRed, rankOf, suitOf } from './engine.ts';

const SUIT_NAMES = ['spades', 'hearts', 'clubs', 'diamonds'];
const RANK_NAMES = [
  'Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King',
];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const SUIT_PATHS = [
  'M12 2C7 7 2.5 10 2.5 14.2c0 2.7 2 4.6 4.5 4.6 1.6 0 3-.8 3.9-2-.2 2.2-1 3.9-2.4 5.2h7c-1.4-1.3-2.2-3-2.4-5.2.9 1.2 2.3 2 3.9 2 2.5 0 4.5-1.9 4.5-4.6C21.5 10 17 7 12 2Z',
  'M12 21.5C5 16 2 12.3 2 8.4 2 5.2 4.3 3 7.1 3 9 3 10.9 4 12 5.8 13.1 4 15 3 16.9 3 19.7 3 22 5.2 22 8.4c0 3.9-3 7.6-10 13.1Z',
  'M12 2a4.6 4.6 0 0 0-3.9 7.1A4.7 4.7 0 1 0 10.9 16.4c-.2 2.2-1 4.2-2.4 5.6h7c-1.4-1.4-2.2-3.4-2.4-5.6A4.7 4.7 0 1 0 15.9 9.1 4.6 4.6 0 0 0 12 2Z',
  'M12 1.5C14 5.5 16.8 9 20 12c-3.2 3-6 6.5-8 10.5C10 18.5 7.2 15 4 12c3.2-3 6-6.5 8-10.5Z',
];

/** Small headpieces that tell the court cards apart at a glance. */
const COURT_PATHS: Record<number, string> = {
  11: 'M6 22v-9l12 4 6-13 6 13 12-4v9ZM6 25h36v4H6Z',
  12: 'M8 22 4 9l11 6 9-11 9 11 11-6-4 13ZM8 25h32v4H8ZM4 3.5a2.5 2.5 0 1 0 .01 0ZM44 3.5a2.5 2.5 0 1 0 .01 0Z',
  13: 'M7 22 4 7l10 7V3l10 8 10-8v11l10-7-3 15ZM7 25h34v4H7Z',
};

export const suitSvg = (suit: number, className = '') =>
  `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true"><path d="${SUIT_PATHS[suit]}"/></svg>`;

export const cardName = (card: number) => `${RANK_NAMES[rankOf(card) - 1]} of ${SUIT_NAMES[suitOf(card)]}`;

export function createCard(card: number): HTMLElement {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.card = String(card);
  el.setAttribute('role', 'button');
  const court = COURT_PATHS[rank]
    ? `<svg class="crown" viewBox="0 0 48 30" aria-hidden="true"><path d="${COURT_PATHS[rank]}"/></svg>`
    : '';
  el.innerHTML = `<div class="inner">
    <div class="face ${isRed(card) ? 'red' : 'dark'}${court ? ' court' : ''}${rank === 1 ? ' ace' : ''}">
      <b>${RANKS[rank - 1]}</b>${suitSvg(suit, 'pip')}
      <div class="art">${court}${suitSvg(suit, 'suit')}</div>
    </div>
    <div class="back"></div>
  </div>`;
  return el;
}

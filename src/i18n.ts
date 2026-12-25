import { rankOf, suitOf } from './engine.ts';

export type Lang = 'en' | 'fi';

const en = {
  description: 'A clean, tactile Klondike Solitaire for desktop and mobile.',
  shortTitle: 'Solitaire',
  time: 'Time',
  moves: 'Moves',
  score: 'Score',
  controls: 'Game controls',
  board: 'Solitaire board',
  undo: 'Undo',
  restart: 'Restart',
  newGame: 'New game',
  sound: 'Sound',
  settings: 'Settings',
  autoComplete: 'Auto-complete',
  draw: 'Draw',
  draw1: 'Draw 1',
  draw3: 'Draw 3',
  scoring: 'Scoring',
  scoringOff: 'Off',
  scoringStandard: 'Standard',
  scoringVegas: 'Vegas',
  vegasHint: 'Vegas costs $52 a deal, pays $5 per foundation card, and limits passes through the stock.',
  pending: 'Draw and scoring changes start with your next deal.',
  table: 'Table',
  slate: 'Slate',
  emerald: 'Emerald',
  black: 'Black',
  language: 'Language',
  record: 'Your record',
  won: 'Won',
  lost: 'Lost',
  winRate: 'Win rate',
  bestTime: 'Best time',
  resetScores: 'Reset scores',
  resetConfirm: 'Reset wins, losses and best time?',
  done: 'Done',
  keepPlaying: 'Keep playing',
  newTitle: 'Start a new game?',
  newText: 'The current game will count as a loss.',
  restartTitle: 'Restart this deal?',
  restartText: 'You keep the same cards, but your moves and time are cleared.',
  youWon: 'You won',
  replay: 'Replay deal',
  newBest: 'Your best time so far.',
  faceDown: 'Face-down card',
  stockRecycle: 'Stock empty. Turn the waste over.',
  stockDone: 'Stock finished',
};

export type Key = keyof typeof en;

const fi: Record<Key, string> = {
  description: 'Selkeä ja sujuva Klondike-pasianssi tietokoneelle ja puhelimelle.',
  shortTitle: 'Pasianssi',
  time: 'Aika',
  moves: 'Siirrot',
  score: 'Pisteet',
  controls: 'Pelin toiminnot',
  board: 'Pasianssipöytä',
  undo: 'Kumoa',
  restart: 'Aloita alusta',
  newGame: 'Uusi peli',
  sound: 'Ääni',
  settings: 'Asetukset',
  autoComplete: 'Pelaa loppuun',
  draw: 'Nosto pakasta',
  draw1: '1 kortti',
  draw3: '3 korttia',
  scoring: 'Pisteytys',
  scoringOff: 'Ei käytössä',
  scoringStandard: 'Perinteinen',
  scoringVegas: 'Vegas',
  vegasHint: 'Vegas-jako maksaa 52 $, jokainen peruspinoon viety kortti tuottaa 5 $ ja pakan läpikäyntien määrä on rajattu.',
  pending: 'Noston ja pisteytyksen muutokset tulevat voimaan seuraavassa jaossa.',
  table: 'Pöytä',
  slate: 'Liuske',
  emerald: 'Smaragdi',
  black: 'Musta',
  language: 'Kieli',
  record: 'Omat tilastot',
  won: 'Voitot',
  lost: 'Tappiot',
  winRate: 'Voitto-%',
  bestTime: 'Paras aika',
  resetScores: 'Nollaa tulokset',
  resetConfirm: 'Nollataanko voitot, häviöt ja paras aika?',
  done: 'Valmis',
  keepPlaying: 'Jatka peliä',
  newTitle: 'Aloitetaanko uusi peli?',
  newText: 'Nykyinen peli lasketaan tappioksi.',
  restartTitle: 'Aloitetaanko jako alusta?',
  restartText: 'Kortit pysyvät samoina, mutta siirrot ja aika nollataan.',
  youWon: 'Voitit pelin',
  replay: 'Pelaa uudelleen',
  newBest: 'Tämä on paras aikasi tähän mennessä.',
  faceDown: 'Kuvapuoli alaspäin oleva kortti',
  stockRecycle: 'Pakka on tyhjä. Käännä avopakka.',
  stockDone: 'Pakka on käyty läpi',
};

const strings = { en, fi };
let lang: Lang = 'en';

export const t = (key: Key) => strings[lang][key];

export const browserLang = (): Lang => (navigator.language.toLowerCase().startsWith('fi') ? 'fi' : 'en');

/** Switches language and fills in every element marked with data-t or data-t-label. */
export function setLang(next: Lang) {
  lang = next;
  document.documentElement.lang = next;
  document.querySelector<HTMLMetaElement>('meta[name=description]')!.content = t('description');
  document.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t as Key)));
  document.querySelectorAll<HTMLElement>('[data-t-label]').forEach((el) => {
    const label = t(el.dataset.tLabel as Key);
    el.ariaLabel = label;
    if (el.dataset.key) el.title = `${label} (${el.dataset.key})`;
  });
  document.querySelector<HTMLElement>('h1')!.dataset.short = t('shortTitle');
}

const EN_SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const EN_RANKS = [
  'Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King',
];
const FI_SUITS = ['Pata', 'Hertta', 'Risti', 'Ruutu'];
const FI_RANKS = [
  'ässä', 'kakkonen', 'kolmonen', 'nelonen', 'viitonen', 'kuutonen', 'seiska', 'kasi', 'ysi',
  'kymppi', 'jätkä', 'rouva', 'kuningas',
];

export function cardName(card: number): string {
  const rank = rankOf(card) - 1;
  const suit = suitOf(card);
  return lang === 'fi' ? `${FI_SUITS[suit]}${FI_RANKS[rank]}` : `${EN_RANKS[rank]} of ${EN_SUITS[suit]}`;
}

export const selectedText = (card: number) =>
  lang === 'fi'
    ? `${cardName(card)} valittu. Valitse, mihin siirrät sen.`
    : `${cardName(card)} selected. Choose where to move it.`;

export const stockText = (count: number) =>
  lang === 'fi' ? `Pakka, kortteja ${count}. Nosta.` : `Stock, ${count} cards. Draw.`;

export function money(amount: number): string {
  const sign = amount < 0 ? '−' : '';
  return lang === 'fi' ? `${sign}${Math.abs(amount)}\u00a0$` : `${sign}$${Math.abs(amount)}`;
}

export const percent = (value: number) => (lang === 'fi' ? `${value}\u00a0%` : `${value}%`);

export function winSummary(time: string, moves: number, score: string | null): string {
  if (lang === 'fi') return `Aika ${time}, siirtoja ${moves}${score === null ? '' : `, pisteet ${score}`}.`;
  return `${time} on the clock, ${moves} moves${score === null ? '' : `, score ${score}`}.`;
}

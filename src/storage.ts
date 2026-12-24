import { isValidState, type DrawCount, type Scoring, type State } from './engine.ts';
import { browserLang, type Lang } from './i18n.ts';

export type Theme = 'slate' | 'emerald' | 'black';

export interface Settings {
  draw: DrawCount;
  scoring: Scoring;
  theme: Theme;
  muted: boolean;
  lang: Lang;
}

export interface Stats {
  wins: number;
  losses: number;
  /** Fastest win in milliseconds. */
  best: number | null;
}

export interface Game {
  deck: number[];
  state: State;
  history: State[];
  elapsed: number;
  /** True once any move has been made on this deal, so abandoning it counts as a loss. */
  touched: boolean;
  /** True once this deal's result is in the stats, so replays do not count twice. */
  recorded: boolean;
}

const PREFIX = 'minimal-solitaire:';

function load(key: string): any {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null');
  } catch {
    return null;
  }
}

export function save(key: 'game' | 'settings' | 'stats', value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked; the game still works without it.
  }
}

const oneOf = <T>(value: unknown, options: T[]): T =>
  options.includes(value as T) ? (value as T) : options[0];

export function loadSettings(): Settings {
  const s = load('settings');
  return {
    draw: oneOf<DrawCount>(s?.draw, [1, 3]),
    scoring: oneOf<Scoring>(s?.scoring, ['standard', 'none', 'vegas']),
    theme: oneOf<Theme>(s?.theme, ['slate', 'emerald', 'black']),
    muted: s?.muted === true,
    lang: s?.lang === 'en' || s?.lang === 'fi' ? s.lang : browserLang(),
  };
}

const count = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);

export function loadStats(): Stats {
  const s = load('stats');
  return { wins: count(s?.wins), losses: count(s?.losses), best: s?.best > 0 ? Number(s.best) : null };
}

export function loadGame(): Game | null {
  const g = load('game');
  if (!isValidState(g?.state) || !Array.isArray(g.deck) || new Set(g.deck).size !== 52) return null;
  return {
    deck: g.deck,
    state: g.state,
    history: Array.isArray(g.history) && g.history.every(isValidState) ? g.history : [],
    elapsed: count(Math.round(g.elapsed)),
    touched: g.touched === true,
    recorded: g.recorded === true,
  };
}

export type Settings = {
  board: "quick" | "normal";
  missions: boolean;
  pairs: boolean;
  duels: boolean;
};
export type Participant = {
  id: string;
  name: string;
  bot?: boolean;
  hard?: boolean;
  avatar_index?: number;
  avatar_url?: string | null;
};
export type Action = { index: number };
export type Pawn = {
  id: string;
  name: string;
  members: string[];
  state: string;
  gear: string[];
  hp: number;
  pv: number;
  food: number;
  track: string;
  i: number;
  roles: number[];
  meds: number[];
  done: number[];
  fx: string[];
  infection: number;
  strong?: boolean;
  shield?: boolean;
  biteShield?: boolean;
  used: number[];
  order?: number;
  city?: boolean;
  outside?: boolean;
  wake?: number;
};
export type Option = Action & { label: string; info: string; group: string };
type Shared = {
  id: string;
  ids: string[];
  settings: Settings;
  turn: number;
  seq: number;
  day: number;
  people: Pawn[];
  phase: "playing" | "finished";
  winner?: string;
  winners: string[];
  placement: string[];
  weather?: { name: string; days: number };
  log: { day: number; name: string; text: string }[];
  roll: number | null;
  tasks: {
    type: string;
    name?: string;
    hp?: number;
    attack?: number;
    label?: string;
    rival?: string;
    truce?: string;
    boss?: boolean;
  }[];
  moved: boolean;
  paused: boolean;
  traps: { pos: string; kind: number }[];
};
export type Game = Shared & { at: number };
export type View = Shared & { actor: string | null; options: Option[] };
export const roles: [string, string][],
  missions: [string, string][],
  events: Record<string, string>,
  effects: Record<string, string>,
  tiles: Record<string, [string, string]>,
  paths: Record<string, string>,
  boards: Record<Settings["board"], Record<string, string[]>>,
  items: Record<string, { info: string; level: number; category: number }>,
  categories: string[];
export function defaultSettings(): Settings;
export function normalizeSettings(s: Settings): Settings;
export function maxLife(p: Pawn): number;
export function currentPlayer(g: Game): string | null;
export function restoreTiming(g: Game, players: Participant[]): Game;
export function newGame(players: Participant[], settings: Settings): Game;
export function actGame(g: Game, id: string, a: Action): Game;
export function tickGame(g: Game, players: Participant[]): Game;
export function viewGame(g: Game, id: string): View;

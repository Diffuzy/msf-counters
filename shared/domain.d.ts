/** Stable data contracts. IDs do not depend on translated/display names. */
export type HeroId = string;
export interface Hero {
  id: HeroId;
  name: string;
  uk: string;
  aliases?: string[];
  image: string | null;
}
export interface TeamPreset {
  id: string;
  name: string;
  heroes: Array<HeroId | null>;
}
export type SquadSlot =
  | { kind: "hero"; heroId: HeroId }
  | { kind: "free" }
  | { kind: "unknown" };
export interface RevisionRef {
  id: string;
  revision: number;
}
export interface RoomPack {
  instruction?: {text: string; sourceName?: string; sourceUrl?: string; difficulty?: string};
  id: string;
  number: number;
  heroes: Array<HeroId | null>;
  packName: string;
  power: number | null;
  notes: string;
  result: "untested" | "win" | "loss";
}
export interface BlockVariant {
  /** Overrides the default tower difficulty for this strategy, e.g. an Omega guide. */
  difficulty?: string;
  id: string;
  name: string;
  revision?: number;
  floors: RoomPack[];
  towerId?: string;
  blockId?: string;
  basedOn?: RevisionRef;
  updatedAt?: string;
  needsReview?: boolean;
}
export interface ResetBlock {
  id: string;
  start: number;
  size: number;
  revision: number;
  routes?: BlockVariant[];
  towerId?: string;
  legacy?: boolean;
}
export interface Tower {
  id: string;
  eventId?: string;
  editionId?: string;
  name: string;
  difficulty: string;
  blocks?: ResetBlock[];
}
export interface TowerEvent {
  id: string;
  name: string;
  editions: Array<{ id: string; name: string; towerIds: string[] }>;
}
export interface LocalTowerData {
  version: 3;
  customTowers: Tower[];
  customBlocks: ResetBlock[];
  routes: BlockVariant[];
  selectedRoutes: Record<string, string>;
  selectedBlocks: Record<string, string>;
  /** Private verification markers keyed by tower, block, variant, room, heroes and power. */
  verifications?: Record<string, true>;
}
export interface WarCounter {
  id: string;
  revision: number;
  name: string;
  heroes: Array<HeroId | null>;
  slotLabels?: Record<string, string>;
  selection?: { kind: "pool"; heroIds: HeroId[]; choose: number | null };
  power: string;
  barracks: string;
  tactic: string;
  state: string;
}
export interface WarDefense {
  id: string;
  revision: number;
  family: string;
  name: string;
  heroes: Array<HeroId | null>;
  counters: WarCounter[];
}
// Legacy war null slots retain slotLabels; they are not silently converted into
// free slots. SquadSlot is the next editor contract, not an invented data fix.

/**
 * Front-matter data (UI-06). Plain JSON-friendly types shared by the build-time parsers
 * (`parse-front-matter.ts`, `parse-credits.ts`), the models and the views. Nothing here touches
 * the DOM, the engine or the file system.
 */

/** A paragraph or a bullet list, as the player reads it. */
export type TextBlock = { kind: 'p'; text: string } | { kind: 'ul'; items: string[] };

/** One How to Play or About page (`#### id` block of docs/missions/front-matter.md). */
export interface FrontPage {
  /** Stable block id (`htp-movement`): the DOM id, the test id and the localisation key. */
  id: string;
  title: string;
  /** `ready` unless the doc says otherwise (`pending` = the feature does not exist yet). */
  status: string;
  text: TextBlock[];
}

export interface ControlRow {
  action: string;
  /** The written default input ("W or Up arrow", "C (hold)"). */
  input: string;
  /** The `keybinds.ts` action id when the row maps to a rebindable action, else null. */
  actionId: string | null;
}

export interface SourceItem {
  title: string;
  /** Every address in the entry (https only; anything else is dropped by the parser). */
  urls: string[];
  usedFor: string;
}

export interface Fact {
  id: string;
  text: string;
}

export interface FrontMatter {
  howToPlay: FrontPage[];
  controls: { rows: ControlRow[]; footer: TextBlock[] };
  about: FrontPage[];
  sources: { title: string; intro: string; items: SourceItem[] };
  notice: { title: string; text: TextBlock[]; buttons: string[] };
  /** `title` is the game's name, the first line of the Credits screen. */
  credits: { title: string; musicClosing: string; history: string };
  facts: Fact[];
}

export interface TableData {
  headers: string[];
  rows: string[][];
  /** The section's intro paragraphs (plain text) from CREDITS.md, when it has any. */
  intro?: string[];
}

/** CREDITS.md, parsed. Tables keep every column; the screen picks which to show. */
export interface CreditsData {
  creator: string;
  libraries: TableData;
  assets: TableData;
  music: TableData;
  /** Per-mission Native sources (ADR 0011 D-25); empty rows hide the section. */
  native: TableData;
  /** How the game's sounds were made (the `Sound effects` section of CREDITS.md). */
  soundEffects: TableData;
}

export interface LicenseEntry {
  id: string;
  /** Library name as the Credits table names it. */
  name: string;
  spdx: string;
  text: string;
}

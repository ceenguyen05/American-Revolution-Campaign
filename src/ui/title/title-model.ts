/**
 * Title screen model (UI-02a). Pure: which menu entries show, and the text of the one panel that
 * is still a stub (Settings, only when the screen is built without its wiring). How to Play, About
 * and Credits are the front-matter screens of src/ui/front (UI-06).
 */
export type TitleEntryId =
  'continue' | 'campaign' | 'settings' | 'how-to-play' | 'about' | 'credits';

export interface TitleEntry {
  id: TitleEntryId;
  label: string;
}

export interface TitleModelInput {
  /** True once the player has a run on record (Continue appears only then). */
  hasProgress: boolean;
}

/** Menu entries in display order. Continue is left out entirely without a save. */
export function titleEntries(input: TitleModelInput): TitleEntry[] {
  const entries: TitleEntry[] = [];
  if (input.hasProgress) entries.push({ id: 'continue', label: 'Continue' });
  entries.push(
    { id: 'campaign', label: 'Campaign' },
    { id: 'settings', label: 'Settings' },
    { id: 'how-to-play', label: 'How to Play' },
    { id: 'about', label: 'About' },
    { id: 'credits', label: 'Credits' },
  );
  return entries;
}

export type InfoPanelId = 'settings';

export interface InfoPanel {
  title: string;
  paragraphs: readonly string[];
}

/** Panel text for the entries that open a plain panel. */
export const INFO_PANELS: Readonly<Record<InfoPanelId, InfoPanel>> = {
  settings: {
    title: 'Settings',
    paragraphs: [
      'Graphics, sound, captions and controls will be set here. Until then the game picks the graphics quality for your machine and plays with its default controls.',
    ],
  },
};

/** Entries that open a front-matter screen (src/ui/front) over the menu. */
export type FrontEntryId = 'how-to-play' | 'about' | 'credits';

export function isInfoPanel(id: TitleEntryId): id is InfoPanelId {
  return id === 'settings';
}

export function isFrontEntry(id: TitleEntryId): id is FrontEntryId {
  return id === 'how-to-play' || id === 'about' || id === 'credits';
}

import type { PickItem } from '@/lib/outfit-data';

/**
 * Sorting pieces: what to do with pieces a child has outgrown (or that nobody wears yet), and with stored pieces that fit
 * someone again. Shared by the server (which builds the prompts) and the sorting panel.
 */
export type SortChoice = 'store' | 'active' | 'donated' | 'sold' | 'later' | 'keep';

export interface SortPiece {
  item: Pick<PickItem, 'id' | 'name' | 'photoUrl' | 'cutout' | 'icon' | 'sizeText' | 'typeName'>;
  tags: string[];
  /** Who it is for, and when: "Georgie · Mar". */
  note?: string;
  /** For grouping the picker: smallest size it fits, its type group, and who it is for. */
  sizeOrder?: number | null;
  sizeLabel?: string;
  groupName?: string;
  who?: string;
}

export interface SortOption { value: SortChoice; label: string; sub: string }

export interface SortQuestion {
  id: string;
  title: string;
  pieces: SortPiece[];
  options: SortOption[];
  initial: SortChoice;
  /** A suggested tag for what is stored from this question: "6-9M · for Georgie". */
  tag?: string;
}

export interface SortPrompt {
  key: string;
  /** sort: pieces in use nobody wears now; unpack: stored pieces that fit someone (now or soon). */
  kind: 'sort' | 'unpack';
  /** The To do row and Settings card. */
  rowTitle: string;
  rowNote: string;
  /** The line above the first question. */
  intro: string;
  questions: SortQuestion[];
  childIds: string[];
}

export interface SortDecision { id: string; choice: SortChoice }

/** What a save changed, so it can be undone: earlier statuses and tags, and snoozes added. */
export interface SortUndo {
  statuses: { id: string; status: string }[];
  tags: { item: string; tags: string[] }[];
  snoozed: { id: string; kind: 'sort' | 'unpack' }[];
}

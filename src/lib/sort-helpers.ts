import type { SortPiece, SortPrompt } from '@/lib/sort-types';

/**
 * A tag for a stored batch, from the sizes of the pieces actually in it (not the whole question): "0-3M · stored",
 * "0-3M, 3-6M · for Georgie", or "0-3M–6-9M · stored" for a wider spread. The part after " · " comes from the question.
 */
export function suggestTag(pieces: readonly SortPiece[], questionTag?: string): string {
  const tail = questionTag?.includes(' · ') ? questionTag.slice(questionTag.indexOf(' · ') + 3) : 'stored';
  const sizes = [...new Map(pieces.filter((p) => p.sizeLabel && p.sizeOrder != null).map((p) => [p.sizeOrder!, p.sizeLabel!])).entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  const head = sizes.length === 0 ? '' : sizes.length <= 2 ? sizes.join(', ') : `${sizes[0]}–${sizes[sizes.length - 1]}`;
  return head ? `${head} · ${tail}` : tail;
}

/** All the unpack prompts as one flow (a question per child or twins): "Unpack from storage" in Closet cleanup. */
export function mergeUnpack(prompts: readonly SortPrompt[]): SortPrompt | null {
  const list = prompts.filter((p) => p.kind === 'unpack');
  if (!list.length) return null;
  if (list.length === 1) return list[0];
  return {
    key: 'unpack',
    kind: 'unpack',
    rowTitle: 'Unpack from storage',
    rowNote: list.map((p) => p.rowNote).join(' · '),
    intro: list.map((p) => p.intro).join(' · '),
    questions: list.flatMap((p) => p.questions.map((q) => ({ ...q, id: `${p.key}:${q.id}` }))),
    childIds: [...new Set(list.flatMap((p) => p.childIds))],
  };
}

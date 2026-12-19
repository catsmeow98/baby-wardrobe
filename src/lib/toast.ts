/**
 * The message bar at the bottom of the screen: one message at a time, gone after a few seconds, with an optional Undo.
 *
 * A message can also hold back a change (a delete) until it is gone: `done` runs when it times out, is replaced by the
 * next message, or the app goes to the background; Undo runs `undo` instead. While it waits, anything on the page
 * marked data-del-id with one of `hide` is hidden, even after moving to another page.
 */
export interface ToastInput {
  text: string;
  undo?: () => void;
  done?: () => void | Promise<void>;
  hide?: string[];
  ms?: number;
}
export interface Toast extends ToastInput { id: number }

type Listener = (t: Toast | null) => void;
let current: Toast | null = null;
/** Ids still hidden after their message went: deleted, or being deleted. Released if the delete fails. */
const held = new Set<string>();
export const heldIds = (): string[] => [...held];
export function release(id: string): void { held.delete(id); emit(); }
let seq = 0;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l(current));

export function subscribeToast(l: Listener): () => void {
  listeners.add(l);
  l(current);
  return () => { listeners.delete(l); };
}

/** Ends the message on screen: its held-back change goes ahead (finish) or is dropped (undo). */
export function endToast(how: 'finish' | 'undo' | 'drop', id?: number): void {
  const t = current;
  if (!t || (id !== undefined && t.id !== id)) return;
  current = null;
  if (how === 'finish') t.hide?.forEach((h) => held.add(h));
  emit();
  if (how === 'undo') t.undo?.();
  else if (how === 'finish') void t.done?.();
}

export function showToast(input: ToastInput): number {
  endToast('finish');
  current = { ...input, id: ++seq };
  emit();
  return current.id;
}

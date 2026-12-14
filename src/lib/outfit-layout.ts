/**
 * Where pieces sit on an outfit board. Positions are fractions of the (square) board: x and y the top-left corner, w the
 * piece's width (pieces are square tiles). A piece with no saved position is laid out by the app.
 */
export interface Placed { id: string; x: number; y: number; w: number }

export const MIN_W = 0.12;
export const MAX_W = 0.9;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keeps a piece on the board: at least a third of it inside, and a sensible size. */
export function keepOnBoard(p: Placed): Placed {
  const w = clamp(p.w, MIN_W, MAX_W);
  return { ...p, w, x: clamp(p.x, -w / 3, 1 - (2 * w) / 3), y: clamp(p.y, -w / 3, 1 - (2 * w) / 3) };
}

/** A tidy layout for n pieces: a loose grid, bigger pieces when there are fewer. */
export function autoLayout(ids: readonly string[]): Placed[] {
  const n = ids.length;
  if (!n) return [];
  const cols = n === 1 ? 1 : n <= 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const cell = 1 / Math.max(cols, rows);
  const w = Math.min(0.62, cell * 0.92);
  return ids.map((id, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    // Center the grid; the last row centers its own pieces.
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const left = (1 - inRow * cell) / 2;
    const top = (1 - rows * cell) / 2;
    return { id, x: left + c * cell + (cell - w) / 2, y: top + r * cell + (cell - w) / 2, w };
  });
}

/** Saved positions where there are any; the rest placed where autoLayout would put them. */
export function placeAll(ids: readonly string[], saved: ReadonlyMap<string, { x: number | null; y: number | null; w: number | null }>): Placed[] {
  const auto = new Map(autoLayout(ids).map((p) => [p.id, p]));
  return ids.map((id) => {
    const s = saved.get(id);
    return s && s.x !== null && s.y !== null && s.w !== null ? keepOnBoard({ id, x: s.x, y: s.y, w: s.w }) : auto.get(id)!;
  });
}

/** "id:x:y:w" for a form field, and back (null when malformed). */
export const posField = (p: Placed) => `${p.id}:${p.x.toFixed(4)}:${p.y.toFixed(4)}:${p.w.toFixed(4)}`;
export function parsePos(v: string): Placed | null {
  const [id, x, y, w] = v.split(':');
  const n = [x, y, w].map(Number);
  if (!/^[0-9a-f-]{36}$/i.test(id ?? '') || n.some((k) => !Number.isFinite(k))) return null;
  return keepOnBoard({ id, x: n[0], y: n[1], w: n[2] });
}

/** Widths for a two-shade bar: what you have (incl. on the way) and what's in the cart, out of the goal. */
export function barParts(have: number, cart: number, goal: number): { have: number; cart: number } {
  if (goal <= 0) return { have: 0, cart: 0 };
  const h = Math.min(100, Math.round((have / goal) * 100));
  return { have: h, cart: Math.min(100 - h, Math.round((cart / goal) * 100)) };
}

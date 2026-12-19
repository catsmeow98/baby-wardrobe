'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { cartKey, cartStorageKey, parseCart, setInCart } from '@/lib/cart';
import { barParts } from '@/lib/need-bar';
import { showToast } from '@/lib/toast';
import { Initial, initialsCls } from '@/components/initial';

/** The bar itself: dark green for what you have, pale green for what's in the cart. */
export function NeedBar({ have, cart, goal }: { have: number; cart: number; goal: number }) {
  const w = barParts(have, cart, goal);
  return (
    <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-line" aria-hidden="true">
      <span className="h-full bg-accent" style={{ width: `${w.have}%` }} />
      <span className="h-full bg-accent/40" style={{ width: `${w.cart}%` }} />
    </span>
  );
}

/** The key under a list of need rows. */
export function NeedKey() {
  return (
    <p className="flex gap-4 py-2 text-xs text-muted">
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-accent" />Have</span>
      <span className="flex items-center gap-1.5"><span className="h-1.5 w-3 rounded-full bg-accent/40" />In cart</span>
    </p>
  );
}

/**
 * One line of what's still needed: icon, name and size, whose (initials in each child's color), "have/goal +in cart", a two-shade bar, and a
 * round + that puts the rest in the cart (the same cart as Shopping, kept on this device). Once all of it is in the cart
 * the + becomes a check that opens the cart.
 */
export function NeedRow({ icon, name, size, dots, have, goal, cartOwner, categoryId, sizeId, need }: {
  icon: ReactNode; name: string; size?: string; dots?: { name: string; letter: string; tone: number | string }[];
  have: number; goal: number; cartOwner: string; categoryId: string; sizeId: string; need: number;
}) {
  const [cart, setCart] = useState(0);
  useEffect(() => {
    try { setCart(parseCart(window.localStorage.getItem(cartStorageKey(cartOwner)))[cartKey(categoryId, sizeId)] ?? 0); } catch { /* no storage */ }
  }, [cartOwner, categoryId, sizeId]);
  // Adds (or with -1 takes back) one to the cart kept on this device.
  const bump = (by: number) => {
    try {
      const key = cartStorageKey(cartOwner);
      const cur = parseCart(window.localStorage.getItem(key));
      const next = setInCart(cur, cartKey(categoryId, sizeId), Math.max(0, (cur[cartKey(categoryId, sizeId)] ?? 0) + by));
      window.localStorage.setItem(key, JSON.stringify(next));
      setCart(next[cartKey(categoryId, sizeId)] ?? 0);
    } catch { /* no storage */ }
  };
  const add = () => {
    bump(1);
    showToast({ text: `Added ${name}${size ? ` ${size}` : ''} to the cart`, undo: () => bump(-1) });
  };
  const full = cart >= need;
  return (
    <li className="flex min-h-[3.25rem] items-center gap-3 border-t border-line py-1.5 first:border-t-0">
      <span className="shrink-0 text-muted">{icon}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-bold">{name}{size && <span className="font-semibold text-muted"> {size}</span>}</span>
          <span className="flex shrink-0 items-center gap-1 text-xs">
            {dots && <span className={initialsCls}>{dots.map((d) => <Initial key={d.name} letter={d.letter} name={d.name} tone={d.tone} />)}</span>}
            <b className="ml-0.5 tabular-nums">{have}/{goal}</b>
            {cart > 0 && <b className="tabular-nums text-accent">+{cart}</b>}
          </span>
        </span>
        <NeedBar have={have} cart={cart} goal={goal} />
      </span>
      {full ? (
        <Link href="/shopping" aria-label={`${name} ${size ?? ''}: in your cart. Open the cart`} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">✓</Link>
      ) : (
        <button type="button" onClick={add} aria-label={`Add 1 ${name} ${size ?? ''} to the cart`} className="flex size-10 shrink-0 items-center justify-center rounded-full border border-accent text-xl leading-none text-accent">+</button>
      )}
    </li>
  );
}

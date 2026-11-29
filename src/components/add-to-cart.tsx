'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { cartKey, cartStorageKey, parseCart, setInCart } from '@/lib/cart';

/**
 * Puts the pieces still needed for one goal in the shopping cart (the same cart as on the Shopping page, kept on this
 * device), then says so with a link to it.
 */
export function AddToCart({ childId, categoryId, sizeId, qty }: { childId: string; categoryId: string; sizeId: string; qty: number }) {
  const [inCart, setInCartN] = useState(0);
  useEffect(() => {
    try {
      setInCartN(parseCart(window.localStorage.getItem(cartStorageKey(childId)))[cartKey(categoryId, sizeId)] ?? 0);
    } catch {
      /* storage unavailable: start empty */
    }
  }, [childId, categoryId, sizeId]);
  const add = () => {
    try {
      const key = cartStorageKey(childId);
      const cart = setInCart(parseCart(window.localStorage.getItem(key)), cartKey(categoryId, sizeId), qty);
      window.localStorage.setItem(key, JSON.stringify(cart));
      setInCartN(cart[cartKey(categoryId, sizeId)] ?? 0);
    } catch {
      /* storage unavailable */
    }
  };
  if (inCart > 0) return <Link href="/shopping" className="shrink-0 rounded-full bg-accent-soft px-3 py-2 text-sm font-semibold text-accent">{inCart} in cart</Link>;
  return (
    <button type="button" onClick={add} className="shrink-0 rounded-full border border-accent px-3 py-2 text-sm font-semibold text-accent">Add to cart</button>
  );
}

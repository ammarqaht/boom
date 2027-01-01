import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../components/ui';

export function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.2,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return [ref, inView] as const;
}

export function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const sync = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  return visible;
}

export type Frame = { long: number; still: number };

const TICK_MS = 100;
const HELD_LOOPS = 2;

export const wrap = (n: number, size: number) => ((n % size) + size) % size;

export function useReel(active: boolean, frames: Frame[]) {
  const [quiet] = useState(prefersReducedMotion);
  const [at, setAt] = useState(0);
  const [t, setT] = useState(frames[0].still);
  const held = useRef(0);
  const { long, still } = frames[wrap(at, frames.length)];

  useEffect(() => {
    if (!active || quiet) return;
    let start = performance.now();
    setT(0);
    const id = window.setInterval(() => {
      const now = performance.now() - start;
      if (now < long) {
        setT(now);
        return;
      }
      start = performance.now();
      setT(0);
      if (held.current > 0) held.current -= 1;
      else setAt((n) => n + 1);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [active, quiet, at, long]);

  const pick = (next: number) => {
    held.current = HELD_LOOPS;
    setT(0);
    setAt(next);
  };

  return { at, t: quiet ? still : t, pick };
}

export function tap() {
  if (prefersReducedMotion()) return;
  if (typeof navigator.vibrate === 'function') navigator.vibrate(8);
}

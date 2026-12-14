import { useLayoutEffect, useState, type RefObject } from 'react';

/** Posición (left/width) del elemento activo de un control segmentado, para deslizar la pastilla hasta él.
 *  `animar` queda en falso hasta la primera medición, así la pastilla no «viaja» desde 0 al montarse. */
export function useIndicador(ref: RefObject<HTMLElement>, selector: string) {
  const [pos, setPos] = useState<{ left: number; width: number } | null>(null);
  const [animar, setAnimar] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const a = el.querySelector<HTMLElement>(selector);
      setPos(a ? { left: a.offsetLeft, width: a.offsetWidth } : null);
    };
    medir();
    const t = requestAnimationFrame(() => setAnimar(true));
    const mo = new MutationObserver(medir);
    mo.observe(el, { attributes: true, subtree: true, attributeFilter: ['data-state'] });
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => { cancelAnimationFrame(t); mo.disconnect(); ro.disconnect(); };
  }, [ref, selector]);
  return { pos, animar };
}

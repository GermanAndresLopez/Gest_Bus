import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

export type Tema = 'claro' | 'oscuro' | 'sistema';
export type TamanoTexto = 'normal' | 'grande' | 'extra';

export interface Preferencias {
  tema: Tema;
  texto: TamanoTexto;
  sinMovimiento: boolean;
  daltonismo: boolean;
}

const CLAVE = 'upc.preferencias';
export const PREFERENCIAS_INICIALES: Preferencias = { tema: 'claro', texto: 'normal', sinMovimiento: false, daltonismo: false };

function leer(): Preferencias {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (!crudo) return PREFERENCIAS_INICIALES;
    return { ...PREFERENCIAS_INICIALES, ...(JSON.parse(crudo) as Partial<Preferencias>) };
  } catch {
    return PREFERENCIAS_INICIALES;
  }
}

/** ¿El tema efectivo es oscuro? «sistema» sigue la preferencia del sistema operativo. */
export function esOscuro(tema: Tema): boolean {
  return tema === 'oscuro' || (tema === 'sistema' && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

/** Aplica las preferencias sobre <html>. El mismo código vive en index.html para evitar el destello al cargar. */
export function aplicar(p: Preferencias, animar = true) {
  const raiz = document.documentElement;
  const oscuro = esOscuro(p.tema);
  const cambia = raiz.classList.contains('dark') !== oscuro;
  const reduce = p.sinMovimiento || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (cambia && !reduce && animar) {
    raiz.classList.add('cambiando-tema');
    window.setTimeout(() => raiz.classList.remove('cambiando-tema'), 350);
  }
  raiz.classList.toggle('dark', oscuro);
  raiz.style.colorScheme = oscuro ? 'dark' : 'light';
  raiz.dataset.texto = p.texto;
  raiz.dataset.movimiento = p.sinMovimiento ? 'reducido' : 'normal';
  raiz.dataset.daltonismo = p.daltonismo ? 'si' : 'no';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#070d26' : '#ffffff');
}

interface Contexto {
  prefs: Preferencias;
  cambiar: (parcial: Partial<Preferencias>) => void;
  restablecer: () => void;
  /** Sustituye todas las preferencias (al entrar a una cuenta) sin guardarlas de nuevo. */
  reemplazar: (p: Preferencias) => void;
}

const Ctx = createContext<Contexto | null>(null);

export function PreferenciasProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferencias>(leer);

  // Si las preferencias vienen de otra cuenta se aplican de golpe, antes de pintar: sin destello ni fundido.
  const sinAnimar = useRef(false);
  useLayoutEffect(() => {
    aplicar(prefs, !sinAnimar.current);
    sinAnimar.current = false;
    try { localStorage.setItem(CLAVE, JSON.stringify(prefs)); } catch { /* almacenamiento no disponible */ }
  }, [prefs]);

  // Con tema «sistema», reacciona si el sistema cambia de claro a oscuro.
  useEffect(() => {
    if (prefs.tema !== 'sistema') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const alCambiar = () => aplicar(prefs);
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, [prefs]);

  const cambiar = useCallback((parcial: Partial<Preferencias>) => setPrefs((a) => ({ ...a, ...parcial })), []);
  const restablecer = useCallback(() => setPrefs(PREFERENCIAS_INICIALES), []);
  const reemplazar = useCallback((p: Preferencias) => { sinAnimar.current = true; setPrefs({ ...PREFERENCIAS_INICIALES, ...p }); }, []);
  const valor = useMemo(() => ({ prefs, cambiar, restablecer, reemplazar }), [prefs, cambiar, restablecer, reemplazar]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function usePreferencias() {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePreferencias debe usarse dentro de PreferenciasProvider');
  return c;
}

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { repos } from '../data';
import { PREFERENCIAS_INICIALES, usePreferencias } from './Preferencias';

const DUENO = 'upc.preferencias.dueno';

/**
 * Las preferencias pertenecen a la cuenta: al entrar se cargan las de esa cuenta y cada cambio se guarda en el servidor.
 * El navegador solo las recuerda para pintar la pantalla sin parpadeo; si en el servidor no hay nada, una cuenta nueva
 * parte de los valores por defecto (salvo que el navegador las haya guardado sin dueño: se heredan una sola vez).
 */
export default function SincronizarPreferencias({ children }: { children: ReactNode }) {
  const { usuario } = useAuth();
  const { prefs, reemplazar } = usePreferencias();
  const id = usuario?.id ?? null;
  const [listoId, setListoId] = useState<string | null>(null);
  const sincronizado = useRef<{ id: string; json: string } | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  // Al entrar a una cuenta: se aplican las de la cuenta antes de mostrar nada, para que el tema no cambie a la vista.
  useLayoutEffect(() => {
    if (!id || !usuario) { sincronizado.current = null; setListoId(null); return; }
    const guardadas = usuario.preferencias;
    let efectivas = prefsRef.current;
    if (guardadas) {
      efectivas = { ...PREFERENCIAS_INICIALES, ...guardadas };
      reemplazar(efectivas);
      sincronizado.current = { id, json: JSON.stringify(efectivas) };
    } else {
      let dueno: string | null = null;
      try { dueno = localStorage.getItem(DUENO); } catch { /* sin almacenamiento */ }
      if (dueno && dueno !== id) { efectivas = PREFERENCIAS_INICIALES; reemplazar(efectivas); }
      sincronizado.current = { id, json: '' }; // el servidor aún no tiene nada: se guardará
    }
    try { localStorage.setItem(DUENO, id); } catch { /* sin almacenamiento */ }
    setListoId(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Cada cambio se guarda (con una pausa corta para no enviar cada clic por separado).
  useEffect(() => {
    const s = sincronizado.current;
    if (!id || !s || s.id !== id) return;
    const json = JSON.stringify(prefs);
    if (json === s.json) return;
    const t = window.setTimeout(() => {
      repos.auth.guardarPreferencias(prefs).then(() => { s.json = json; }).catch(() => { /* se reintenta en el próximo cambio */ });
    }, 500);
    return () => window.clearTimeout(t);
  }, [prefs, id]);

  // Con sesión, la aplicación aparece solo cuando ya tiene el tema de la cuenta.
  return <>{!id || listoId === id ? children : null}</>;
}

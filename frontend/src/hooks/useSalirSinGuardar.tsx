import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { DialogoConfirmar } from '../componentes/Comunes';

/**
 * Protege un formulario con cambios sin guardar: cualquier enlace de la aplicación (barra lateral, migas, barra inferior),
 * el botón de cerrar y el cierre de la pestaña piden confirmar antes de perder lo escrito.
 * `cerrar()` es lo que debe llamar el botón Cancelar / la X; `dialogo` se pinta una vez dentro del formulario.
 */
export function useSalirSinGuardar(sucio: boolean, bloqueado: boolean, alDescartar?: () => void): { cerrar: () => void; dialogo: ReactNode } {
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const [destino, setDestino] = useState<string | null>(null); // a dónde iba la persona; null = volver atrás

  useEffect(() => {
    if (!sucio || bloqueado) return;
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.origin !== window.location.origin || a.pathname === window.location.pathname) return;
      e.preventDefault(); e.stopPropagation();
      setDestino(a.pathname + a.search + a.hash);
      setAbierto(true);
    };
    const alCerrarPestana = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    document.addEventListener('click', alClic, true);
    window.addEventListener('beforeunload', alCerrarPestana);
    return () => { document.removeEventListener('click', alClic, true); window.removeEventListener('beforeunload', alCerrarPestana); };
  }, [sucio, bloqueado]);

  const cerrar = () => { if (sucio) { setDestino(null); setAbierto(true); } else if (alDescartar) alDescartar(); else navegar(-1); };

  const dialogo = (
    <DialogoConfirmar
      abierto={abierto} titulo="¿Salir sin guardar?" colorConfirmar="error" textoConfirmar="Salir sin guardar" textoCancelar="Seguir editando"
      mensaje="Si sale ahora, los cambios que hizo en la solicitud se eliminarán."
      onCancelar={() => setAbierto(false)}
      onConfirmar={() => { setAbierto(false); if (destino) navegar(destino); else if (alDescartar) alDescartar(); else navegar(-1); }}
    />
  );
  return { cerrar, dialogo };
}

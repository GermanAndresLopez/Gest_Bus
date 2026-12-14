import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { repos } from '../data';
import type { Rol, Usuario } from '../dominio/tipos';

interface AuthCtx {
  usuario: Usuario | null;
  cargando: boolean;
  iniciarSesion: (correo: string, password: string) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  actualizarPerfil: (datos: { nombre: string; correo: string }) => Promise<void>;
  tieneRol: (...roles: Rol[]) => boolean;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);
  const navegar = useNavigate();
  const qc = useQueryClient();

  useEffect(() => {
    let vivo = true;
    repos.auth.usuarioActual()
      .then((u) => { if (vivo) setUsuario(u); })
      .catch(() => { if (vivo) setUsuario(null); })
      .finally(() => { if (vivo) setCargando(false); });

    const cancelar = repos.auth.alCambiarSesion((evento) => {
      if (evento === 'cerrada') { setUsuario(null); qc.clear(); }
      if (evento === 'recuperacion') navegar('/restablecer');
    });
    return () => { vivo = false; cancelar(); };
  }, [navegar, qc]);

  const iniciarSesion = useCallback(async (correo: string, password: string) => {
    const u = await repos.auth.iniciarSesion(correo, password);
    qc.clear();
    setUsuario(u);
  }, [qc]);

  const cerrarSesion = useCallback(async () => {
    await repos.auth.cerrarSesion();
    setUsuario(null);
    qc.clear();
    navegar('/login');
  }, [navegar, qc]);

  const actualizarPerfil = useCallback(async (datos: { nombre: string; correo: string }) => {
    setUsuario(await repos.auth.actualizarPerfil(datos));
  }, []);

  const valor = useMemo<AuthCtx>(() => ({
    usuario, cargando, iniciarSesion, cerrarSesion, actualizarPerfil,
    tieneRol: (...roles) => !!usuario && roles.includes(usuario.rol),
  }), [usuario, cargando, iniciarSesion, cerrarSesion, actualizarPerfil]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fuera de AuthProvider');
  return c;
}

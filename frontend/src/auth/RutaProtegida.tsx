import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Rol } from '../dominio/tipos';
import { useAuth } from './AuthContext';
import SinPermiso from '../paginas/SinPermiso';
import { Cargando } from '../componentes/Comunes';

/** Exige sesión y, opcionalmente, uno de los roles indicados. (El servidor vuelve a validar siempre.) */
export default function RutaProtegida({ roles }: { roles?: Rol[] }) {
  const { usuario, cargando } = useAuth();
  const ubicacion = useLocation();

  if (cargando) return <Cargando className="min-h-[60vh]" />;
  if (!usuario) return <Navigate to="/login" replace state={{ desde: ubicacion.pathname }} />;
  if (roles && !roles.includes(usuario.rol)) return <SinPermiso />;
  return <Outlet />;
}

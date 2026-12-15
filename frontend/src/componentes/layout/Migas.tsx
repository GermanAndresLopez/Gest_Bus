import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';

const TEXTO: Record<string, string> = {
  salidas: 'Salidas', tutorias: 'Tutorías', docentes: 'Docentes', aprobaciones: 'Aprobaciones', flota: 'Calendario de flota', vehiculos: 'Vehículos', reservas: 'Reservas',
  contratos: 'Contratos', reportes: 'Reportes', estadisticas: 'Estadísticas', admin: 'Administración', usuarios: 'Usuarios', catalogos: 'Catálogos', auditoria: 'Auditoría',
  cuenta: 'Mi cuenta', configuracion: 'Configuración', nueva: 'Nueva', editar: 'Editar', imprimir: 'Imprimir', salida: 'Salida', tutoria: 'Tutoría',
};
/** Rutas que existen como página: solo ellas son enlaces dentro de las migas. */
const RUTAS = new Set(['/salidas', '/tutorias', '/docentes', '/aprobaciones', '/flota', '/flota/vehiculos', '/flota/reservas', '/contratos', '/reportes', '/estadisticas']);

export function migasDe(pathname: string): { texto: string; a?: string }[] {
  const segmentos = pathname.split('/').filter(Boolean);
  const migas: { texto: string; a?: string }[] = [{ texto: 'Inicio', a: '/' }];
  let acumulado = '';
  segmentos.forEach((s, i) => {
    acumulado += `/${s}`;
    const texto = TEXTO[s] ?? 'Detalle';
    migas.push({ texto, a: i < segmentos.length - 1 && RUTAS.has(acumulado) ? acumulado : undefined });
  });
  return pathname === '/' ? [{ texto: 'Inicio' }] : migas;
}

/** Migas de pan en escritorio; en móvil solo el título de la pantalla actual, como en iOS. */
export default function Migas() {
  const { pathname } = useLocation();
  const migas = migasDe(pathname);
  const actual = migas[migas.length - 1].texto;
  return (
    <>
      <Breadcrumb className="hidden md:block">
        <BreadcrumbList>
          {migas.map((m, i) => (
            <Fragment key={`${m.texto}-${i}`}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {i === migas.length - 1 ? <BreadcrumbPage>{m.texto}</BreadcrumbPage>
                  : m.a ? <BreadcrumbLink asChild><Link to={m.a}>{m.texto}</Link></BreadcrumbLink>
                    : <span>{m.texto}</span>}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <span className="truncate text-sm font-semibold md:hidden">{actual}</span>
    </>
  );
}

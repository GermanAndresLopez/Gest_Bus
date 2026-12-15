import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import RutaProtegida from './auth/RutaProtegida';
import LayoutApp from './componentes/LayoutApp';
import { Cargando } from './componentes/Comunes';

import Login from './paginas/auth/Login';
import Recuperar from './paginas/auth/Recuperar';
import Restablecer from './paginas/auth/Restablecer';
import Cuenta from './paginas/auth/Cuenta';
import Configuracion from './paginas/Configuracion';
import Inicio from './paginas/Inicio';
import ListaSalidas from './paginas/salidas/ListaSalidas';
import FormularioSalida from './paginas/salidas/FormularioSalida';
import DetalleSalida from './paginas/salidas/DetalleSalida';
import ImprimirSalida from './paginas/salidas/ImprimirSalida';
import ListaTutorias from './paginas/tutorias/ListaTutorias';
import FormularioTutoria from './paginas/tutorias/FormularioTutoria';
import DetalleTutoria from './paginas/tutorias/DetalleTutoria';
import Bandeja from './paginas/aprobaciones/Bandeja';
import DetalleAprobacion from './paginas/aprobaciones/DetalleAprobacion';
import Vehiculos from './paginas/flota/Vehiculos';
import ReservasSG from './paginas/flota/ReservasSG';
import Contratos from './paginas/contratos/Contratos';
import Usuarios from './paginas/admin/Usuarios';
import Catalogos from './paginas/admin/Catalogos';
import Auditoria from './paginas/admin/Auditoria';

// Páginas pesadas (FullCalendar, ExcelJS) se cargan bajo demanda.
const CalendarioFlota = lazy(() => import('./paginas/flota/CalendarioFlota'));
const Docentes = lazy(() => import('./paginas/docentes/Docentes'));
const Reportes = lazy(() => import('./paginas/reportes/Reportes'));
const PaginaEstadisticas = lazy(() => import('./paginas/estadisticas/PaginaEstadisticas'));

export default function App() {
  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/recuperar" element={<Recuperar />} />
        <Route path="/restablecer" element={<Restablecer />} />

        <Route element={<RutaProtegida />}>
          {/* Vista imprimible: sin el marco de la aplicación */}
          <Route path="/salidas/:id/imprimir" element={<ImprimirSalida />} />

          <Route element={<LayoutApp />}>
            <Route index element={<Inicio />} />
            <Route path="/cuenta" element={<Cuenta />} />
            <Route path="/configuracion" element={<Configuracion />} />

            <Route path="/salidas" element={<ListaSalidas />} />
            <Route element={<RutaProtegida roles={['jefe_departamento', 'admin']} />}>
              <Route path="/salidas/nueva" element={<FormularioSalida />} />
              <Route path="/salidas/:id/editar" element={<FormularioSalida />} />
            </Route>
            <Route path="/salidas/:id" element={<DetalleSalida />} />

            <Route element={<RutaProtegida roles={['jefe_departamento', 'vicerrectoria', 'admin']} />}>
              <Route path="/tutorias" element={<ListaTutorias />} />
              <Route path="/tutorias/:id" element={<DetalleTutoria />} />
            </Route>
            <Route element={<RutaProtegida roles={['jefe_departamento', 'admin']} />}>
              <Route path="/tutorias/nueva" element={<FormularioTutoria />} />
              <Route path="/tutorias/:id/editar" element={<FormularioTutoria />} />
            </Route>

            <Route element={<RutaProtegida roles={['vicerrectoria']} />}>
              <Route path="/aprobaciones" element={<Bandeja />} />
              <Route path="/aprobaciones/:tipo/:id" element={<DetalleAprobacion />} />
            </Route>

            <Route path="/flota" element={<CalendarioFlota />} />
            <Route element={<RutaProtegida roles={['servicios_generales', 'admin']} />}>
              <Route path="/flota/vehiculos" element={<Vehiculos />} />
            </Route>
            <Route element={<RutaProtegida roles={['servicios_generales', 'vicerrectoria', 'admin']} />}>
              <Route path="/flota/reservas" element={<ReservasSG />} />
            </Route>

            <Route element={<RutaProtegida roles={['vicerrectoria', 'admin']} />}>
              <Route path="/contratos" element={<Contratos />} />
            </Route>
            {/* Estadísticas: Vicerrectoría ve todo; el jefe de departamento solo sus programas (RLS + filtro). */}
            <Route element={<RutaProtegida roles={['jefe_departamento', 'vicerrectoria', 'admin']} />}>
              <Route path="/estadisticas" element={<PaginaEstadisticas />} />
            </Route>
            <Route element={<RutaProtegida roles={['jefe_departamento']} />}>
              <Route path="/docentes" element={<Docentes />} />
            </Route>
            {/* Reportes descargables (Excel/PDF): solo Vicerrectoría y administración. */}
            <Route element={<RutaProtegida roles={['vicerrectoria', 'admin']} />}>
              <Route path="/reportes" element={<Reportes />} />
            </Route>

            <Route element={<RutaProtegida roles={['admin']} />}>
              <Route path="/admin/usuarios" element={<Usuarios />} />
              <Route path="/admin/catalogos" element={<Catalogos />} />
              <Route path="/admin/auditoria" element={<Auditoria />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

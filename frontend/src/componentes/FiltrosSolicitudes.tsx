import { X } from 'lucide-react';
import type { EstadoSolicitud, FiltrosSolicitudes } from '../dominio/tipos';
import { ETIQUETA_ESTADO } from '../dominio/utilidades';
import { useFacultades, usePeriodos, useProgramas } from '../hooks/useCatalogos';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Campo } from './Campo';
import { SelectSimple } from './SelectSimple';

/** Barra de filtros común a salidas, tutorías y bandeja: periodo, estado, facultad, programa y rango de fechas. */
export default function FiltrosSolicitudesBarra({ valor, onChange, ocultarEstado }: {
  valor: FiltrosSolicitudes; onChange: (f: FiltrosSolicitudes) => void; ocultarEstado?: boolean;
}) {
  const { data: periodos = [] } = usePeriodos();
  const { data: facultades = [] } = useFacultades();
  const { data: programas = [] } = useProgramas();
  const programasFiltrados = programas.filter((p) => !valor.facultadId || p.facultadId === valor.facultadId);
  const set = (parcial: FiltrosSolicitudes) => onChange({ ...valor, ...parcial });
  const hayFiltros = Object.values(valor).some((v) => v);

  return (
    <Card className="mb-4 p-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Campo label="Periodo">
          <SelectSimple value={valor.periodoId ?? ''} vacio="Todos" onChange={(v) => set({ periodoId: v })}
            opciones={periodos.map((p) => ({ value: p.id, label: `${p.nombre}${p.activo ? ' (activo)' : ''}` }))} />
        </Campo>
        {!ocultarEstado && (
          <Campo label="Estado">
            <SelectSimple value={valor.estado ?? ''} vacio="Todos" onChange={(v) => set({ estado: v as EstadoSolicitud | '' })}
              opciones={(Object.keys(ETIQUETA_ESTADO) as EstadoSolicitud[]).map((e) => ({ value: e, label: ETIQUETA_ESTADO[e] }))} />
          </Campo>
        )}
        <Campo label="Facultad">
          <SelectSimple value={valor.facultadId ?? ''} vacio="Todas" onChange={(v) => set({ facultadId: v, programaId: '' })}
            opciones={facultades.map((f) => ({ value: f.id, label: f.sigla ?? f.nombre }))} />
        </Campo>
        <Campo label="Programa">
          <SelectSimple value={valor.programaId ?? ''} vacio="Todos" onChange={(v) => set({ programaId: v })}
            opciones={programasFiltrados.map((p) => ({ value: p.id, label: p.nombre }))} />
        </Campo>
        <Campo label="Desde"><Input type="date" value={valor.desde ?? ''} onChange={(e) => set({ desde: e.target.value })} /></Campo>
        <Campo label="Hasta"><Input type="date" value={valor.hasta ?? ''} onChange={(e) => set({ hasta: e.target.value })} /></Campo>
      </div>
      {hayFiltros && (
        <div className="mt-3 flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => onChange({})}><X />Limpiar filtros</Button>
        </div>
      )}
    </Card>
  );
}

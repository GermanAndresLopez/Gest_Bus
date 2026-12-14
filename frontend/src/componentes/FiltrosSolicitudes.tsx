import { X } from 'lucide-react';
import type { EstadoSolicitud, FiltrosSolicitudes } from '../dominio/tipos';
import { ETIQUETA_ESTADO } from '../dominio/utilidades';
import { useFacultades, usePeriodos, useProgramas } from '../hooks/useCatalogos';
import { Button } from '@/components/ui/button';
import { FiltroFecha } from './FiltroFecha';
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
  const periodoElegido = periodos.find((p) => p.id === valor.periodoId);
  const hayFiltros = Object.values(valor).some((v) => v);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filtros">
      <SelectSimple filtro="Periodo" value={valor.periodoId ?? ''} vacio="Todos" onChange={(v) => set({ periodoId: v })}
        opciones={periodos.map((p) => ({ value: p.id, label: `${p.nombre}${p.activo ? ' (activo)' : ''}` }))} />
      {!ocultarEstado && (
        <SelectSimple filtro="Estado" value={valor.estado ?? ''} vacio="Todos" onChange={(v) => set({ estado: v as EstadoSolicitud | '' })}
          opciones={(Object.keys(ETIQUETA_ESTADO) as EstadoSolicitud[]).map((e) => ({ value: e, label: ETIQUETA_ESTADO[e] }))} />
      )}
      <SelectSimple filtro="Facultad" value={valor.facultadId ?? ''} vacio="Todas" onChange={(v) => set({ facultadId: v, programaId: '' })}
        opciones={facultades.map((f) => ({ value: f.id, label: f.sigla ?? f.nombre }))} />
      <SelectSimple filtro="Programa" value={valor.programaId ?? ''} vacio="Todos" onChange={(v) => set({ programaId: v })}
        opciones={programasFiltrados.map((p) => ({ value: p.id, label: p.nombre }))} />
      <FiltroFecha etiqueta="Desde" vistaInicial={periodoElegido?.fechaInicio} value={valor.desde ?? ''} onChange={(v) => set({ desde: v })} />
      <FiltroFecha etiqueta="Hasta" vistaInicial={periodoElegido?.fechaFin} value={valor.hasta ?? ''} onChange={(v) => set({ hasta: v })} />
      {hayFiltros && <Button variant="ghost" size="sm" onClick={() => onChange({})}><X />Limpiar</Button>}
    </div>
  );
}

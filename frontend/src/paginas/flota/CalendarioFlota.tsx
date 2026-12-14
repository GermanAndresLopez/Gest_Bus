import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import type { DatesSetArg, EventInput } from '@fullcalendar/core';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { useVehiculos } from '../../hooks/useCatalogos';
import { Campo } from '../../componentes/Campo';
import { EncabezadoPagina } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';

// Todos superan 4,5:1 con texto blanco.
const COLORES = ['#1b5e20', '#1565c0', '#6a1b9a', '#b34700', '#00696f'];
const COLOR_BLOQUEO = '#616161';
const ORIGEN = { salida: 'Salida', reserva_sg: 'Reserva SG', bloqueo: 'Mantenimiento' } as const;

function Muestra({ color, punteado, children }: { color: string; punteado?: boolean; children: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm border-2" style={punteado ? { borderColor: color, borderStyle: 'dashed' } : { background: color, borderColor: color }} />
      {children}
    </li>
  );
}

/** Calendario de ocupación (mes, semana y lista). La franja de revisión posterior al regreso se pinta aparte. */
export default function CalendarioFlota() {
  const { data: vehiculos = [] } = useVehiculos();
  const [rango, setRango] = useState<{ desde: string; hasta: string } | null>(null);
  const [vehiculoId, setVehiculoId] = useState('');

  const q = useQuery({
    queryKey: ['ocupacion', rango?.desde, rango?.hasta],
    queryFn: () => repos.flota.ocupacion(rango!.desde, rango!.hasta),
    enabled: !!rango,
  });

  const eventos = useMemo<EventInput[]>(() => {
    const lista: EventInput[] = [];
    for (const o of q.data ?? []) {
      if (vehiculoId && o.vehiculoId !== vehiculoId) continue;
      const color = COLORES[Math.max(vehiculos.findIndex((v) => v.id === o.vehiculoId), 0) % COLORES.length];
      const titulo = `${o.vehiculoNombre} · ${ORIGEN[o.origen]}: ${o.descripcion}`;
      lista.push({ id: `${o.id}-${o.vehiculoId}`, title: titulo, start: o.desde, end: o.finViaje, backgroundColor: o.origen === 'bloqueo' ? COLOR_BLOQUEO : color, borderColor: color });
      if (o.origen !== 'bloqueo' && o.hasta > o.finViaje) {
        lista.push({
          id: `${o.id}-${o.vehiculoId}-rev`, title: `Revisión · ${o.vehiculoNombre}`, start: o.finViaje, end: o.hasta,
          backgroundColor: 'transparent', borderColor: color, textColor: color, classNames: ['franja-revision'],
        });
      }
    }
    return lista;
  }, [q.data, vehiculoId, vehiculos]);

  const alCambiarRango = (a: DatesSetArg) => {
    const desde = a.start.toISOString(); const hasta = a.end.toISOString();
    setRango((r) => (r?.desde === desde && r?.hasta === hasta ? r : { desde, hasta }));
  };

  return (
    <>
      <EncabezadoPagina titulo="Calendario de flota" subtitulo="Solo las salidas aprobadas, reservas de Servicios Generales y bloqueos ocupan vehículos." />
      <div className="mb-4 flex flex-col gap-4 md:flex-row md:items-end">
        <Campo label="Vehículo" className="md:w-60">
          <SelectSimple value={vehiculoId} onChange={setVehiculoId} vacio="Todos" opciones={vehiculos.map((v) => ({ value: v.id, label: v.nombre }))} />
        </Campo>
        <ul aria-label="Leyenda" className="flex flex-wrap gap-x-4 gap-y-1.5 pb-2">
          {vehiculos.map((v, i) => <Muestra key={v.id} color={COLORES[i % COLORES.length]}>{v.nombre}</Muestra>)}
          <Muestra color={COLOR_BLOQUEO}>Mantenimiento</Muestra>
          <Muestra color="#444" punteado>Revisión posterior al regreso</Muestra>
        </ul>
      </div>
      {q.error && <Alert variant="destructive" className="mb-4"><AlertDescription>{mensajeDeError(q.error)}</AlertDescription></Alert>}
      <Card className="p-2 sm:p-4">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth" locale="es" firstDay={1} timeZone="America/Bogota" height="auto" events={eventos} datesSet={alCambiarRango}
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,listMonth' }}
          buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana', list: 'Lista' }} noEventsText="Sin ocupación en este periodo"
          eventTimeFormat={{ hour: 'numeric', minute: '2-digit', meridiem: 'short' }} dayMaxEvents={4}
        />
      </Card>
    </>
  );
}

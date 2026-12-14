import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { repos } from '../data';
import { fmtFechaHora } from '../dominio/fechas';
import { useAuth } from '../auth/AuthContext';
import type { Notificacion } from '../dominio/tipos';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export default function Campanita() {
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);

  const { data = [] } = useQuery({ queryKey: ['notificaciones'], queryFn: () => repos.notificaciones.listar(false) });

  // Realtime en Supabase; polling cada 60 s en PHP (lo resuelve cada implementación).
  useEffect(() => {
    if (!usuario) return;
    return repos.notificaciones.suscribir(usuario.id, () => qc.invalidateQueries({ queryKey: ['notificaciones'] }));
  }, [usuario, qc]);

  const marcar = useMutation({
    mutationFn: (id: string) => repos.notificaciones.marcarLeida(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notificaciones'] }),
  });
  const marcarTodas = useMutation({
    mutationFn: () => repos.notificaciones.marcarTodas(),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notificaciones'] }),
  });

  const sinLeer = data.filter((n) => !n.leida).length;

  const abrir = (n: Notificacion) => {
    if (!n.leida) marcar.mutate(n.id);
    setAbierto(false);
    if (n.referenciaTipo === 'salida' && n.referenciaId) {
      navegar(usuario?.rol === 'vicerrectoria' && n.tipo === 'nueva_solicitud'
        ? `/aprobaciones/salida/${n.referenciaId}` : `/salidas/${n.referenciaId}`);
    } else if (n.referenciaTipo === 'tutoria' && n.referenciaId) {
      navegar(usuario?.rol === 'vicerrectoria' && n.tipo === 'nueva_solicitud'
        ? `/aprobaciones/tutoria/${n.referenciaId}` : `/tutorias/${n.referenciaId}`);
    }
  };

  return (
    <Popover open={abierto} onOpenChange={setAbierto}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notificaciones, ${sinLeer} sin leer`}>
          <Bell className="!size-5" />
          {sinLeer > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-secondary px-1 text-[11px] font-bold leading-none text-secondary-foreground">
              {sinLeer > 99 ? '99+' : sinLeer}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] max-w-[95vw] p-0">
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span className="font-semibold">Notificaciones</span>
          <Button size="sm" variant="ghost" disabled={!sinLeer} onClick={() => marcarTodas.mutate()}>Marcar todas</Button>
        </div>
        {data.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No tiene notificaciones.</p>
        ) : (
          <ul className="max-h-[420px] overflow-auto">
            {data.map((n) => (
              <li key={n.id}>
                <button
                  type="button" onClick={() => abrir(n)}
                  className={cn('block min-h-11 w-full border-b px-4 py-3 text-left text-sm transition-colors last:border-0 hover:bg-accent active:bg-accent', !n.leida && 'bg-muted/60')}
                >
                  <span className={cn('flex items-center gap-2', n.leida ? 'font-normal' : 'font-semibold')}>
                    {!n.leida && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-info" />}
                    {!n.leida && <span className="sr-only">Sin leer: </span>}
                    {n.titulo}
                  </span>
                  <span className="block text-muted-foreground">{n.mensaje}</span>
                  <span className="text-xs text-muted-foreground">{fmtFechaHora(n.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

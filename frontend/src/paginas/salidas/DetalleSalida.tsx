import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardCheck, Pencil, Printer, XCircle } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { useAuth } from '../../auth/AuthContext';
import { useAvisos } from '../../componentes/Avisos';
import { Cargando, DialogoConfirmar, EncabezadoPagina } from '../../componentes/Comunes';
import ResumenSalida from '../../componentes/ResumenSalida';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export default function DetalleSalida() {
  const { id } = useParams() as { id: string };
  const { tieneRol } = useAuth();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [cancelando, setCancelando] = useState(false);

  const { data: s, isLoading, error } = useQuery({ queryKey: ['salida', id], queryFn: () => repos.salidas.obtener(id) });

  const cancelar = useMutation({
    mutationFn: (comentario: string) => repos.aprobaciones.cancelar('salida', id, comentario || undefined),
    onSuccess: () => {
      avisos.exito('Solicitud cancelada.');
      setCancelando(false);
      void qc.invalidateQueries({ queryKey: ['salida', id] });
      void qc.invalidateQueries({ queryKey: ['salidas'] });
    },
    onError: (e) => { setCancelando(false); avisos.error(e); },
  });

  if (isLoading) return <Cargando />;
  if (error || !s) return <Alert variant="destructive"><AlertDescription>{error ? mensajeDeError(error) : 'No se encontró la salida.'}</AlertDescription></Alert>;

  const esAutor = tieneRol('jefe_departamento', 'admin');
  const editable = esAutor && (s.estado === 'registrada' || s.estado === 'devuelta');
  const puedeCancelar = (esAutor && (s.estado === 'registrada' || s.estado === 'devuelta'))
    || (tieneRol('vicerrectoria') && ['registrada', 'devuelta', 'aprobada'].includes(s.estado));

  return (
    <>
      <EncabezadoPagina
        titulo="Salida de práctica"
        subtitulo="Todos los datos de la solicitud en un solo lugar."
        acciones={
          <>
            <Button variant="ghost" onClick={() => navegar(-1)}><ArrowLeft />Volver</Button>
            {tieneRol('vicerrectoria') && s.estado === 'registrada' && (
              <Button asChild><Link to={`/aprobaciones/salida/${s.id}`}><ClipboardCheck />Revisar y aprobar</Link></Button>
            )}
            {editable && <Button asChild variant="outline"><Link to={`/salidas/${s.id}/editar`}><Pencil />Editar</Link></Button>}
            {s.estado === 'aprobada' && (
              <Button asChild variant="outline"><Link to={`/salidas/${s.id}/imprimir`}><Printer />Imprimir</Link></Button>
            )}
            {puedeCancelar && <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setCancelando(true)}><XCircle />Cancelar solicitud</Button>}
          </>
        }
      />
      <div className="grid gap-3">
        {s.estado === 'devuelta' && esAutor && (
          <Alert variant="warning"><AlertDescription>Vicerrectoría devolvió esta solicitud para corrección. Edítela y guárdela de nuevo para reenviarla.</AlertDescription></Alert>
        )}
        {s.estado === 'registrada' && (
          <Alert variant="info"><AlertDescription>En espera de aprobación. Mientras no esté aprobada <strong>no aparta ningún vehículo</strong>.</AlertDescription></Alert>
        )}
        <ResumenSalida s={s} />
      </div>

      <DialogoConfirmar
        abierto={cancelando} titulo="Cancelar solicitud" colorConfirmar="error" textoConfirmar="Cancelar solicitud"
        mensaje={s.estado === 'aprobada' ? 'Al cancelar una salida aprobada se liberan los vehículos asignados.' : 'Esta acción no se puede deshacer.'}
        pideComentario comentarioObligatorio={false} etiquetaComentario="Motivo (opcional)"
        ocupado={cancelar.isPending} onCancelar={() => setCancelando(false)} onConfirmar={(c) => cancelar.mutate(c)}
      />
    </>
  );
}

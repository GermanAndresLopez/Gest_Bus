import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardCheck, Pencil, XCircle } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { useAuth } from '../../auth/AuthContext';
import { useAvisos } from '../../componentes/Avisos';
import { Cargando, DialogoConfirmar, EncabezadoPagina } from '../../componentes/Comunes';
import ResumenTutoria from '../../componentes/ResumenTutoria';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export default function DetalleTutoria() {
  const { id } = useParams() as { id: string };
  const { tieneRol } = useAuth();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [cancelando, setCancelando] = useState(false);

  const { data: t, isLoading, error } = useQuery({ queryKey: ['tutoria', id], queryFn: () => repos.tutorias.obtener(id) });

  const cancelar = useMutation({
    mutationFn: (c: string) => repos.aprobaciones.cancelar('tutoria', id, c || undefined),
    onSuccess: () => {
      avisos.exito('Tutoría cancelada.'); setCancelando(false);
      void qc.invalidateQueries({ queryKey: ['tutoria', id] }); void qc.invalidateQueries({ queryKey: ['tutorias'] });
    },
    onError: (e) => { setCancelando(false); avisos.error(e); },
  });

  if (isLoading) return <Cargando />;
  if (error || !t) return <Alert variant="destructive"><AlertDescription>{error ? mensajeDeError(error) : 'No se encontró la tutoría.'}</AlertDescription></Alert>;

  const esAutor = tieneRol('jefe_departamento', 'admin');
  const editable = esAutor && (t.estado === 'registrada' || t.estado === 'devuelta');
  const puedeCancelar = editable || (tieneRol('vicerrectoria') && ['registrada', 'devuelta', 'aprobada'].includes(t.estado));

  return (
    <>
      <EncabezadoPagina
        titulo="Tutoría o supervisión" subtitulo="Todos los datos de la solicitud en un solo lugar."
        acciones={
          <>
            <Button variant="ghost" onClick={() => navegar(-1)}><ArrowLeft />Volver</Button>
            {tieneRol('vicerrectoria') && t.estado === 'registrada' && (
              <Button asChild><Link to={`/aprobaciones/tutoria/${t.id}`}><ClipboardCheck />Revisar y aprobar</Link></Button>
            )}
            {editable && <Button asChild variant="outline"><Link to={`/tutorias/${t.id}/editar`}><Pencil />Editar</Link></Button>}
            {puedeCancelar && <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setCancelando(true)}><XCircle />Cancelar tutoría</Button>}
          </>
        }
      />
      <div className="grid gap-3">
        {t.estado === 'devuelta' && esAutor && <Alert variant="warning"><AlertDescription>Vicerrectoría devolvió esta solicitud. Edítela y guárdela de nuevo para reenviarla.</AlertDescription></Alert>}
        <ResumenTutoria t={t} />
      </div>
      <DialogoConfirmar
        abierto={cancelando} titulo="Cancelar tutoría" colorConfirmar="error" textoConfirmar="Cancelar tutoría"
        mensaje="Esta acción no se puede deshacer." pideComentario comentarioObligatorio={false} etiquetaComentario="Motivo (opcional)"
        ocupado={cancelar.isPending} onCancelar={() => setCancelando(false)} onConfirmar={(c) => cancelar.mutate(c)}
      />
    </>
  );
}

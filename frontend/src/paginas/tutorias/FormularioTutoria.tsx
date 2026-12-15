import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, Info, Plus, Trash2 } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { esquemaTutoria, type FormularioTutoria } from '../../dominio/esquemas';
import type { TutoriaPayload } from '../../dominio/tipos';
import { ahoraIso, diaAIso, diasTutoria, isoADia } from '../../dominio/fechas';
import { programasDeDocente } from '../../dominio/utilidades';
import { useAuth } from '../../auth/AuthContext';
import { useAsignaturas, useCiudades, useDocentes, useObservaciones, usePeriodoActivo, useProgramas } from '../../hooks/useCatalogos';
import { useDebounce } from '../../hooks/useDebounce';
import { useCrearCatalogo } from '../../hooks/useCrearCatalogo';
import { useAvisos } from '../../componentes/Avisos';
import AlertasPanel from '../../componentes/AlertasPanel';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Cargando, EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import { OpcionCaja } from '../../componentes/OpcionCaja';
import { SelectSimple } from '../../componentes/SelectSimple';
import { AgregarDocente } from '../../componentes/DialogoDocente';
import { SelectorMultiple, SelectorUnico, SelectorUnicoCrear } from '../../componentes/Selectores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const VACIO: FormularioTutoria = {
  programaId: '', asignaturaId: '', docenteId: '', ciudades: [], lugar: '', estudiantes: [{ nombre: '', identificacion: '' }],
  fechaSalida: '', fechaRegreso: '', duracionDias: '' as unknown as number, medioTransporte: 'terrestre', observaciones: [], observacionLibre: '',
};

export default function FormularioTutoria() {
  const { id } = useParams();
  const editando = !!id;
  const { usuario, tieneRol } = useAuth();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const avisos = useAvisos();
  const { crearAsignatura } = useCrearCatalogo();
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [agregandoDocente, setAgregandoDocente] = useState(false);
  const duracionManual = useRef(false);

  const { periodo } = usePeriodoActivo();
  const { data: programas = [] } = useProgramas();
  const { data: ciudades = [] } = useCiudades();
  const { data: asignaturas = [] } = useAsignaturas();
  const { data: docentes = [] } = useDocentes();
  const { data: observaciones = [] } = useObservaciones('tutoria');
  const tutoriaQ = useQuery({ queryKey: ['tutoria', id], queryFn: () => repos.tutorias.obtener(id!), enabled: editando });

  const form = useForm<FormularioTutoria>({ resolver: zodResolver(esquemaTutoria) as any, defaultValues: VACIO });
  const { register, control, handleSubmit, watch, setValue, reset, getValues, formState: { errors, isSubmitting } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'estudiantes' });

  const programasPermitidos = useMemo(
    () => programas.filter((p) => p.activo && (tieneRol('admin') || usuario?.programas.includes(p.id))),
    [programas, usuario, tieneRol],
  );

  useEffect(() => {
    if (!editando && programasPermitidos.length === 1 && !getValues('programaId')) setValue('programaId', programasPermitidos[0].id);
  }, [editando, programasPermitidos, getValues, setValue]);

  useEffect(() => {
    const t = tutoriaQ.data;
    if (!t) return;
    duracionManual.current = true;
    reset({
      programaId: t.programaId, asignaturaId: t.asignaturaId, docenteId: t.docenteId, ciudades: t.ciudades.map((c) => c.id), lugar: t.lugar,
      estudiantes: t.estudiantes.map((e) => ({ nombre: e.nombre, identificacion: e.identificacion ?? '' })),
      fechaSalida: isoADia(t.fechaSalida), fechaRegreso: isoADia(t.fechaRegreso), duracionDias: t.duracionDias,
      medioTransporte: t.medioTransporte, observaciones: t.observaciones.map((o) => ({ observacionId: o.observacionId, valor: o.valor })),
      observacionLibre: t.observacionLibre ?? '',
    });
  }, [tutoriaQ.data, reset]);

  const v = watch();

  // La duración se calcula sola mientras el usuario no la ajuste a mano.
  useEffect(() => {
    if (duracionManual.current || !v.fechaSalida || !v.fechaRegreso || v.fechaRegreso < v.fechaSalida) return;
    setValue('duracionDias', diasTutoria(diaAIso(v.fechaSalida), diaAIso(v.fechaRegreso)));
  }, [v.fechaSalida, v.fechaRegreso, setValue]);

  // Alerta informativa de cruce por docente (no bloquea).
  const claveAlerta = useDebounce(
    v.docenteId && v.fechaSalida && v.fechaRegreso && v.fechaRegreso >= v.fechaSalida
      ? JSON.stringify({ tutoriaId: id ?? null, docenteId: v.docenteId, fechaSalida: diaAIso(v.fechaSalida), fechaRegreso: diaAIso(v.fechaRegreso, true) }) : '',
    600,
  );
  const alertaQ = useQuery({
    queryKey: ['alertas-tutoria', claveAlerta], queryFn: () => repos.tutorias.alertas(JSON.parse(claveAlerta)),
    enabled: !!claveAlerta, staleTime: 0, gcTime: 0,
  });

  const seleccionada = (oid: string) => v.observaciones.some((o) => o.observacionId === oid);
  const alternar = (oid: string, activa: boolean) =>
    setValue('observaciones', [...getValues('observaciones').filter((o) => o.observacionId !== oid), ...(activa ? [{ observacionId: oid, valor: null }] : [])]);
  const fijarValor = (oid: string, valor: string) =>
    setValue('observaciones', getValues('observaciones').map((o) => (o.observacionId === oid ? { ...o, valor } : o)));

  const guardar = useMutation({
    mutationFn: (p: TutoriaPayload) => repos.tutorias.guardar(p),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['tutorias'] }); void qc.invalidateQueries({ queryKey: ['tutoria', id] });
      avisos.exito(editando ? 'Tutoría actualizada.' : 'Tutoría registrada. Quedó en espera de aprobación.');
      navegar(`/tutorias/${r.id}`);
    },
    onError: (e) => { setErrorServidor(mensajeDeError(e)); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  });

  const enviar = handleSubmit((d) => {
    setErrorServidor(null);
    guardar.mutate({
      id: id ?? null, programaId: d.programaId, asignaturaId: d.asignaturaId, docenteId: d.docenteId, ciudades: d.ciudades, lugar: d.lugar.trim(),
      estudiantes: d.estudiantes.map((e) => ({ nombre: e.nombre.trim(), identificacion: e.identificacion?.trim() || null })),
      fechaSalida: diaAIso(d.fechaSalida), fechaRegreso: diaAIso(d.fechaRegreso, true), duracionDias: Number(d.duracionDias),
      medioTransporte: d.medioTransporte, observaciones: d.observaciones, observacionLibre: d.observacionLibre?.trim() || null,
    });
  });

  if (editando && tutoriaQ.isLoading) return <Cargando />;
  if (editando && tutoriaQ.data && !['registrada', 'devuelta'].includes(tutoriaQ.data.estado)) {
    return <Alert variant="warning"><AlertDescription>Solo se pueden editar solicitudes registradas o devueltas.</AlertDescription></Alert>;
  }

  const bloqueado = guardar.isPending || isSubmitting;
  const opcionesAsig = asignaturas.filter((a) => a.activo && a.programaId === v.programaId).map((a) => ({ id: a.id, etiqueta: a.nombre }));
  // Solo los docentes agregados al programa elegido (un docente puede estar en varios; el ya elegido se conserva al editar).
  const opcionesDoc = docentes
    .filter((d) => d.activo && (programasDeDocente(d).includes(v.programaId) || d.id === v.docenteId))
    .map((d) => ({ id: d.id, etiqueta: d.nombreCompleto }));

  return (
    <>
    <form onSubmit={enviar} noValidate>
      <EncabezadoPagina titulo={editando ? 'Editar tutoría o supervisión' : 'Nueva tutoría o supervisión'} subtitulo={periodo ? `Periodo académico ${periodo.nombre}` : undefined} />
      <div className="grid max-w-4xl gap-6">
        <Alert variant="info"><Info className="h-4 w-4" /><AlertDescription>Las tutorías y supervisiones nunca usan vehículos institucionales ni pasan por la validación de flota.</AlertDescription></Alert>
        {tutoriaQ.data?.estado === 'devuelta' && tutoriaQ.data.comentarioRevision && (
          <Alert variant="warning"><AlertTriangle className="h-4 w-4" /><AlertDescription><strong>Devuelta por Vicerrectoría:</strong> {tutoriaQ.data.comentarioRevision}</AlertDescription></Alert>
        )}
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}

        <Seccion titulo="Datos" descripcion="Quién se desplaza, a dónde y a qué.">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectorUnico label="Programa" requerido opciones={programasPermitidos.map((p) => ({ id: p.id, etiqueta: p.nombre }))} valor={v.programaId}
              onChange={(pid) => { setValue('programaId', pid, { shouldValidate: true }); setValue('asignaturaId', ''); }}
              error={!!errors.programaId} ayuda={errors.programaId?.message} />
            <SelectorUnicoCrear label="Asignatura" requerido opciones={opcionesAsig} valor={v.asignaturaId} deshabilitado={!v.programaId}
              onChange={(a) => setValue('asignaturaId', a, { shouldValidate: true })} onCrear={(n) => crearAsignatura(v.programaId, n)}
              error={!!errors.asignaturaId} ayuda={errors.asignaturaId?.message ?? (v.programaId ? undefined : 'Seleccione primero el programa.')} />
            <SelectorUnico label="Docente tutor o supervisor" requerido opciones={opcionesDoc} valor={v.docenteId}
              accion={<button type="button" disabled={!v.programaId} onClick={() => setAgregandoDocente((x) => !x)} className="text-sm font-medium text-primary hover:underline disabled:opacity-50 disabled:no-underline">{agregandoDocente ? 'Cancelar' : 'Agregar docente'}</button>}
              onChange={(d) => setValue('docenteId', d, { shouldValidate: true })}
              error={!!errors.docenteId} ayuda={errors.docenteId?.message} />
            <div className="col-span-full empty:hidden">
              <AgregarDocente programaId={v.programaId} abierto={agregandoDocente} onCerrar={() => setAgregandoDocente(false)}
                onCreado={(o) => setValue('docenteId', o.id, { shouldValidate: true })} />
            </div>
            <SelectorMultiple label="Ciudad(es)" requerido opciones={ciudades.map((c) => ({ id: c.id, etiqueta: c.nombre }))} valor={v.ciudades}
              onChange={(ids) => setValue('ciudades', ids, { shouldValidate: true })} error={!!errors.ciudades} ayuda={errors.ciudades?.message} />
            <Campo label="Lugar de tutoría o supervisión" ayuda="Empresa o institución." requerido error={errors.lugar?.message}>
              <Input {...register('lugar')} />
            </Campo>
            <Campo label="Medio de transporte" ayuda="Solo informativo.">
              <SelectSimple value={v.medioTransporte} onChange={(x) => setValue('medioTransporte', x as 'aereo' | 'terrestre')}
                opciones={[{ value: 'terrestre', label: 'Terrestre' }, { value: 'aereo', label: 'Aéreo' }]} />
            </Campo>
          </div>
        </Seccion>

        <Seccion titulo="Fechas">
          <div className="grid gap-4 md:grid-cols-3">
            <Campo label="Fecha de salida" requerido error={errors.fechaSalida?.message}><SelectorFecha min={isoADia(ahoraIso())} value={v.fechaSalida ?? ''} onChange={(x) => setValue('fechaSalida', x, { shouldValidate: true, shouldDirty: true })} /></Campo>
            <Campo label="Fecha de regreso" requerido error={errors.fechaRegreso?.message}><SelectorFecha min={v.fechaSalida || isoADia(ahoraIso())} value={v.fechaRegreso ?? ''} onChange={(x) => setValue('fechaRegreso', x, { shouldValidate: true, shouldDirty: true })} /></Campo>
            <Campo label="Duración (días)" error={errors.duracionDias?.message} ayuda={errors.duracionDias ? undefined : 'Se calcula sola; ajústela en pasos de 0,5 (ej. 2,5).'}>
              <Input type="number" inputMode="decimal" step={0.5} min={0.5} {...register('duracionDias', { onChange: () => { duracionManual.current = true; } })} />
            </Campo>
          </div>
          {alertaQ.data && <div className="mt-4"><AlertasPanel alertas={alertaQ.data.alertas} /></div>}
        </Seccion>

        <Seccion titulo="Estudiantes supervisados" descripcion="Agregue una fila por cada estudiante.">
          <div className="grid gap-3">
            {fields.map((f, i) => (
              <div key={f.id} className="grid gap-3 rounded-lg border bg-muted/30 p-3 md:grid-cols-[1fr_1fr_auto] md:items-start">
                <Campo label={`Nombre (${i + 1})`} requerido error={errors.estudiantes?.[i]?.nombre?.message}>
                  <Input {...register(`estudiantes.${i}.nombre` as const)} />
                </Campo>
                <Campo label="Identificación (opcional)"><Input inputMode="numeric" {...register(`estudiantes.${i}.identificacion` as const)} /></Campo>
                <div className="flex justify-end md:mt-6">
                  <BotonIcono etiqueta="Quitar estudiante" disabled={fields.length === 1} onClick={() => remove(i)}><Trash2 /></BotonIcono>
                </div>
              </div>
            ))}
            {typeof errors.estudiantes?.message === 'string' && <Alert variant="destructive"><AlertDescription>{errors.estudiantes.message}</AlertDescription></Alert>}
            <div><Button type="button" variant="outline" onClick={() => append({ nombre: '', identificacion: '' })}><Plus />Agregar estudiante</Button></div>
          </div>
        </Seccion>

        <Seccion titulo="Observaciones" descripcion="Marque las que apliquen.">
          <div className="grid gap-2">
            {observaciones.map((o) => {
              const marcada = seleccionada(o.id);
              const valor = v.observaciones.find((x) => x.observacionId === o.id)?.valor ?? '';
              return (
                <div key={o.id} className="grid gap-2">
                  <OpcionCaja htmlFor={`obs-${o.id}`}>
                    <Checkbox id={`obs-${o.id}`} checked={marcada} onCheckedChange={(c) => alternar(o.id, c === true)} className="mt-0.5" />
                    <span>{o.texto.replace('{valor}', '___').replace('${valor}', '$___')}</span>
                  </OpcionCaja>
                  {marcada && o.requiereValor && (
                    <Campo label={o.tipoValor === 'moneda' ? 'Valor en COP' : 'Cantidad'} requerido className="ml-4 max-w-[260px]">
                      <Input type="number" inputMode="numeric" value={valor} onChange={(e) => fijarValor(o.id, e.target.value)} />
                    </Campo>
                  )}
                </div>
              );
            })}
          </div>
          <Campo label="Otra observación (opcional)" className="mt-4"><Textarea rows={2} {...register('observacionLibre')} /></Campo>
        </Seccion>

        <div className="sticky bottom-0 z-10 -mx-4 flex justify-end gap-2 border-t bg-background/90 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur max-md:bottom-[calc(3.25rem+env(safe-area-inset-bottom))] md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <Button type="button" variant="ghost" onClick={() => navegar(-1)} disabled={bloqueado}>Cancelar</Button>
          <Button type="submit" size="lg" disabled={bloqueado}>
            {bloqueado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar tutoría'}
          </Button>
        </div>
      </div>
    </form>
    </>
  );
}

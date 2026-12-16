import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, ArrowLeft, CalendarDays, ClipboardCheck, ClipboardList, GraduationCap, ListChecks, MapPin, MessageSquareText, Plus, Route, Trash2, UserRound, Users } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { esquemaTutoria, type FormularioTutoria } from '../../dominio/esquemas';
import type { TutoriaPayload } from '../../dominio/tipos';
import { ahoraIso, diaAIso, diasTutoria, isoADia } from '../../dominio/fechas';
import { nombreDocente, partesDeNombre, programasDeDocente } from '../../dominio/utilidades';
import { useAuth } from '../../auth/AuthContext';
import { useAsignaturas, useCiudades, useDocentes, useObservaciones, usePeriodoActivo, useProgramas } from '../../hooks/useCatalogos';
import { useDebounce } from '../../hooks/useDebounce';
import { useCrearCatalogo } from '../../hooks/useCrearCatalogo';
import { useAvisos } from '../../componentes/Avisos';
import AlertasPanel from '../../componentes/AlertasPanel';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo, ReservaMensajes } from '../../componentes/Campo';
import { Aparece, BarraPasos, EditarPaso, Filas, Grupo, Paso, type DefPaso } from '../../componentes/PasosFormulario';
import { VentanaEnContenido } from '../../componentes/VentanaEnContenido';
import { useSalirSinGuardar } from '../../hooks/useSalirSinGuardar';
import { Cargando, DialogoConfirmar } from '../../componentes/Comunes';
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

const PASOS: DefPaso[] = [
  { titulo: 'La tutoría', icono: GraduationCap }, { titulo: 'Destino y fechas', corto: 'Destino', icono: MapPin }, { titulo: 'Estudiantes', icono: Users },
  { titulo: 'Observaciones', icono: ClipboardList }, { titulo: 'Resumen', icono: ClipboardCheck },
];
/** Campos que valida cada paso antes de avanzar. */
const CAMPOS_PASO: (keyof FormularioTutoria)[][] = [
  ['programaId', 'asignaturaId', 'docenteId'], ['ciudades', 'lugar', 'fechaSalida', 'fechaRegreso', 'duracionDias'], ['estudiantes'], [], [],
];
const pasoDeCampo = (campo: string) => {
  const i = CAMPOS_PASO.findIndex((c) => (c as string[]).includes(campo));
  return i < 0 ? PASOS.length - 2 : i; // observaciones y demás: el paso de Observaciones
};
const FORMATO_DIA = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const dia = (d: string) => (d ? FORMATO_DIA.format(new Date(`${d}T00:00:00`)) : '—');

const ESTUDIANTE_VACIO = { primerNombre: '', segundoNombre: '', primerApellido: '', segundoApellido: '', identificacion: '' };
const VACIO: FormularioTutoria = {
  programaId: '', asignaturaId: '', docenteId: '', ciudades: [], lugar: '', estudiantes: [ESTUDIANTE_VACIO],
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
  const cuerpo = useRef<HTMLDivElement>(null);
  const subir = () => cuerpo.current?.scrollTo({ top: 0, behavior: 'smooth' });
  const [paso, setPaso] = useState(0);
  const [maxPaso, setMaxPaso] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [confirmarEnvio, setConfirmarEnvio] = useState(false);
  const duracionManual = useRef(false);

  const { periodo } = usePeriodoActivo();
  const { data: programas = [] } = useProgramas();
  const { data: ciudades = [] } = useCiudades();
  const { data: asignaturas = [] } = useAsignaturas();
  const { data: docentes = [] } = useDocentes();
  const { data: observaciones = [] } = useObservaciones('tutoria');
  const tutoriaQ = useQuery({ queryKey: ['tutoria', id], queryFn: () => repos.tutorias.obtener(id!), enabled: editando });

  const form = useForm<FormularioTutoria>({ resolver: zodResolver(esquemaTutoria) as any, defaultValues: VACIO });
  const { register, control, handleSubmit, watch, setValue, reset, getValues, trigger, formState: { errors, isSubmitting, isDirty } } = form;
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
      estudiantes: t.estudiantes.map((e) => ({ ...partesDeNombre(e.nombre), identificacion: e.identificacion ?? '' })),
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
    onError: (e) => { setErrorServidor(mensajeDeError(e)); subir(); },
  });

  const enviar = handleSubmit((d) => {
    setErrorServidor(null);
    guardar.mutate({
      id: id ?? null, programaId: d.programaId, asignaturaId: d.asignaturaId, docenteId: d.docenteId, ciudades: d.ciudades, lugar: d.lugar.trim(),
      estudiantes: d.estudiantes.map((e) => ({ nombre: nombreDocente(e), identificacion: e.identificacion?.trim() || null })),
      fechaSalida: diaAIso(d.fechaSalida), fechaRegreso: diaAIso(d.fechaRegreso, true), duracionDias: Number(d.duracionDias),
      medioTransporte: d.medioTransporte, observaciones: d.observaciones, observacionLibre: d.observacionLibre?.trim() || null,
    });
  }, (errs) => { setPaso(Math.min(...Object.keys(errs).map(pasoDeCampo))); }); // si falla la validación final, vuelve al primer paso con errores

  const { cerrar, dialogo: dialogoSalir } = useSalirSinGuardar(isDirty, guardar.isPending || guardar.isSuccess);
  const ultimo = paso === PASOS.length - 1;
  const irA = (i: number) => { setDir(i >= paso ? 1 : -1); setPaso(i); subir(); };
  const siguiente = async () => {
    if (!(await trigger(CAMPOS_PASO[paso], { shouldFocus: true }))) return;
    setMaxPaso((m) => Math.max(m, paso + 1));
    irA(paso + 1);
  };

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

  const opcionesObs = observaciones;
  const conDato = opcionesObs.filter((o) => o.requiereValor && seleccionada(o.id));
  const valorDe = (oid: string) => v.observaciones.find((x) => x.observacionId === oid)?.valor ?? '';
  const textoObs = (o: (typeof observaciones)[number]) => o.texto.replace('{valor}', valorDe(o.id) || '___').replace('${valor}', `$${valorDe(o.id) || '___'}`);

  return (
    <>
    {/* Ventana centrada dentro del área de contenido (la barra lateral queda igual); cerrarla vuelve a la pantalla anterior. */}
    <VentanaEnContenido titulo={editando ? 'Editar tutoría o supervisión' : 'Nueva tutoría o supervisión'} alCerrar={cerrar} bloqueada={bloqueado}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (ultimo) setConfirmarEnvio(true); else void siguiente(); }} noValidate>
          <div className="shrink-0 border-b px-5 pb-4 pt-4 sm:px-7">
            <h1 className="mb-3 pr-10 text-2xl font-bold leading-tight tracking-tight">
              {editando ? 'Editar tutoría o supervisión' : 'Nueva tutoría o supervisión'}
              {periodo && <span className="ml-2 text-base font-normal tracking-normal text-muted-foreground">Periodo {periodo.nombre}</span>}
            </h1>
            <BarraPasos pasos={PASOS} actual={paso} maximo={editando ? PASOS.length - 1 : maxPaso} onIr={irA} />
          </div>
          <ReservaMensajes.Provider value>
          <div ref={cuerpo} className="campos-uniformes grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 py-3.5 sm:px-7">
        {tutoriaQ.data?.estado === 'devuelta' && tutoriaQ.data.comentarioRevision && (
          <Alert variant="warning"><AlertTriangle className="h-4 w-4" /><AlertDescription><strong>Devuelta por Vicerrectoría:</strong> {tutoriaQ.data.comentarioRevision}</AlertDescription></Alert>
        )}
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}

        {paso === 0 && (
        <Paso direccion={dir} titulo="La tutoría">
          <Grupo icono={GraduationCap} titulo="Programa y asignatura">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
              <SelectorUnico label="Programa" requerido opciones={programasPermitidos.map((p) => ({ id: p.id, etiqueta: p.nombre }))} valor={v.programaId}
                onChange={(pid) => { setValue('programaId', pid, { shouldValidate: true }); setValue('asignaturaId', ''); }}
                error={!!errors.programaId} ayuda={errors.programaId?.message} />
              <SelectorUnicoCrear label="Asignatura" requerido opciones={opcionesAsig} valor={v.asignaturaId} deshabilitado={!v.programaId}
                onChange={(a) => setValue('asignaturaId', a, { shouldValidate: true })} onCrear={(n) => crearAsignatura(v.programaId, n)}
                error={!!errors.asignaturaId} ayuda={errors.asignaturaId?.message ?? (v.programaId ? undefined : 'Seleccione primero el programa.')} />
            </div>
          </Grupo>
          <Grupo icono={UserRound} titulo="Docente tutor o supervisor">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
              <SelectorUnico label="Docente" requerido opciones={opcionesDoc} valor={v.docenteId}
                accion={<button type="button" disabled={!v.programaId} onClick={() => setAgregandoDocente((x) => !x)} className="text-sm font-medium text-primary hover:underline disabled:opacity-50 disabled:no-underline">{agregandoDocente ? 'Cancelar' : 'Agregar docente'}</button>}
                onChange={(d) => setValue('docenteId', d, { shouldValidate: true })}
                error={!!errors.docenteId} ayuda={errors.docenteId?.message} />
              <div className="md:col-span-2 empty:hidden">
                <AgregarDocente programaId={v.programaId} abierto={agregandoDocente} onCerrar={() => setAgregandoDocente(false)}
                  onCreado={(o) => setValue('docenteId', o.id, { shouldValidate: true })} />
              </div>
            </div>
          </Grupo>
        </Paso>
        )}

        {paso === 1 && (
        <Paso direccion={dir} titulo="Destino y fechas">
          <Grupo icono={MapPin} titulo="Destino">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
              <SelectorMultiple label="Ciudad(es)" requerido opciones={ciudades.map((c) => ({ id: c.id, etiqueta: c.nombre }))} valor={v.ciudades}
                onChange={(ids) => setValue('ciudades', ids, { shouldValidate: true })} error={!!errors.ciudades} ayuda={errors.ciudades?.message} />
              <Campo label="Lugar (empresa o institución)" requerido error={errors.lugar?.message}>
                <Input {...register('lugar')} />
              </Campo>
              <Campo label="Medio de transporte" ayuda="Solo informativo: nunca usa vehículos de la universidad.">
                <SelectSimple value={v.medioTransporte} onChange={(x) => setValue('medioTransporte', x as 'aereo' | 'terrestre')}
                  opciones={[{ value: 'terrestre', label: 'Terrestre' }, { value: 'aereo', label: 'Aéreo' }]} />
              </Campo>
            </div>
          </Grupo>
          <Grupo icono={CalendarDays} titulo="Fechas">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-3">
              <Campo label="Fecha de salida" requerido error={errors.fechaSalida?.message}><SelectorFecha min={isoADia(ahoraIso())} value={v.fechaSalida ?? ''} onChange={(x) => setValue('fechaSalida', x, { shouldValidate: true, shouldDirty: true })} /></Campo>
              <Campo label="Fecha de regreso" requerido error={errors.fechaRegreso?.message}><SelectorFecha min={v.fechaSalida || isoADia(ahoraIso())} value={v.fechaRegreso ?? ''} onChange={(x) => setValue('fechaRegreso', x, { shouldValidate: true, shouldDirty: true })} /></Campo>
              <Campo label="Duración (días)" error={errors.duracionDias?.message} ayuda={errors.duracionDias ? undefined : 'Se calcula sola; ajuste de 0,5 en 0,5.'}>
                <Input type="number" inputMode="decimal" step={0.5} min={0.5} {...register('duracionDias', { onChange: () => { duracionManual.current = true; } })} />
              </Campo>
            </div>
            {alertaQ.data && <AlertasPanel alertas={alertaQ.data.alertas} />}
          </Grupo>
        </Paso>
        )}

        {paso === 2 && (
        <Paso direccion={dir} titulo="Estudiantes">
          <Grupo icono={Users} titulo="Estudiantes supervisados">
            <div className="grid gap-3">
              {fields.map((f, i) => (
                <div key={f.id} className="grid gap-x-3 gap-y-6 md:grid-cols-[repeat(5,minmax(0,1fr))_auto] md:items-start">
                  <Campo label="Primer nombre" requerido error={errors.estudiantes?.[i]?.primerNombre?.message}><Input aria-label={`Primer nombre del estudiante ${i + 1}`} {...register(`estudiantes.${i}.primerNombre` as const)} /></Campo>
                  <Campo label="Segundo nombre"><Input {...register(`estudiantes.${i}.segundoNombre` as const)} /></Campo>
                  <Campo label="Primer apellido" requerido error={errors.estudiantes?.[i]?.primerApellido?.message}><Input {...register(`estudiantes.${i}.primerApellido` as const)} /></Campo>
                  <Campo label="Segundo apellido"><Input {...register(`estudiantes.${i}.segundoApellido` as const)} /></Campo>
                  <Campo label="Identificación"><Input inputMode="numeric" {...register(`estudiantes.${i}.identificacion` as const)} /></Campo>
                  <div className="flex justify-end md:mt-7">
                    <BotonIcono etiqueta="Quitar estudiante" disabled={fields.length === 1} onClick={() => remove(i)}><Trash2 /></BotonIcono>
                  </div>
                </div>
              ))}
              {typeof errors.estudiantes?.message === 'string' && <p className="text-xs text-destructive">{errors.estudiantes.message}</p>}
              <div><Button type="button" variant="outline" onClick={() => append(ESTUDIANTE_VACIO)}><Plus />Agregar estudiante</Button></div>
            </div>
          </Grupo>
        </Paso>
        )}

        {paso === 3 && (
        <Paso direccion={dir} titulo="Observaciones">
          <Grupo icono={ListChecks} titulo="Condiciones">
            <div className="grid items-stretch gap-3 md:grid-cols-2">
              {opcionesObs.map((o, i) => (
                <Aparece key={o.id} retraso={200 + i * 90} className="h-full">
                <OpcionCaja htmlFor={`obs-${o.id}`} className="h-full items-center">
                  <Checkbox id={`obs-${o.id}`} checked={seleccionada(o.id)} onCheckedChange={(c) => alternar(o.id, c === true)} />
                  <span className="text-[15px]">{o.texto.replace('{valor}', '___').replace('${valor}', '$___')}</span>
                </OpcionCaja>
                </Aparece>
              ))}
            </div>
            {/* Los datos que piden algunas condiciones aparecen juntos, y solo si esa condición está marcada. */}
            {conDato.length > 0 && (
              <div className="grid gap-3 border-t pt-4 animate-in fade-in slide-in-from-top-1 duration-300 md:grid-cols-2">
                {conDato.map((o) => (
                  <Campo key={o.id} label={`${o.texto.replace(/[:\s]*\$?\{valor\}.*$/, '').trim()} · ${o.tipoValor === 'moneda' ? 'valor en COP' : 'cantidad'}`} requerido>
                    <Input type="number" inputMode="numeric" value={valorDe(o.id)} onChange={(e) => fijarValor(o.id, e.target.value)} />
                  </Campo>
                ))}
              </div>
            )}
          </Grupo>
          <Grupo icono={MessageSquareText} titulo="Otra observación (opcional)">
            <Textarea rows={2} aria-label="Otra observación" {...register('observacionLibre')} />
          </Grupo>
        </Paso>
        )}

        {paso === 4 && (
        <Paso direccion={dir} titulo="Resumen">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="grid content-start gap-5">
              <Grupo icono={GraduationCap} titulo="La tutoría" accion={<EditarPaso onClick={() => irA(0)} />}>
                <Filas filas={[
                  ['Programa', programas.find((p) => p.id === v.programaId)?.nombre ?? '—'],
                  ['Asignatura', asignaturas.find((a) => a.id === v.asignaturaId)?.nombre ?? '—'],
                  ['Docente', docentes.find((d) => d.id === v.docenteId)?.nombreCompleto ?? '—'],
                ]} />
              </Grupo>
              <Grupo icono={Users} titulo="Estudiantes" accion={<EditarPaso onClick={() => irA(2)} />}>
                <Filas filas={v.estudiantes.map((e, i): [string, string] => [`${i + 1}`, `${nombreDocente(e) || '—'}${e.identificacion ? ` · ${e.identificacion}` : ''}`])} />
              </Grupo>
            </div>
            <div className="grid content-start gap-5">
              <Grupo icono={Route} titulo="Destino y fechas" accion={<EditarPaso onClick={() => irA(1)} />}>
                <Filas filas={[
                  ['Ciudades', ciudades.filter((c) => v.ciudades.includes(c.id)).map((c) => c.nombre).join(', ') || '—'],
                  ['Lugar', v.lugar || '—'],
                  ['Transporte', v.medioTransporte === 'aereo' ? 'Aéreo' : 'Terrestre'],
                  ['Salida', dia(v.fechaSalida)],
                  ['Regreso', dia(v.fechaRegreso)],
                  ['Duración', v.duracionDias ? `${String(v.duracionDias).replace('.', ',')} días` : '—'],
                ]} />
              </Grupo>
              <Grupo icono={ClipboardList} titulo="Observaciones" accion={<EditarPaso onClick={() => irA(3)} />}>
                <Filas filas={[
                  ['Condiciones', opcionesObs.filter((o) => seleccionada(o.id)).map(textoObs).join(' · ') || 'Ninguna'],
                  ...(v.observacionLibre?.trim() ? [['Otra', v.observacionLibre.trim()] as [string, string]] : []),
                ]} />
              </Grupo>
            </div>
          </div>
        </Paso>
        )}

          </div>
          </ReservaMensajes.Provider>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t bg-muted/30 px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-7">
          {paso === 0 ? (
            <Button type="button" variant="ghost" size="lg" onClick={cerrar} disabled={bloqueado}>Cancelar</Button>
          ) : (
            <Button type="button" variant="ghost" size="lg" onClick={() => irA(paso - 1)} disabled={bloqueado}><ArrowLeft />Atrás</Button>
          )}
          {ultimo ? (
            // Botón distinto (key) y sin type=submit: así el clic que llegó al último paso nunca lo envía por accidente.
            <Button key="enviar" type="button" size="lg" disabled={bloqueado} onClick={() => setConfirmarEnvio(true)}>
              {bloqueado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar tutoría'}
            </Button>
          ) : (
            <Button key="siguiente" type="button" size="lg" onClick={() => void siguiente()}>Siguiente</Button>
          )}
          </div>
        </form>
    </VentanaEnContenido>
    <DialogoConfirmar
      abierto={confirmarEnvio} titulo="Revise antes de enviar" textoConfirmar={editando ? 'Sí, guardar cambios' : 'Sí, registrar tutoría'} textoCancelar="Revisar de nuevo"
      mensaje="Verifique que todos los datos de la solicitud estén correctos. Una vez registrada, queda en espera de aprobación de Vicerrectoría."
      ocupado={bloqueado} onCancelar={() => setConfirmarEnvio(false)} onConfirmar={() => { setConfirmarEnvio(false); void enviar(); }}
    />
    {dialogoSalir}
    </>
  );
}

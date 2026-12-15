import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, ArrowLeft, BookOpen, ClipboardCheck, Pencil, Building2, Bus, CalendarClock, CalendarDays, ClipboardList, GraduationCap, ListChecks, Map as MapaIcono, MapPin, MessageSquareText, Plus, Target, Trash2, Users } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { esquemaSalida, type FormularioSalida } from '../../dominio/esquemas';
import type { LugarDetalle, SalidaPayload } from '../../dominio/tipos';
import { ahoraIso, duracionSalida, inputLocalAIso, isoAInputLocal } from '../../dominio/fechas';
import { programasDeDocente } from '../../dominio/utilidades';
import { useAuth } from '../../auth/AuthContext';
import { useAsignaturas, useDocentes, useObservaciones, usePeriodoActivo, useProgramas } from '../../hooks/useCatalogos';
import { useCrearCatalogo } from '../../hooks/useCrearCatalogo';
import { useTerritorio, type OpcionCiudad } from '../../hooks/useTerritorio';
import { calcularRuta, geocodificarCiudad, textoDuracion, textoKm, type Ruta } from '../../servicios/lugares';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo, ReservaMensajes } from '../../componentes/Campo';
import { Cargando, DialogoConfirmar } from '../../componentes/Comunes';
import { VentanaEnContenido } from '../../componentes/VentanaEnContenido';
import { Aparece, BarraPasos, Grupo, Paso, type DefPaso } from '../../componentes/PasosFormulario';
import { OpcionCaja } from '../../componentes/OpcionCaja';
import { InfoRuta, SelectorLugar } from '../../componentes/SelectorLugar';
import { AgregarDocente } from '../../componentes/DialogoDocente';
import { SelectorMultiple, SelectorMultipleCrear } from '../../componentes/Selectores';
import { SelectorUbicacion } from '../../componentes/SelectorUbicacion';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Textarea } from '@/components/ui/textarea';

const PASOS: DefPaso[] = [
  { titulo: 'La práctica', icono: GraduationCap }, { titulo: 'El destino', icono: MapPin },
  { titulo: 'Fechas y transporte', corto: 'Fechas y viaje', icono: CalendarClock }, { titulo: 'Observaciones', icono: ClipboardList },
  { titulo: 'Resumen', icono: ClipboardCheck },
];
/** Campos que valida cada paso antes de avanzar. */
const CAMPOS_PASO: (keyof FormularioSalida)[][] = [
  ['programas', 'asignaturas', 'docentes', 'numEstudiantes', 'objetivo'], ['ciudades', 'lugar'], ['fechas', 'requiereTransporteInstitucional'], [], [],
];
const pasoDeCampo = (campo: string) => {
  const i = CAMPOS_PASO.findIndex((c) => (c as string[]).includes(campo === 'lugarDetalle' ? 'lugar' : campo));
  return i < 0 ? PASOS.length - 2 : i; // observaciones y demás: el paso de Observaciones
};

const FORMATO_DIA = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const FORMATO_HORA = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' });
/** «7 feb · 9:00 a. m. → 6:00 p. m.» (si cruza de día, muestra el día de regreso). Los valores son fechas locales de Bogotá. */
const rangoFechas = (salida: string, regreso: string) => {
  const s = new Date(salida); const r = new Date(regreso);
  const mismoDia = salida.slice(0, 10) === regreso.slice(0, 10);
  return `${FORMATO_DIA.format(s)} · ${FORMATO_HORA.format(s)} → ${mismoDia ? '' : `${FORMATO_DIA.format(r)} · `}${FORMATO_HORA.format(r)}`;
};

/** Lista ordenada «etiqueta · valor» del resumen: filas separadas por una línea, la etiqueta siempre en la misma columna. */
function Filas({ filas }: { filas: [string, string][] }) {
  return (
    <dl className="divide-y divide-border/70 overflow-hidden rounded-xl bg-background">
      {filas.map(([k, val]) => (
        <div key={k + val} className="grid gap-x-4 px-3.5 py-1.5 sm:grid-cols-[5.5rem_1fr]">
          <dt className="text-sm text-muted-foreground sm:pt-px">{k}</dt>
          <dd className={cn('min-w-0 break-words text-[15px] font-medium leading-snug', k === 'Objetivo' && 'line-clamp-2')} title={k === 'Objetivo' ? val : undefined}>{val}</dd>
        </div>
      ))}
    </dl>
  );
}
const EditarPaso = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"><Pencil className="size-3.5" aria-hidden />Editar</button>
);

const VACIO: FormularioSalida = {
  programas: [], asignaturas: [], ciudades: [], docentes: [], lugar: '', lugarDetalle: null, objetivo: '', numEstudiantes: '' as unknown as number,
  requiereTransporteInstitucional: false, tipoTransporte: 'ninguno', observaciones: [], observacionLibre: '',
  fechas: [{ fechaHoraSalida: '', fechaHoraRegreso: '' }],
};

export default function FormularioSalida() {
  const { id } = useParams();
  const editando = !!id;
  const { usuario, tieneRol } = useAuth();
  const navegar = useNavigate();
  const qc = useQueryClient();
  const avisos = useAvisos();
  const { crearAsignatura } = useCrearCatalogo();
  const cuerpo = useRef<HTMLDivElement>(null);
  const subir = () => cuerpo.current?.scrollTo({ top: 0, behavior: 'smooth' });
  const [paso, setPaso] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [confirmarSalir, setConfirmarSalir] = useState(false);
  const [destinoPendiente, setDestinoPendiente] = useState<string | null>(null); // a dónde iba la persona (p. ej. una opción de la barra lateral)
  const [agregandoDocente, setAgregandoDocente] = useState(false);
  const [confirmarEnvio, setConfirmarEnvio] = useState(false); // «revise los datos» antes de registrar
  const [maxPaso, setMaxPaso] = useState(0);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [opCiudad, setOpCiudad] = useState<OpcionCiudad | null>(null);
  const [creandoCiudad, setCreandoCiudad] = useState(false);

  const { periodo } = usePeriodoActivo();
  const { data: programas = [], isLoading: cargandoProgramas } = useProgramas();
  const { departamentos, opciones: opcionesCiudades, cargando: cargandoCiudades, asegurarCiudad } = useTerritorio();
  const { data: asignaturas = [] } = useAsignaturas();
  const { data: docentes = [] } = useDocentes();
  const { data: observaciones = [] } = useObservaciones('salida');

  const salidaQ = useQuery({ queryKey: ['salida', id], queryFn: () => repos.salidas.obtener(id!), enabled: editando });

  const form = useForm<FormularioSalida>({ resolver: zodResolver(esquemaSalida) as any, defaultValues: VACIO });
  const { register, control, handleSubmit, watch, setValue, reset, getValues, trigger, formState: { errors, isSubmitting, isDirty } } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'fechas' });

  const programasPermitidos = useMemo(
    () => programas.filter((p) => p.activo && (tieneRol('admin') || usuario?.programas.includes(p.id))),
    [programas, usuario, tieneRol],
  );

  // Programa por defecto si el jefe solo tiene uno.
  useEffect(() => {
    if (!editando && programasPermitidos.length === 1 && getValues('programas').length === 0) {
      setValue('programas', [programasPermitidos[0].id]);
    }
  }, [editando, programasPermitidos, getValues, setValue]);

  // Edición: cargar valores existentes.
  useEffect(() => {
    const s = salidaQ.data;
    if (!s) return;
    setOpCiudad(null);
    reset({
      programas: s.programas.map((p) => p.id), asignaturas: s.asignaturas.map((a) => a.id),
      ciudades: s.ciudades.map((c) => c.id), docentes: s.docentes.map((d) => d.id),
      lugar: s.lugar, lugarDetalle: s.lugarDetalle ?? null, objetivo: s.objetivo, numEstudiantes: s.numEstudiantes,
      requiereTransporteInstitucional: s.requiereTransporteInstitucional, tipoTransporte: 'ninguno',
      observaciones: s.observaciones.map((o) => ({ observacionId: o.observacionId, valor: o.valor })),
      observacionLibre: s.observacionLibre ?? '',
      fechas: s.fechas.map((f) => ({ fechaHoraSalida: isoAInputLocal(f.fechaHoraSalida), fechaHoraRegreso: isoAInputLocal(f.fechaHoraRegreso) })),
    });
  }, [salidaQ.data, reset]);

  const v = watch();
  const programasSel = v.programas;
  const requiere = v.requiereTransporteInstitucional;

  // ---------- Destino: ciudad (enlazada al departamento) y lugar con ruta ----------
  const ciudadActual = opCiudad ?? opcionesCiudades.find((o) => o.ciudadId && o.ciudadId === v.ciudades[0]) ?? null;
  const elegirCiudad = async (op: OpcionCiudad) => {
    setOpCiudad(op);
    setCreandoCiudad(true);
    try {
      const ciudadId = await asegurarCiudad(op);
      setValue('ciudades', [ciudadId, ...getValues('ciudades').slice(1)], { shouldValidate: true, shouldDirty: true });
      // Un lugar elegido en el mapa pertenece a la ciudad anterior: se borra; el escrito a mano se conserva.
      const d = getValues('lugarDetalle');
      if (d && !d.manual && d.lat != null) { setValue('lugar', '', { shouldDirty: true }); setValue('lugarDetalle', null); }
    } catch (e) {
      setOpCiudad(null);
      avisos.error(e);
    } finally { setCreandoCiudad(false); }
  };
  const limpiarCiudad = () => {
    setOpCiudad(null);
    setValue('ciudades', getValues('ciudades').slice(1), { shouldValidate: true, shouldDirty: true });
    const d = getValues('lugarDetalle');
    if (d && !d.manual) { setValue('lugar', '', { shouldDirty: true }); setValue('lugarDetalle', null); }
  };

  // Centro de la ciudad: de la librería de municipios o, si no está allí (corregimientos), del buscador de lugares.
  const geoQ = useQuery({
    queryKey: ['geo-ciudad', ciudadActual?.nombre, ciudadActual?.departamento],
    queryFn: ({ signal }) => geocodificarCiudad(ciudadActual!.nombre, ciudadActual!.departamento, signal),
    enabled: !!ciudadActual && ciudadActual.lat == null, staleTime: Infinity, retry: 0,
  });
  const centro = ciudadActual?.lat != null ? { lat: ciudadActual.lat, lng: ciudadActual.lng! } : geoQ.data ?? null;
  const detalle = v.lugarDetalle;
  const destino = detalle?.lat != null && detalle.lng != null ? { lat: detalle.lat, lng: detalle.lng } : centro;
  const claveRuta = destino ? ['ruta', destino.lat.toFixed(4), destino.lng.toFixed(4)] : ['ruta', 'sin-destino'];
  const rutaQ = useQuery({
    queryKey: claveRuta, queryFn: ({ signal }) => calcularRuta(destino!, signal),
    enabled: !!destino, staleTime: Infinity, retry: 1,
  });
  const ruta: Ruta | null = rutaQ.data ?? (detalle?.km != null && detalle.minutos != null ? { km: detalle.km, minutos: detalle.minutos } : null);

  // ---------- Transporte: solo si se requiere; el vehículo lo asigna Vicerrectoría ----------
  const idPorClave = (clave: string) => observaciones.find((o) => o.clave === clave)?.id;
  const seleccionada = (obsId: string) => v.observaciones.some((o) => o.observacionId === obsId);

  const fijarObservacion = (clave: string, activa: boolean, lista = getValues('observaciones')) => {
    const oid = idPorClave(clave);
    if (!oid) return lista;
    const sin = lista.filter((o) => o.observacionId !== oid);
    return activa ? [...sin, { observacionId: oid, valor: null }] : sin;
  };

  // Las observaciones «bus institucional» / «sin bus» siguen a esta pregunta, por eso no se muestran aparte.
  const cambiarRequiere = (si: boolean) => {
    setValue('requiereTransporteInstitucional', si, { shouldValidate: true });
    setValue('tipoTransporte', 'ninguno');
    let lista = fijarObservacion('bus_institucional', si);
    lista = fijarObservacion('sin_bus', !si, lista);
    setValue('observaciones', lista);
  };

  const alternarObservacion = (obsId: string, activa: boolean) => {
    let lista = getValues('observaciones').filter((o) => o.observacionId !== obsId);
    if (activa) lista = [...lista, { observacionId: obsId, valor: null }];
    setValue('observaciones', lista);
  };

  const fijarValor = (obsId: string, valor: string) =>
    setValue('observaciones', getValues('observaciones').map((o) => (o.observacionId === obsId ? { ...o, valor } : o)));

  // ---------- Guardado ----------
  const guardar = useMutation({
    mutationFn: (p: SalidaPayload) => repos.salidas.guardar(p),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['salidas'] });
      void qc.invalidateQueries({ queryKey: ['salida', id] });
      avisos.exito(editando ? 'Solicitud actualizada.' : 'Solicitud registrada. Quedó en espera de aprobación de Vicerrectoría.');
      navegar(`/salidas/${r.id}`);
    },
    onError: (e) => { setErrorServidor(mensajeDeError(e)); subir(); },
  });

  const enviar = handleSubmit(async (d) => {
    setErrorServidor(null);
    // Si la ruta aún se está calculando, se espera un momento (máx. 6 s); si falla, la solicitud se guarda igual, sin distancia.
    let r = ruta;
    if (!r && destino) r = await Promise.race([qc.fetchQuery({ queryKey: claveRuta, queryFn: () => calcularRuta(destino), staleTime: Infinity }), new Promise<null>((ok) => setTimeout(() => ok(null), 6000))]).catch(() => null);
    const lugarDetalle: LugarDetalle | null = destino ? {
      direccion: d.lugarDetalle?.direccion ?? null, lat: d.lugarDetalle?.lat ?? null, lng: d.lugarDetalle?.lng ?? null,
      manual: d.lugarDetalle?.manual === true, aproximado: d.lugarDetalle?.lat == null, km: r?.km ?? null, minutos: r?.minutos ?? null,
    } : null;
    guardar.mutate({
      id: id ?? null, programas: d.programas, asignaturas: d.asignaturas, docentes: d.docentes, ciudades: d.ciudades,
      lugar: d.lugar.trim(), lugarDetalle, objetivo: d.objetivo.trim(), numEstudiantes: Number(d.numEstudiantes),
      requiereTransporteInstitucional: d.requiereTransporteInstitucional,
      tipoTransporte: 'ninguno', // el vehículo lo asigna Vicerrectoría al aprobar
      observaciones: d.observaciones, observacionLibre: d.observacionLibre?.trim() || null,
      fechas: d.fechas.map((f) => ({ fechaHoraSalida: inputLocalAIso(f.fechaHoraSalida), fechaHoraRegreso: inputLocalAIso(f.fechaHoraRegreso) })),
    });
  }, (errs) => { // si falla la validación final, se vuelve al primer paso con errores
    const primero = Math.min(...Object.keys(errs).map(pasoDeCampo));
    setPaso(primero);
  });

  const ultimo = paso === PASOS.length - 1;
  const irA = (i: number) => { setDir(i >= paso ? 1 : -1); setPaso(i); subir(); };
  // Si ya hay datos escritos, cerrar pide confirmar antes de descartarlos.
  const cerrar = () => { if (isDirty) { setDestinoPendiente(null); setConfirmarSalir(true); } else navegar(-1); };

  // Con cambios sin guardar, cualquier enlace de la aplicación (barra lateral, migas, barra inferior) pide confirmar antes de salir.
  useEffect(() => {
    if (!isDirty || guardar.isPending || guardar.isSuccess) return;
    const alClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.origin !== window.location.origin) return;
      if (a.pathname === window.location.pathname) return;
      e.preventDefault(); e.stopPropagation();
      setDestinoPendiente(a.pathname + a.search + a.hash);
      setConfirmarSalir(true);
    };
    const alCerrarPestana = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    document.addEventListener('click', alClic, true);
    window.addEventListener('beforeunload', alCerrarPestana);
    return () => { document.removeEventListener('click', alClic, true); window.removeEventListener('beforeunload', alCerrarPestana); };
  }, [isDirty, guardar.isPending, guardar.isSuccess]);
  const siguiente = async () => {
    if (!(await trigger(CAMPOS_PASO[paso], { shouldFocus: true }))) return;
    setMaxPaso((m) => Math.max(m, paso + 1));
    irA(paso + 1);
  };

  const opcionesProgramas = useMemo(() => programasPermitidos.map((p) => ({ id: p.id, etiqueta: p.nombre })), [programasPermitidos]);
  const opcionesAsig = useMemo(() => asignaturas.filter((a) => a.activo && programasSel.includes(a.programaId)).map((a) => ({ id: a.id, etiqueta: a.nombre })), [asignaturas, programasSel]);
  // Solo los docentes de los programas elegidos (sin mezclar carreras ni facultades); los ya marcados se conservan al editar.
  const opcionesDoc = useMemo(
    () => docentes.filter((d) => d.activo && (programasDeDocente(d).some((p) => programasSel.includes(p)) || v.docentes.includes(d.id))).map((d) => ({ id: d.id, etiqueta: d.nombreCompleto })),
    [docentes, programasSel, v.docentes],
  );
  const opcionesObs = observaciones.filter((o) => !['bus_institucional', 'sin_bus'].includes(o.clave));
  const conDato = opcionesObs.filter((o) => o.requiereValor && seleccionada(o.id));
  const bloqueado = guardar.isPending || isSubmitting || creandoCiudad;

  if (editando && salidaQ.isLoading) return <Cargando />;
  if (editando && salidaQ.data && !['registrada', 'devuelta'].includes(salidaQ.data.estado)) {
    return <Alert variant="warning"><AlertDescription>Solo se pueden editar solicitudes registradas o devueltas.</AlertDescription></Alert>;
  }

  return (
    <>
    {/* Ventana centrada dentro del área de contenido (la barra lateral queda igual); cerrarla vuelve a la pantalla anterior. */}
    <VentanaEnContenido titulo={editando ? 'Editar salida de práctica' : 'Nueva salida de práctica'} alCerrar={cerrar} bloqueada={bloqueado}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (ultimo) setConfirmarEnvio(true); else void siguiente(); }} noValidate>
          <div className="shrink-0 border-b px-5 pb-4 pt-4 sm:px-7">
            <h1 className="mb-3 pr-10 text-2xl font-bold leading-tight tracking-tight">
              {editando ? 'Editar salida de práctica' : 'Nueva salida de práctica'}
              {periodo && <span className="ml-2 text-base font-normal tracking-normal text-muted-foreground">Periodo {periodo.nombre}</span>}
            </h1>
            <BarraPasos pasos={PASOS} actual={paso} maximo={editando ? PASOS.length - 1 : maxPaso} onIr={irA} />
          </div>
          <ReservaMensajes.Provider value>
          <div ref={cuerpo} className="campos-uniformes grid min-h-0 flex-1 content-start gap-4 overflow-y-auto px-5 py-3.5 sm:px-7">
        {salidaQ.data?.estado === 'devuelta' && salidaQ.data.comentarioRevision && (
          <Alert variant="warning"><AlertTriangle className="h-4 w-4" /><AlertDescription><strong>Devuelta por Vicerrectoría:</strong> {salidaQ.data.comentarioRevision}</AlertDescription></Alert>
        )}
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}

        {paso === 0 && (
        <Paso direccion={dir} titulo="La práctica">
          <Grupo icono={BookOpen} titulo="Programa y asignaturas">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
              {programasPermitidos.length === 1 ? (
                // Un jefe de departamento tiene un solo programa: va elegido y no se puede cambiar.
                <Campo label="Programa"><Input readOnly tabIndex={-1} value={programasPermitidos[0].nombre} className="bg-muted/50" /></Campo>
              ) : (
                <SelectorMultiple label="Programa(s)" requerido cargando={cargandoProgramas} opciones={opcionesProgramas} valor={programasSel}
                  onChange={(ids) => setValue('programas', ids, { shouldValidate: true })}
                  error={!!errors.programas} ayuda={errors.programas?.message} />
              )}
              <SelectorMultipleCrear label="Asignatura(s)" requerido opciones={opcionesAsig} valor={v.asignaturas}
                deshabilitado={programasSel.length === 0}
                onChange={(ids) => setValue('asignaturas', ids, { shouldValidate: true })}
                onCrear={(n) => crearAsignatura(programasSel[0], n)}
                error={!!errors.asignaturas} ayuda={errors.asignaturas?.message ?? (programasSel.length ? undefined : 'Seleccione primero el programa.')} />
            </div>
          </Grupo>
          <Grupo icono={Users} titulo="Docentes y estudiantes">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
              <SelectorMultiple label="Docente(s) tutor(es)" requerido opciones={opcionesDoc} valor={v.docentes}
                accion={<button type="button" disabled={programasSel.length === 0} onClick={() => setAgregandoDocente((a) => !a)} className="text-sm font-medium text-primary hover:underline disabled:opacity-50 disabled:no-underline">{agregandoDocente ? 'Cancelar' : 'Agregar docente'}</button>}
                onChange={(ids) => setValue('docentes', ids, { shouldValidate: true })}
                error={!!errors.docentes} ayuda={errors.docentes?.message} />
              <Campo label="Número de estudiantes" requerido error={errors.numEstudiantes?.message}>
                <Input type="number" inputMode="numeric" min={1} {...register('numEstudiantes')} />
              </Campo>
              <div className="md:col-span-2 empty:hidden">
                <AgregarDocente programaId={programasSel[0]} abierto={agregandoDocente} onCerrar={() => setAgregandoDocente(false)}
                  onCreado={(o) => setValue('docentes', [...new Set([...getValues('docentes'), o.id])], { shouldValidate: true })} />
              </div>
            </div>
            <Campo label="Objetivo de la práctica" requerido error={errors.objetivo?.message}>
              <Textarea rows={2} {...register('objetivo')} />
            </Campo>
          </Grupo>
        </Paso>
        )}

        {paso === 1 && (
        <Paso direccion={dir} titulo="El destino">
          <Grupo icono={MapaIcono} titulo="Ciudad">
            <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
              <SelectorUbicacion departamentos={departamentos} opciones={opcionesCiudades} actual={ciudadActual} cargando={cargandoCiudades || creandoCiudad}
                error={errors.ciudades?.message} onElegir={(op) => void elegirCiudad(op)} onLimpiar={limpiarCiudad} />
            </div>
          </Grupo>
          <Grupo icono={Building2} titulo="Lugar de la práctica">
            <Campo label="Lugar" requerido error={errors.lugar?.message}>
              <SelectorLugar valor={v.lugar} detalle={detalle}
                ciudad={centro && ciudadActual ? { nombre: ciudadActual.nombre, ...centro } : null}
                onCambio={(lugar, d) => { setValue('lugar', lugar, { shouldValidate: true, shouldDirty: true }); setValue('lugarDetalle', d, { shouldDirty: true }); }} />
            </Campo>
            <div className="min-h-[5.5rem] -mt-4">{ciudadActual ? <InfoRuta detalle={detalle} ruta={ruta} cargando={(rutaQ.isFetching || geoQ.isFetching) && !ruta} error={rutaQ.isError && !ruta} ciudad={ciudadActual.nombre} /> : (
              <p className="mt-3 text-[13px] text-muted-foreground">Elija la ciudad para ver la distancia desde Valledupar y el tiempo estimado en bus.</p>
            )}</div>
          </Grupo>
        </Paso>
        )}

        {paso === 2 && (
        <Paso direccion={dir} titulo="Fechas y transporte">
          <Grupo icono={CalendarDays} titulo="Fechas">
            <div className="grid gap-3">
              {fields.map((f, i) => {
                const s = v.fechas[i]?.fechaHoraSalida; const r = v.fechas[i]?.fechaHoraRegreso;
                const duracion = s && r && r > s ? duracionSalida(inputLocalAIso(s), inputLocalAIso(r)) : '';
                const e = errors.fechas?.[i];
                return (
                  <div key={f.id} className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-start">
                    <Campo label={`Salida (fecha ${i + 1})`} requerido error={e?.fechaHoraSalida?.message}>
                      <SelectorFecha conHora min={isoAInputLocal(ahoraIso())} value={v.fechas[i]?.fechaHoraSalida ?? ''} onChange={(x) => setValue(`fechas.${i}.fechaHoraSalida` as const, x, { shouldValidate: true, shouldDirty: true })} />
                    </Campo>
                    <Campo label="Regreso estimado" requerido error={e?.fechaHoraRegreso?.message}>
                      <SelectorFecha conHora min={v.fechas[i]?.fechaHoraSalida || isoAInputLocal(ahoraIso())} value={v.fechas[i]?.fechaHoraRegreso ?? ''} onChange={(x) => setValue(`fechas.${i}.fechaHoraRegreso` as const, x, { shouldValidate: true, shouldDirty: true })} />
                    </Campo>
                    <div className="flex items-center justify-between gap-2 md:mt-7">
                      <Badge variant="muted">{duracion ? `Duración: ${duracion}` : 'Duración: —'}</Badge>
                      <BotonIcono etiqueta="Quitar fecha" disabled={fields.length === 1} onClick={() => remove(i)}><Trash2 /></BotonIcono>
                    </div>
                  </div>
                );
              })}
              {typeof errors.fechas?.message === 'string' && <p className="text-xs text-destructive">{errors.fechas.message}</p>}
              {errors.fechas?.root?.message && <p className="text-xs text-destructive">{errors.fechas.root.message}</p>}
              <div><Button type="button" variant="outline" onClick={() => append({ fechaHoraSalida: '', fechaHoraRegreso: '' })}><Plus />Agregar fecha</Button></div>
            </div>
          </Grupo>
          <Grupo icono={Bus} titulo="Transporte">
            <div className="grid gap-2">
              <Label id="lbl-requiere">¿Requiere transporte institucional?</Label>
              <ToggleGroup type="single" aria-labelledby="lbl-requiere" className="flex w-full sm:inline-flex sm:w-fit"
                value={requiere ? 'si' : 'no'} onValueChange={(x) => { if (x) cambiarRequiere(x === 'si'); }}>
                <ToggleGroupItem value="si" className="h-11 flex-1 px-10 text-base sm:flex-none data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary">Sí</ToggleGroupItem>
                <ToggleGroupItem value="no" className="h-11 flex-1 px-10 text-base sm:flex-none">No</ToggleGroupItem>
              </ToggleGroup>
              {/* Retroalimentación junto al control, no en un texto aparte. */}
              <p className="min-h-4 text-[13px] leading-4 text-muted-foreground" aria-live="polite">
                {requiere ? 'Vicerrectoría le asignará el vehículo al aprobar la solicitud.' : 'La salida no usará vehículos de la universidad.'}
              </p>
            </div>
          </Grupo>
        </Paso>
        )}

        {paso === 3 && (
        <Paso direccion={dir} titulo="Observaciones">
          <Grupo icono={ListChecks} titulo="Condiciones de la salida">
            <div className="grid items-stretch gap-3 md:grid-cols-2">
              {opcionesObs.map((o, i) => (
                <Aparece key={o.id} retraso={200 + i * 90} className="h-full">
                <OpcionCaja htmlFor={`obs-${o.id}`} className="h-full items-center">
                  <Checkbox id={`obs-${o.id}`} checked={seleccionada(o.id)} onCheckedChange={(c) => alternarObservacion(o.id, c === true)} />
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
                    <Input type="number" inputMode="numeric" value={v.observaciones.find((x) => x.observacionId === o.id)?.valor ?? ''} onChange={(e) => fijarValor(o.id, e.target.value)} />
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
            <Grupo icono={GraduationCap} titulo="La práctica" accion={<EditarPaso onClick={() => irA(0)} />}>
              <Filas filas={[
                ['Programa', programas.filter((p) => programasSel.includes(p.id)).map((p) => p.nombre).join(', ') || '—'],
                ['Asignaturas', asignaturas.filter((x) => v.asignaturas.includes(x.id)).map((x) => x.nombre).join(', ') || '—'],
                ['Docentes', docentes.filter((d) => v.docentes.includes(d.id)).map((d) => d.nombreCompleto).join(', ') || '—'],
                ['Estudiantes', String(v.numEstudiantes || '—')],
                ['Objetivo', v.objetivo || '—'],
              ]} />
            </Grupo>
              <Grupo icono={ClipboardList} titulo="Observaciones" accion={<EditarPaso onClick={() => irA(3)} />}>
                <Filas filas={[
                  ['Condiciones', opcionesObs.filter((o) => seleccionada(o.id)).map((o) => o.texto.replace('{valor}', v.observaciones.find((x) => x.observacionId === o.id)?.valor ?? '___').replace('${valor}', `$${v.observaciones.find((x) => x.observacionId === o.id)?.valor ?? '___'}`)).join(' · ') || 'Ninguna'],
                  ...(v.observacionLibre?.trim() ? [['Otra', v.observacionLibre.trim()] as [string, string]] : []),
                ]} />
              </Grupo>
            </div>
            <div className="grid content-start gap-5">
              <Grupo icono={MapPin} titulo="El destino" accion={<EditarPaso onClick={() => irA(1)} />}>
                <Filas filas={[
                  ['Ciudad', ciudadActual ? `${ciudadActual.nombre} (${ciudadActual.departamento})` : '—'],
                  ['Lugar', v.lugar || '—'],
                  ['Viaje', ruta ? (ruta.km < 1 ? 'Dentro de Valledupar: sin traslado entre ciudades' : `${textoKm(ruta.km)} · ≈ ${textoDuracion(ruta.minutos)} en bus`) : 'Sin calcular'],
                ]} />
              </Grupo>
              <Grupo icono={CalendarClock} titulo="Fechas y transporte" accion={<EditarPaso onClick={() => irA(2)} />}>
                <Filas filas={[
                  ...v.fechas.map((f, i): [string, string] => [`Fecha ${i + 1}`, f.fechaHoraSalida && f.fechaHoraRegreso ? rangoFechas(f.fechaHoraSalida, f.fechaHoraRegreso) : '—']),
                  ['Transporte', requiere ? 'Con bus institucional' : 'Sin bus institucional'],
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
              {bloqueado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar salida'}
            </Button>
          ) : (
            <Button key="siguiente" type="button" size="lg" onClick={() => void siguiente()}>Siguiente</Button>
          )}
          </div>
        </form>
    </VentanaEnContenido>
    <DialogoConfirmar
      abierto={confirmarEnvio} titulo="Revise antes de enviar" textoConfirmar={editando ? 'Sí, guardar cambios' : 'Sí, registrar salida'} textoCancelar="Revisar de nuevo"
      mensaje="Verifique que todos los datos de la solicitud estén correctos. Una vez registrada, queda en espera de aprobación de Vicerrectoría."
      ocupado={bloqueado} onCancelar={() => setConfirmarEnvio(false)} onConfirmar={() => { setConfirmarEnvio(false); void enviar(); }}
    />
    <DialogoConfirmar
      abierto={confirmarSalir} titulo="¿Salir sin guardar?" colorConfirmar="error" textoConfirmar="Salir sin guardar" textoCancelar="Seguir editando"
      mensaje="Si sale ahora, los cambios que hizo en la solicitud se eliminarán."
      onCancelar={() => setConfirmarSalir(false)}
      onConfirmar={() => { setConfirmarSalir(false); if (destinoPendiente) navegar(destinoPendiente); else navegar(-1); }}
    />
    </>
  );
}

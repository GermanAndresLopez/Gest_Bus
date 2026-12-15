import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, Info, Plus, Trash2 } from 'lucide-react';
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
import { calcularRuta, geocodificarCiudad, type Ruta } from '../../servicios/lugares';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Cargando, EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import { OpcionCaja } from '../../componentes/OpcionCaja';
import { InfoRuta, SelectorLugar } from '../../componentes/SelectorLugar';
import { AgregarDocente } from '../../componentes/DialogoDocente';
import { SelectorMultiple, SelectorMultipleCrear } from '../../componentes/Selectores';
import { SelectorUbicacion } from '../../componentes/SelectorUbicacion';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Textarea } from '@/components/ui/textarea';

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
  const { register, control, handleSubmit, watch, setValue, reset, getValues, formState: { errors, isSubmitting } } = form;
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
    onError: (e) => { setErrorServidor(mensajeDeError(e)); window.scrollTo({ top: 0, behavior: 'smooth' }); },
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
  });

  const opcionesProgramas = useMemo(() => programasPermitidos.map((p) => ({ id: p.id, etiqueta: p.nombre })), [programasPermitidos]);
  const opcionesAsig = useMemo(() => asignaturas.filter((a) => a.activo && programasSel.includes(a.programaId)).map((a) => ({ id: a.id, etiqueta: a.nombre })), [asignaturas, programasSel]);
  // Solo los docentes de los programas elegidos (sin mezclar carreras ni facultades); los ya marcados se conservan al editar.
  const opcionesDoc = useMemo(
    () => docentes.filter((d) => d.activo && (programasDeDocente(d).some((p) => programasSel.includes(p)) || v.docentes.includes(d.id))).map((d) => ({ id: d.id, etiqueta: d.nombreCompleto })),
    [docentes, programasSel, v.docentes],
  );
  const bloqueado = guardar.isPending || isSubmitting || creandoCiudad;

  if (editando && salidaQ.isLoading) return <Cargando />;
  if (editando && salidaQ.data && !['registrada', 'devuelta'].includes(salidaQ.data.estado)) {
    return <Alert variant="warning"><AlertDescription>Solo se pueden editar solicitudes registradas o devueltas.</AlertDescription></Alert>;
  }

  return (
    <>
    <form onSubmit={enviar} noValidate>
      <EncabezadoPagina
        titulo={editando ? 'Editar salida de práctica' : 'Nueva salida de práctica'}
        subtitulo={periodo ? `Periodo académico ${periodo.nombre}` : undefined}
      />
      <div className="grid max-w-3xl gap-5">
        <Alert variant="info"><Info className="h-4 w-4" /><AlertDescription>Registrar la solicitud no aparta el vehículo: lo garantiza la aprobación de Vicerrectoría.</AlertDescription></Alert>
        {salidaQ.data?.estado === 'devuelta' && salidaQ.data.comentarioRevision && (
          <Alert variant="warning"><AlertTriangle className="h-4 w-4" /><AlertDescription><strong>Devuelta por Vicerrectoría:</strong> {salidaQ.data.comentarioRevision}</AlertDescription></Alert>
        )}
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}

        <Seccion titulo="La práctica">
          <div className="grid gap-4 md:grid-cols-2">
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
            <SelectorMultiple label="Docente(s) tutor(es)" requerido opciones={opcionesDoc} valor={v.docentes}
              onChange={(ids) => setValue('docentes', ids, { shouldValidate: true })}
              error={!!errors.docentes} ayuda={errors.docentes?.message} />
            <AgregarDocente programaId={programasSel[0]} deshabilitado={programasSel.length === 0}
              onCreado={(o) => setValue('docentes', [...new Set([...getValues('docentes'), o.id])], { shouldValidate: true })} />
            <Campo label="Número de estudiantes" requerido error={errors.numEstudiantes?.message}>
              <Input type="number" inputMode="numeric" min={1} {...register('numEstudiantes')} />
            </Campo>
          </div>
          <Campo label="Objetivo de la práctica" requerido error={errors.objetivo?.message} className="mt-4">
            <Textarea rows={2} {...register('objetivo')} />
          </Campo>
        </Seccion>

        <Seccion titulo="El destino">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectorUbicacion departamentos={departamentos} opciones={opcionesCiudades} actual={ciudadActual} cargando={cargandoCiudades || creandoCiudad}
              error={errors.ciudades?.message} onElegir={(op) => void elegirCiudad(op)} onLimpiar={limpiarCiudad} />
          </div>
          <Campo label="Lugar de práctica" requerido error={errors.lugar?.message} className="mt-4">
            <SelectorLugar valor={v.lugar} detalle={detalle}
              ciudad={centro && ciudadActual ? { nombre: ciudadActual.nombre, ...centro } : null}
              onCambio={(lugar, d) => { setValue('lugar', lugar, { shouldValidate: true, shouldDirty: true }); setValue('lugarDetalle', d, { shouldDirty: true }); }} />
          </Campo>
          {ciudadActual && <InfoRuta detalle={detalle} ruta={ruta} cargando={(rutaQ.isFetching || geoQ.isFetching) && !ruta} error={rutaQ.isError && !ruta} ciudad={ciudadActual.nombre} />}
        </Seccion>

        <Seccion titulo="Fechas" descripcion="Una por cada salida si es recurrente. Hora de Bogotá.">
          <div className="grid gap-3">
            {fields.map((f, i) => {
              const s = v.fechas[i]?.fechaHoraSalida; const r = v.fechas[i]?.fechaHoraRegreso;
              const duracion = s && r && r > s ? duracionSalida(inputLocalAIso(s), inputLocalAIso(r)) : '';
              const e = errors.fechas?.[i];
              return (
                <div key={f.id} className="grid gap-3 rounded-lg border bg-muted/30 p-3 md:grid-cols-[1fr_1fr_auto] md:items-start">
                  <Campo label={`Salida (fecha ${i + 1})`} requerido error={e?.fechaHoraSalida?.message}>
                    <SelectorFecha conHora min={isoAInputLocal(ahoraIso())} value={v.fechas[i]?.fechaHoraSalida ?? ''} onChange={(x) => setValue(`fechas.${i}.fechaHoraSalida` as const, x, { shouldValidate: true, shouldDirty: true })} />
                  </Campo>
                  <Campo label="Regreso estimado" requerido error={e?.fechaHoraRegreso?.message}>
                    <SelectorFecha conHora min={v.fechas[i]?.fechaHoraSalida || isoAInputLocal(ahoraIso())} value={v.fechas[i]?.fechaHoraRegreso ?? ''} onChange={(x) => setValue(`fechas.${i}.fechaHoraRegreso` as const, x, { shouldValidate: true, shouldDirty: true })} />
                  </Campo>
                  <div className="flex items-center justify-between gap-2 md:mt-6">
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
        </Seccion>

        <Seccion titulo="Transporte">
          <div className="grid gap-2">
            <Label id="lbl-requiere">¿Requiere transporte institucional?</Label>
            <ToggleGroup type="single" aria-labelledby="lbl-requiere" className="flex w-full sm:inline-flex sm:w-fit"
              value={requiere ? 'si' : 'no'} onValueChange={(x) => { if (x) cambiarRequiere(x === 'si'); }}>
              <ToggleGroupItem value="si" className="h-9 flex-1 px-8 sm:flex-none data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary">Sí</ToggleGroupItem>
              <ToggleGroupItem value="no" className="h-9 flex-1 px-8 sm:flex-none">No</ToggleGroupItem>
            </ToggleGroup>
            {/* Retroalimentación junto al control, no en un texto aparte. */}
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {requiere ? 'Vicerrectoría le asignará el vehículo al aprobar la solicitud.' : 'La salida no usará vehículos de la universidad.'}
            </p>
          </div>
        </Seccion>

        <Seccion titulo="Observaciones">
          <div className="grid gap-2 md:grid-cols-2">
            {observaciones.filter((o) => !['bus_institucional', 'sin_bus'].includes(o.clave)).map((o) => {
              const marcada = seleccionada(o.id);
              const valor = v.observaciones.find((x) => x.observacionId === o.id)?.valor ?? '';
              return (
                <div key={o.id} className="grid content-start gap-2">
                  <OpcionCaja htmlFor={`obs-${o.id}`}>
                    <Checkbox id={`obs-${o.id}`} checked={marcada} onCheckedChange={(c) => alternarObservacion(o.id, c === true)} className="mt-0.5" />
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
            {bloqueado ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar solicitud'}
          </Button>
        </div>
      </div>
    </form>
    </>
  );
}

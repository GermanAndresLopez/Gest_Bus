import { SelectorFecha } from '../../componentes/SelectorFecha';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, Info, Loader2, Plus, Trash2 } from 'lucide-react';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { esquemaSalida, type FormularioSalida } from '../../dominio/esquemas';
import type { AlertasPayload, SalidaPayload, TipoTransporte } from '../../dominio/tipos';
import { ahoraIso, duracionSalida, inputLocalAIso, isoAInputLocal } from '../../dominio/fechas';
import { useAuth } from '../../auth/AuthContext';
import { TEXTO_AYUDA_APROBACION } from '../../config';
import { useAsignaturas, useCiudades, useDocentes, useObservaciones, useParametro, usePeriodoActivo, useProgramas } from '../../hooks/useCatalogos';
import { useDebounce } from '../../hooks/useDebounce';
import { useCrearCatalogo } from '../../hooks/useCrearCatalogo';
import { useAvisos } from '../../componentes/Avisos';
import AlertasPanel from '../../componentes/AlertasPanel';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Cargando, EncabezadoPagina, Seccion } from '../../componentes/Comunes';
import { OpcionCaja } from '../../componentes/OpcionCaja';
import { SelectorMultiple, SelectorMultipleCrear } from '../../componentes/Selectores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';

const VACIO: FormularioSalida = {
  programas: [], asignaturas: [], ciudades: [], docentes: [], lugar: '', objetivo: '', numEstudiantes: '' as unknown as number,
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
  const { crearAsignatura, crearDocente } = useCrearCatalogo();
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const eligioTipoManual = useRef(false);

  const { periodo } = usePeriodoActivo();
  const { data: programas = [], isLoading: cargandoProgramas } = useProgramas();
  const { data: ciudades = [] } = useCiudades();
  const { data: asignaturas = [] } = useAsignaturas();
  const { data: docentes = [] } = useDocentes();
  const { data: observaciones = [] } = useObservaciones('salida');
  const permitirSinCupo = useParametro('permitir_registro_sin_cupo', 'true') === 'true';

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
    eligioTipoManual.current = true;
    reset({
      programas: s.programas.map((p) => p.id), asignaturas: s.asignaturas.map((a) => a.id),
      ciudades: s.ciudades.map((c) => c.id), docentes: s.docentes.map((d) => d.id),
      lugar: s.lugar, objetivo: s.objetivo, numEstudiantes: s.numEstudiantes,
      requiereTransporteInstitucional: s.requiereTransporteInstitucional, tipoTransporte: s.tipoTransporte,
      observaciones: s.observaciones.map((o) => ({ observacionId: o.observacionId, valor: o.valor })),
      observacionLibre: s.observacionLibre ?? '',
      fechas: s.fechas.map((f) => ({ fechaHoraSalida: isoAInputLocal(f.fechaHoraSalida), fechaHoraRegreso: isoAInputLocal(f.fechaHoraRegreso) })),
    });
  }, [salidaQ.data, reset]);

  const v = watch();
  const programasSel = v.programas;
  const requiere = v.requiereTransporteInstitucional;
  const tipo = v.tipoTransporte;
  const numEst = Number(v.numEstudiantes) || 0;
  const numDoc = v.docentes.length;

  // ---------- Alertas en tiempo real (el servidor las vuelve a validar al guardar) ----------
  const payloadAlertas: AlertasPayload | null = useMemo(() => {
    const fechasOk = v.fechas.length > 0 && v.fechas.every((f) => f.fechaHoraSalida && f.fechaHoraRegreso && f.fechaHoraRegreso > f.fechaHoraSalida);
    if (!fechasOk || numEst <= 0 || programasSel.length === 0) return null;
    return {
      salidaId: id ?? null, programas: programasSel, ciudades: v.ciudades, numEstudiantes: numEst, numDocentes: numDoc,
      requiereTransporteInstitucional: requiere,
      fechas: v.fechas.map((f) => ({ fechaHoraSalida: inputLocalAIso(f.fechaHoraSalida), fechaHoraRegreso: inputLocalAIso(f.fechaHoraRegreso) })),
    };
  }, [v.fechas, v.ciudades, programasSel, numEst, numDoc, requiere, id]);

  const claveAlertas = useDebounce(payloadAlertas ? JSON.stringify(payloadAlertas) : '', 600);
  const alertasQ = useQuery({
    queryKey: ['alertas-salida', claveAlertas],
    queryFn: () => repos.salidas.alertas(JSON.parse(claveAlertas) as AlertasPayload),
    enabled: !!claveAlertas, staleTime: 0, gcTime: 0,
  });
  const res = claveAlertas ? alertasQ.data : undefined;
  const propioOk = res?.transportePropioPermitido ?? false;
  const externoOk = res?.transporteExternoDisponible ?? false;

  // Ajuste automático del tipo de transporte según lo que permiten las alertas.
  useEffect(() => {
    if (!requiere || !res) return;
    const mejor: TipoTransporte = propioOk ? 'propio' : externoOk ? 'externo' : permitirSinCupo ? 'ninguno' : 'propio';
    if (!eligioTipoManual.current && tipo !== mejor) setValue('tipoTransporte', mejor);
    if (eligioTipoManual.current && tipo === 'propio' && !propioOk) setValue('tipoTransporte', mejor);
    if (eligioTipoManual.current && tipo === 'externo' && !externoOk) setValue('tipoTransporte', mejor);
  }, [res, requiere, propioOk, externoOk, permitirSinCupo, tipo, setValue]);

  // ---------- Observaciones predeterminadas (sincronizadas con el transporte) ----------
  const idPorClave = (clave: string) => observaciones.find((o) => o.clave === clave)?.id;
  const seleccionada = (obsId: string) => v.observaciones.some((o) => o.observacionId === obsId);

  const fijarObservacion = (clave: string, activa: boolean, lista = getValues('observaciones')) => {
    const oid = idPorClave(clave);
    if (!oid) return lista;
    const sin = lista.filter((o) => o.observacionId !== oid);
    return activa ? [...sin, { observacionId: oid, valor: null }] : sin;
  };

  const cambiarRequiere = (si: boolean) => {
    eligioTipoManual.current = false;
    setValue('requiereTransporteInstitucional', si, { shouldValidate: true });
    setValue('tipoTransporte', si ? 'propio' : 'ninguno');
    let lista = fijarObservacion('bus_institucional', si);
    lista = fijarObservacion('sin_bus', !si, lista);
    setValue('observaciones', lista);
  };

  const alternarObservacion = (obsId: string, clave: string, activa: boolean) => {
    let lista = getValues('observaciones').filter((o) => o.observacionId !== obsId);
    if (activa) lista = [...lista, { observacionId: obsId, valor: null }];
    if (clave === 'bus_institucional' && activa) {
      lista = fijarObservacion('sin_bus', false, lista);
      setValue('requiereTransporteInstitucional', true); eligioTipoManual.current = false; setValue('tipoTransporte', 'propio');
    }
    if (clave === 'sin_bus' && activa) {
      lista = fijarObservacion('bus_institucional', false, lista);
      setValue('requiereTransporteInstitucional', false); setValue('tipoTransporte', 'ninguno');
    }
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

  const enviar = handleSubmit((d) => {
    setErrorServidor(null);
    guardar.mutate({
      id: id ?? null, programas: d.programas, asignaturas: d.asignaturas, docentes: d.docentes, ciudades: d.ciudades,
      lugar: d.lugar.trim(), objetivo: d.objetivo.trim(), numEstudiantes: Number(d.numEstudiantes),
      requiereTransporteInstitucional: d.requiereTransporteInstitucional,
      tipoTransporte: d.requiereTransporteInstitucional ? d.tipoTransporte : 'ninguno',
      observaciones: d.observaciones, observacionLibre: d.observacionLibre?.trim() || null,
      fechas: d.fechas.map((f) => ({ fechaHoraSalida: inputLocalAIso(f.fechaHoraSalida), fechaHoraRegreso: inputLocalAIso(f.fechaHoraRegreso) })),
    });
  });

  if (editando && salidaQ.isLoading) return <Cargando />;
  if (editando && salidaQ.data && !['registrada', 'devuelta'].includes(salidaQ.data.estado)) {
    return <Alert variant="warning"><AlertDescription>Solo se pueden editar solicitudes registradas o devueltas.</AlertDescription></Alert>;
  }

  const opcionesProgramas = programasPermitidos.map((p) => ({ id: p.id, etiqueta: p.nombre }));
  const opcionesAsig = asignaturas.filter((a) => a.activo && programasSel.includes(a.programaId)).map((a) => ({ id: a.id, etiqueta: a.nombre }));
  const opcionesDoc = docentes.filter((d) => d.activo).map((d) => ({ id: d.id, etiqueta: d.nombreCompleto }));
  const opcionesCiu = ciudades.map((c) => ({ id: c.id, etiqueta: c.nombre }));
  const bloqueado = guardar.isPending || isSubmitting;

  return (
    <form onSubmit={enviar} noValidate>
      <EncabezadoPagina
        titulo={editando ? 'Editar salida de práctica' : 'Nueva salida de práctica'}
        subtitulo={periodo ? `Periodo académico ${periodo.nombre}` : undefined}
      />
      <div className="grid max-w-4xl gap-6">
        <Alert variant="info"><Info className="h-4 w-4" /><AlertDescription>{TEXTO_AYUDA_APROBACION}</AlertDescription></Alert>
        {salidaQ.data?.estado === 'devuelta' && salidaQ.data.comentarioRevision && (
          <Alert variant="warning"><AlertTriangle className="h-4 w-4" /><AlertDescription><strong>Devuelta por Vicerrectoría:</strong> {salidaQ.data.comentarioRevision}</AlertDescription></Alert>
        )}
        {errorServidor && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{errorServidor}</AlertDescription></Alert>}

        <Seccion titulo="Datos de la práctica" descripcion="Qué se hace, dónde y quién la acompaña.">
          <div className="grid gap-4 md:grid-cols-2">
            <SelectorMultiple label="Programa(s)" requerido cargando={cargandoProgramas} opciones={opcionesProgramas} valor={programasSel}
              onChange={(ids) => setValue('programas', ids, { shouldValidate: true })}
              error={!!errors.programas} ayuda={errors.programas?.message ?? 'Solo los programas que usted tiene asignados.'} />
            <SelectorMultipleCrear label="Asignatura(s)" requerido opciones={opcionesAsig} valor={v.asignaturas}
              deshabilitado={programasSel.length === 0}
              onChange={(ids) => setValue('asignaturas', ids, { shouldValidate: true })}
              onCrear={(n) => crearAsignatura(programasSel[0], n)}
              error={!!errors.asignaturas} ayuda={errors.asignaturas?.message ?? (programasSel.length ? 'Escriba para crear una asignatura nueva.' : 'Seleccione primero el programa.')} />
            <SelectorMultiple label="Ciudad(es) de práctica" requerido opciones={opcionesCiu} valor={v.ciudades}
              onChange={(ids) => setValue('ciudades', ids, { shouldValidate: true })}
              error={!!errors.ciudades} ayuda={errors.ciudades?.message} />
            <Campo label="Lugar de práctica" ayuda="Empresa, institución o sitio." requerido error={errors.lugar?.message}>
              <Input {...register('lugar')} />
            </Campo>
            <Campo label="Número de estudiantes" requerido error={errors.numEstudiantes?.message}>
              <Input type="number" inputMode="numeric" min={1} {...register('numEstudiantes')} />
            </Campo>
            <SelectorMultipleCrear label="Docente(s) tutor(es)" requerido opciones={opcionesDoc} valor={v.docentes}
              onChange={(ids) => setValue('docentes', ids, { shouldValidate: true })}
              onCrear={(n) => crearDocente(programasSel[0], n)}
              error={!!errors.docentes} ayuda={errors.docentes?.message ?? 'Los docentes cuentan para la capacidad del vehículo.'} />
          </div>
          <Campo label="Objetivo de la práctica" requerido error={errors.objetivo?.message} className="mt-4">
            <Textarea rows={3} {...register('objetivo')} />
          </Campo>
        </Seccion>

        <Seccion titulo="Fechas" descripcion="Para salidas recurrentes (por ejemplo, una sesión por mes) agregue una fecha por cada una. Hora de Bogotá.">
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
              <ToggleGroupItem value="si" className="h-9 flex-1 px-8 sm:flex-none">Sí</ToggleGroupItem>
              <ToggleGroupItem value="no" className="h-9 flex-1 px-8 sm:flex-none">No</ToggleGroupItem>
            </ToggleGroup>
          </div>

          {requiere && (
            <div className="mt-5 grid gap-4">
              <p className="rounded-lg bg-muted/50 px-3 py-2.5 text-sm">
                Personas que viajan: <strong>{numEst} estudiantes + {numDoc} docentes = {numEst + numDoc}</strong>
                {res && <> · Capacidad útil de la flota: <strong>{res.capacidadFlotaUtil}</strong></>}
                {res?.vehiculosNecesarios ? <> · Vehículos necesarios: <strong>{res.vehiculosNecesarios}</strong></> : null}
              </p>

              {!payloadAlertas && <Alert variant="info"><Info className="h-4 w-4" /><AlertDescription>Complete programa, número de estudiantes y fechas para verificar la disponibilidad de vehículos.</AlertDescription></Alert>}
              {alertasQ.isFetching && <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Verificando disponibilidad…</div>}
              {alertasQ.isError && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{mensajeDeError(alertasQ.error)}</AlertDescription></Alert>}
              {res && <AlertasPanel alertas={res.alertas} />}

              <div className="grid gap-2">
                <Label id="lbl-tipo">Tipo de transporte</Label>
                <RadioGroup aria-labelledby="lbl-tipo" className="grid gap-2" value={tipo} onValueChange={(x) => { eligioTipoManual.current = true; setValue('tipoTransporte', x as TipoTransporte); }}>
                  <OpcionCaja htmlFor="tipo-propio">
                    <RadioGroupItem id="tipo-propio" value="propio" disabled={!!payloadAlertas && !propioOk} className="mt-0.5" />
                    <span><span className="font-medium">Propio</span><span className="block text-muted-foreground">Vehículos de la universidad.</span></span>
                  </OpcionCaja>
                  {externoOk && (
                    <OpcionCaja htmlFor="tipo-externo">
                      <RadioGroupItem id="tipo-externo" value="externo" className="mt-0.5" />
                      <span><span className="font-medium">Externo</span><span className="block text-muted-foreground">Contrato de transporte activo.</span></span>
                    </OpcionCaja>
                  )}
                  {permitirSinCupo && (
                    <OpcionCaja htmlFor="tipo-ninguno">
                      <RadioGroupItem id="tipo-ninguno" value="ninguno" className="mt-0.5" />
                      <span><span className="font-medium">Guardar sin transporte asignado</span><span className="block text-muted-foreground">Vicerrectoría lo revisará.</span></span>
                    </OpcionCaja>
                  )}
                </RadioGroup>
              </div>

              <div>
                <Badge variant={res?.requiereConductorAdicional ? 'warning' : 'muted'}>
                  {res?.requiereConductorAdicional ? 'Requiere conductor adicional (destino fuera de la región Caribe)' : 'Conductor adicional: no'}
                </Badge>
              </div>
            </div>
          )}
        </Seccion>

        <Seccion titulo="Observaciones" descripcion="Marque las que apliquen.">
          <div className="grid gap-2">
            {observaciones.map((o) => {
              const marcada = seleccionada(o.id);
              const valor = v.observaciones.find((x) => x.observacionId === o.id)?.valor ?? '';
              return (
                <div key={o.id} className="grid gap-2">
                  <OpcionCaja htmlFor={`obs-${o.id}`}>
                    <Checkbox id={`obs-${o.id}`} checked={marcada} onCheckedChange={(c) => alternarObservacion(o.id, o.clave, c === true)} className="mt-0.5" />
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
  );
}

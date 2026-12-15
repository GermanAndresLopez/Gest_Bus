import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { repos } from '../../data';
import type { Recurso } from '../../dominio/tipos';
import { nombreDocente, normalizar } from '../../dominio/utilidades';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '../../componentes/Modal';
import { DialogoConfirmar, EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

type Tipo = 'texto' | 'textoLargo' | 'numero' | 'booleano' | 'fecha' | 'hora' | 'seleccion';
interface CampoCfg {
  nombre: string; etiqueta: string; tipo: Tipo; requerido?: boolean;
  opciones?: { valor: string; etiqueta: string }[];
  fuente?: { recurso: Recurso; etiqueta: string };   // opciones tomadas de otro catálogo
  soloCreacion?: boolean; defecto?: unknown;
}
interface Config { recurso: Recurso; titulo: string; pk: string; campos: CampoCfg[]; ayuda?: string; sinEliminar?: boolean }

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((d, i) => ({ valor: String(i + 1), etiqueta: d }));

const CONFIGS: Config[] = [
  { recurso: 'periodos', titulo: 'Periodos', pk: 'id', ayuda: 'Solo un periodo puede estar activo; al activar uno se desactivan los demás.', campos: [
    { nombre: 'nombre', etiqueta: 'Nombre (ej. 2026-2)', tipo: 'texto', requerido: true },
    { nombre: 'fechaInicio', etiqueta: 'Fecha de inicio', tipo: 'fecha', requerido: true },
    { nombre: 'fechaFin', etiqueta: 'Fecha de fin', tipo: 'fecha', requerido: true },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'booleano', defecto: false }] },
  { recurso: 'facultades', titulo: 'Facultades', pk: 'id', campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
    { nombre: 'sigla', etiqueta: 'Sigla', tipo: 'texto' },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'booleano', defecto: true }] },
  { recurso: 'programas', titulo: 'Programas', pk: 'id', campos: [
    { nombre: 'facultadId', etiqueta: 'Facultad', tipo: 'seleccion', requerido: true, fuente: { recurso: 'facultades', etiqueta: 'nombre' } },
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
    { nombre: 'nivel', etiqueta: 'Nivel', tipo: 'seleccion', requerido: true, defecto: 'pregrado', opciones: [
      { valor: 'pregrado', etiqueta: 'Pregrado' }, { valor: 'especializacion', etiqueta: 'Especialización' }, { valor: 'maestria', etiqueta: 'Maestría' }] },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'booleano', defecto: true }] },
  { recurso: 'asignaturas', titulo: 'Asignaturas', pk: 'id', ayuda: 'Pendiente institucional: cargar el listado oficial de asignaturas.', campos: [
    { nombre: 'programaId', etiqueta: 'Programa', tipo: 'seleccion', requerido: true, fuente: { recurso: 'programas', etiqueta: 'nombre' } },
    { nombre: 'codigo', etiqueta: 'Código', tipo: 'texto' },
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'booleano', defecto: true }] },
  { recurso: 'docentes', titulo: 'Docentes', pk: 'id', ayuda: 'Pendiente institucional: cargar el listado oficial de docentes.', campos: [
    { nombre: 'primerNombre', etiqueta: 'Primer nombre', tipo: 'texto', requerido: true },
    { nombre: 'segundoNombre', etiqueta: 'Segundo nombre', tipo: 'texto' },
    { nombre: 'primerApellido', etiqueta: 'Primer apellido', tipo: 'texto', requerido: true },
    { nombre: 'segundoApellido', etiqueta: 'Segundo apellido', tipo: 'texto' },
    { nombre: 'identificacion', etiqueta: 'Identificación', tipo: 'texto' },
    { nombre: 'correo', etiqueta: 'Correo institucional', tipo: 'texto', requerido: true },
    { nombre: 'programaId', etiqueta: 'Programa (opcional)', tipo: 'seleccion', fuente: { recurso: 'programas', etiqueta: 'nombre' } },
    { nombre: 'activo', etiqueta: 'Activo', tipo: 'booleano', defecto: true }] },
  { recurso: 'departamentos', titulo: 'Departamentos', pk: 'id', ayuda: 'Marque "Región Caribe" para los departamentos de la región: fuera de ella se exige conductor adicional.', campos: [
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true },
    { nombre: 'regionCaribe', etiqueta: 'Región Caribe', tipo: 'booleano', defecto: false }] },
  { recurso: 'ciudades', titulo: 'Ciudades', pk: 'id', campos: [
    { nombre: 'departamentoId', etiqueta: 'Departamento', tipo: 'seleccion', requerido: true, fuente: { recurso: 'departamentos', etiqueta: 'nombre' } },
    { nombre: 'nombre', etiqueta: 'Nombre', tipo: 'texto', requerido: true }] },
  { recurso: 'observaciones', titulo: 'Observaciones', pk: 'id', ayuda: 'Use {valor} en el texto donde va el dato adicional. La clave identifica la regla de negocio y no debe cambiarse.', campos: [
    { nombre: 'clave', etiqueta: 'Clave (identificador)', tipo: 'texto', requerido: true, soloCreacion: true },
    { nombre: 'aplicaA', etiqueta: 'Aplica a', tipo: 'seleccion', requerido: true, defecto: 'salida', opciones: [{ valor: 'salida', etiqueta: 'Salida' }, { valor: 'tutoria', etiqueta: 'Tutoría' }] },
    { nombre: 'texto', etiqueta: 'Texto', tipo: 'textoLargo', requerido: true },
    { nombre: 'tipoValor', etiqueta: 'Tipo de valor (si pide un dato)', tipo: 'seleccion', opciones: [{ valor: '', etiqueta: 'No pide valor' }, { valor: 'entero', etiqueta: 'Número entero' }, { valor: 'moneda', etiqueta: 'Valor en COP' }] },
    { nombre: 'orden', etiqueta: 'Orden', tipo: 'numero', defecto: 0 },
    { nombre: 'activo', etiqueta: 'Activa', tipo: 'booleano', defecto: true }] },
  { recurso: 'horario-laboral', titulo: 'Horario laboral', pk: 'id', ayuda: 'Franjas en hora local de Bogotá. Se usan para contar las horas de revisión del vehículo.', campos: [
    { nombre: 'diaSemana', etiqueta: 'Día', tipo: 'seleccion', requerido: true, opciones: DIAS },
    { nombre: 'horaInicio', etiqueta: 'Hora de inicio', tipo: 'hora', requerido: true },
    { nombre: 'horaFin', etiqueta: 'Hora de fin', tipo: 'hora', requerido: true }] },
  { recurso: 'festivos', titulo: 'Festivos', pk: 'fecha', ayuda: 'Los festivos no cuentan como horas laborales de revisión.', campos: [
    { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'fecha', requerido: true, soloCreacion: true },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'texto', requerido: true }] },
  { recurso: 'parametros', titulo: 'Parámetros', pk: 'clave', sinEliminar: true, ayuda: 'horas_revision, permitir_registro_sin_cupo (true/false), reservas_sg_requieren_aprobacion (true/false), correos de notificación.', campos: [
    { nombre: 'clave', etiqueta: 'Clave', tipo: 'texto', requerido: true, soloCreacion: true },
    { nombre: 'valor', etiqueta: 'Valor', tipo: 'texto', requerido: true },
    { nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'textoLargo' }] },
];

function CatalogoCrud({ config }: { config: Config }) {
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [filtro, setFiltro] = useState('');
  const [fila, setFila] = useState<Record<string, any> | null>(null);
  const [esNuevo, setEsNuevo] = useState(false);
  const [aEliminar, setAEliminar] = useState<Record<string, any> | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['catalogo', config.recurso, 'admin'],
    queryFn: () => repos.catalogos.listar<Record<string, any>>(config.recurso),
  });

  // Catálogos que alimentan los selectores y las etiquetas de la tabla.
  const fuentes = useMemo(() => [...new Set(config.campos.map((c) => c.fuente?.recurso).filter(Boolean))] as Recurso[], [config]);
  const fuentesQ = useQuery({
    queryKey: ['catalogo', 'fuentes', config.recurso],
    queryFn: async (): Promise<Record<string, Record<string, any>[]>> => Object.fromEntries(await Promise.all(fuentes.map(async (r) => [r, await repos.catalogos.listar<Record<string, any>>(r)] as const))),
    enabled: fuentes.length > 0,
  });

  const etiquetaOpcion = (c: CampoCfg, valor: unknown): string => {
    if (valor == null || valor === '') return '';
    if (c.opciones) return c.opciones.find((o) => o.valor === String(valor))?.etiqueta ?? String(valor);
    if (c.fuente) return fuentesQ.data?.[c.fuente.recurso]?.find((x) => x.id === valor)?.[c.fuente.etiqueta] ?? '';
    return String(valor);
  };

  const guardar = useMutation({
    mutationFn: async (f: Record<string, any>) => {
      const datos: Record<string, unknown> = { ...f };
      for (const c of config.campos) {
        if (c.tipo === 'numero' && datos[c.nombre] !== '' && datos[c.nombre] != null) datos[c.nombre] = Number(datos[c.nombre]);
        if (c.tipo === 'seleccion' && c.nombre === 'diaSemana') datos[c.nombre] = Number(datos[c.nombre]);
      }
      if (config.recurso === 'docentes') datos.nombreCompleto = nombreDocente(datos);
      if (config.recurso === 'observaciones') datos.requiereValor = !!datos.tipoValor;
      return repos.catalogos.guardar(config.recurso, datos, esNuevo);
    },
    onSuccess: () => {
      avisos.exito('Guardado.');
      setFila(null);
      void qc.invalidateQueries({ queryKey: ['catalogo'] });
    },
    onError: avisos.error,
  });

  const eliminar = useMutation({
    mutationFn: (f: Record<string, any>) => repos.catalogos.eliminar(config.recurso, String(f[config.pk])),
    onSuccess: () => { avisos.exito('Eliminado.'); setAEliminar(null); void qc.invalidateQueries({ queryKey: ['catalogo'] }); },
    onError: (e) => { setAEliminar(null); avisos.error(e); },
  });

  const nuevo = () => {
    const base: Record<string, any> = {};
    for (const c of config.campos) base[c.nombre] = c.defecto ?? (c.tipo === 'booleano' ? false : '');
    setFila(base); setEsNuevo(true);
  };

  const visibles = data.filter((f) => !filtro || normalizar(JSON.stringify(Object.values(f))).includes(normalizar(filtro)));
  const valido = fila && config.campos.every((c) => !c.requerido || (fila[c.nombre] !== '' && fila[c.nombre] != null));

  const celda = (c: CampoCfg, f: Record<string, any>) => {
    const v = f[c.nombre];
    // Docentes anteriores a la separación del nombre: se muestra su nombre completo en la primera columna.
    if (config.recurso === 'docentes' && c.nombre === 'primerNombre' && !v) return f.nombreCompleto;
    if (c.tipo === 'booleano') return v ? 'Sí' : 'No';
    if (c.tipo === 'hora') return String(v ?? '').slice(0, 5);
    if (c.opciones || c.fuente) return etiquetaOpcion(c, v);
    return v ?? '';
  };

  const colSpan = config.campos.length + 1;

  return (
    <div>
      {config.ayuda && <p className="mb-3 max-w-3xl text-sm text-muted-foreground">{config.ayuda}</p>}
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:w-80">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label={`Buscar en ${config.titulo}`} placeholder="Buscar" className="pl-9" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        </div>
        <Button className="sm:ml-auto" onClick={nuevo}><Plus />Agregar</Button>
      </div>
      <Card className="overflow-hidden">
        <div className="max-h-[60vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10">
              <TableRow>
                {config.campos.map((c) => <TableHead key={c.nombre}>{c.etiqueta}</TableHead>)}
                <TableHead><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <FilasCargando columnas={colSpan} />}
              {visibles.map((f) => (
                <TableRow key={String(f[config.pk])}>
                  {config.campos.map((c) => <TableCell key={c.nombre}>{celda(c, f)}</TableCell>)}
                  <TableCell className="w-px whitespace-nowrap py-1 text-right">
                    <BotonIcono etiqueta="Editar" onClick={() => { setFila({ ...f }); setEsNuevo(false); }}><Pencil /></BotonIcono>
                    {!config.sinEliminar && (
                      <BotonIcono etiqueta="Eliminar" className="text-destructive hover:text-destructive" onClick={() => setAEliminar(f)}><Trash2 /></BotonIcono>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && visibles.length === 0 && <TableRow><TableCell colSpan={colSpan} className="py-8 text-center text-muted-foreground">Sin registros.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Card>

      <Modal open={!!fila} onOpenChange={(a) => { if (!a) setFila(null); }}>
        <ModalContent className="max-h-[90vh] overflow-y-auto">
          <ModalHeader>
            <ModalTitle>{esNuevo ? 'Agregar' : 'Editar'} · {config.titulo}</ModalTitle>
            <ModalDescription className="sr-only">Formulario del catálogo {config.titulo}</ModalDescription>
          </ModalHeader>
          <div className="grid gap-3">
            {fila && config.campos.map((c) => {
              const deshabilitado = !esNuevo && c.soloCreacion;
              if (c.tipo === 'booleano') {
                return (
                  <div key={c.nombre} className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2.5">
                    <Label htmlFor={`cat-${c.nombre}`} className="font-normal">{c.etiqueta}</Label>
                    <Switch id={`cat-${c.nombre}`} checked={!!fila[c.nombre]} onCheckedChange={(v) => setFila({ ...fila, [c.nombre]: v })} />
                  </div>
                );
              }
              if (c.tipo === 'seleccion') {
                const todas = c.opciones ?? (c.fuente ? (fuentesQ.data?.[c.fuente.recurso] ?? []).map((x) => ({ valor: x.id, etiqueta: x[c.fuente!.etiqueta] })) : []);
                // Radix no admite valores vacíos: la opción '' se muestra como la opción "sin selección".
                const vacio = todas.find((o) => o.valor === '')?.etiqueta ?? (c.requerido ? undefined : 'Ninguno');
                return (
                  <Campo key={c.nombre} label={c.etiqueta} requerido={c.requerido}>
                    <SelectSimple value={String(fila[c.nombre] ?? '')} vacio={vacio} disabled={deshabilitado}
                      opciones={todas.filter((o) => o.valor !== '').map((o) => ({ value: o.valor, label: o.etiqueta }))}
                      onChange={(v) => setFila({ ...fila, [c.nombre]: v })} />
                  </Campo>
                );
              }
              if (c.tipo === 'textoLargo') {
                return (
                  <Campo key={c.nombre} label={c.etiqueta} requerido={c.requerido}>
                    <Textarea rows={3} disabled={deshabilitado} value={fila[c.nombre] ?? ''} onChange={(e) => setFila({ ...fila, [c.nombre]: e.target.value })} />
                  </Campo>
                );
              }
              return (
                <Campo key={c.nombre} label={c.etiqueta} requerido={c.requerido}>
                  <Input disabled={deshabilitado} type={c.tipo === 'fecha' ? 'date' : c.tipo === 'hora' ? 'time' : c.tipo === 'numero' ? 'number' : 'text'}
                    value={c.tipo === 'hora' ? String(fila[c.nombre] ?? '').slice(0, 5) : fila[c.nombre] ?? ''}
                    onChange={(e) => setFila({ ...fila, [c.nombre]: e.target.value })} />
                </Campo>
              );
            })}
          </div>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setFila(null)}>Cancelar</Button>
            <Button disabled={!valido || guardar.isPending} onClick={() => fila && guardar.mutate(fila)}>Guardar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <DialogoConfirmar
        abierto={!!aEliminar} titulo="Eliminar registro" colorConfirmar="error" textoConfirmar="Eliminar"
        mensaje="¿Seguro que desea eliminarlo? Si está en uso, el sistema no lo permitirá: en ese caso desactívelo."
        ocupado={eliminar.isPending} onCancelar={() => setAEliminar(null)}
        onConfirmar={() => aEliminar && eliminar.mutate(aEliminar)}
      />
    </div>
  );
}

export default function Catalogos() {
  const [recurso, setRecurso] = useState<Recurso>(CONFIGS[0].recurso);
  const config = CONFIGS.find((c) => c.recurso === recurso) ?? CONFIGS[0];
  return (
    <>
      <EncabezadoPagina titulo="Catálogos y parámetros" subtitulo="Todo lo variable se configura aquí, sin tocar código." />
      <div className="grid gap-6 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="md:hidden">
          <Campo label="Catálogo">
            <SelectSimple value={recurso} onChange={(v) => setRecurso(v as Recurso)} opciones={CONFIGS.map((c) => ({ value: c.recurso, label: c.titulo }))} />
          </Campo>
        </div>
        <nav aria-label="Catálogos" className="hidden md:block">
          <ul className="sticky top-20 grid gap-0.5">
            {CONFIGS.map((c) => (
              <li key={c.recurso}>
                <button
                  type="button" onClick={() => setRecurso(c.recurso)} aria-current={c.recurso === recurso ? 'page' : undefined}
                  className={cn('flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors duration-150 hover:bg-accent', c.recurso === recurso && 'bg-accent font-semibold text-primary')}
                >
                  {c.titulo}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0"><CatalogoCrud key={config.recurso} config={config} /></div>
      </div>
    </>
  );
}

import { useCallback, useRef, useState, type ReactNode } from 'react';
import { nombreDocente, partesDeNombre, type NombreDocente } from '../dominio/utilidades';
import type { Opcion } from './Selectores';
import { useCrearCatalogo } from '../hooks/useCrearCatalogo';
import { Campo } from './Campo';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from './Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Datos = NombreDocente & { correo: string };
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VACIO: Datos = { primerNombre: '', segundoNombre: '', primerApellido: '', segundoApellido: '', correo: '' };

const erroresDe = (d: Datos) => ({
  primerNombre: d.primerNombre.trim() ? '' : 'Escriba el primer nombre.',
  primerApellido: d.primerApellido.trim() ? '' : 'Escriba el primer apellido.',
  correo: CORREO.test(d.correo.trim()) ? '' : 'Escriba un correo institucional válido.',
});

/** Un campo por dato: primer y segundo nombre, primer y segundo apellido y correo institucional. */
function CamposDocente({ datos, setDatos, intento, alEnter }: { datos: Datos; setDatos: (d: Datos) => void; intento: boolean; alEnter: () => void }) {
  const errores = erroresDe(datos);
  const campo = (k: keyof Datos, etiqueta: string, requerido: boolean, extra?: { tipo?: string; ph?: string }) => (
    <Campo label={etiqueta} requerido={requerido} error={intento ? errores[k as keyof typeof errores] || undefined : undefined}>
      <Input type={extra?.tipo ?? 'text'} placeholder={extra?.ph} value={datos[k]} onChange={(e) => setDatos({ ...datos, [k]: e.target.value })}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); alEnter(); } }} />
    </Campo>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {campo('primerNombre', 'Primer nombre', true)}
      {campo('segundoNombre', 'Segundo nombre', false)}
      {campo('primerApellido', 'Primer apellido', true)}
      {campo('segundoApellido', 'Segundo apellido', false)}
      <div className="sm:col-span-2">{campo('correo', 'Correo institucional', true, { tipo: 'email', ph: 'nombre@unicesar.edu.co' })}</div>
    </div>
  );
}

/** Panel dentro del formulario: «¿No está en la lista?» abre los campos del docente y, al agregarlo, queda seleccionado. */
export function AgregarDocente({ programaId, deshabilitado, onCreado }: { programaId: string | undefined; deshabilitado?: boolean; onCreado: (o: Opcion) => void }) {
  const { crearDocente } = useCrearCatalogo();
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState<Datos>(VACIO);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);

  const cerrar = () => { setAbierto(false); setDatos(VACIO); setIntento(false); };
  const guardar = async () => {
    setIntento(true);
    const e = erroresDe(datos);
    if (e.primerNombre || e.primerApellido || e.correo) return;
    setGuardando(true);
    try { onCreado(await crearDocente(programaId, datos)); cerrar(); } catch { /* ya se avisó del error */ } finally { setGuardando(false); }
  };

  if (!abierto) {
    return (
      <div className="col-span-full -mt-1">
        <Button type="button" variant="link" size="sm" className="h-auto px-0" disabled={deshabilitado} onClick={() => setAbierto(true)}>
          ¿No está en la lista? Agregar docente
        </Button>
      </div>
    );
  }
  return (
    <fieldset className="col-span-full grid gap-3 rounded-xl border bg-muted/30 p-4">
      <legend className="px-1 text-sm font-medium">Nuevo docente</legend>
      <CamposDocente datos={datos} setDatos={setDatos} intento={intento} alEnter={() => void guardar()} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={cerrar}>Cancelar</Button>
        <Button type="button" disabled={guardando} onClick={() => void guardar()}>Agregar docente</Button>
      </div>
    </fieldset>
  );
}

/**
 * Diálogo para agregar un docente con primer y segundo nombre, primer y segundo apellido y correo institucional.
 * `pedirDocente` lo abre (con lo que se haya escrito ya repartido en los campos) y resuelve con la opción creada;
 * si se cancela, se rechaza sin mensaje.
 */
export function useDialogoDocente(): { pedirDocente: (programaId: string | undefined, texto?: string) => Promise<Opcion>; dialogo: ReactNode } {
  const { crearDocente } = useCrearCatalogo();
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState<Datos>(VACIO);
  const [guardando, setGuardando] = useState(false);
  const [intento, setIntento] = useState(false);
  const pendiente = useRef<{ programaId?: string; ok: (o: Opcion) => void; no: (e: unknown) => void } | null>(null);

  const pedirDocente = useCallback((programaId: string | undefined, texto = '') => new Promise<Opcion>((ok, no) => {
    pendiente.current = { programaId, ok, no };
    setDatos({ ...VACIO, ...partesDeNombre(texto) });
    setIntento(false);
    setAbierto(true);
  }), []);

  const cancelar = () => { setAbierto(false); pendiente.current?.no(new Error('cancelado')); pendiente.current = null; };

  const valido = !Object.values(erroresDe(datos)).some(Boolean);

  const guardar = async () => {
    setIntento(true);
    if (!valido || !pendiente.current) return;
    setGuardando(true);
    try {
      const op = await crearDocente(pendiente.current.programaId, datos);
      setAbierto(false);
      pendiente.current.ok(op);
      pendiente.current = null;
    } catch { /* crearDocente ya mostró el error: el diálogo sigue abierto para corregir */ } finally { setGuardando(false); }
  };

  const dialogo = (
    <Modal open={abierto} onOpenChange={(a) => { if (!a) cancelar(); }}>
      <ModalContent className="max-h-[90vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>Agregar docente</ModalTitle>
          <ModalDescription>
            {nombreDocente(datos) ? `Se registrará como «${nombreDocente(datos)}». ` : ''}Si ya existe en otro programa, se suma a este sin duplicarlo.
          </ModalDescription>
        </ModalHeader>
        <CamposDocente datos={datos} setDatos={setDatos} intento={intento} alEnter={() => void guardar()} />
        <ModalFooter>
          <Button variant="ghost" onClick={cancelar}>Cancelar</Button>
          <Button disabled={guardando} onClick={() => void guardar()}>Agregar</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );

  return { pedirDocente, dialogo };
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { repos } from '../../data';
import type { Rol, Usuario } from '../../dominio/tipos';
import { ETIQUETA_ROL } from '../../dominio/utilidades';
import { useProgramas } from '../../hooks/useCatalogos';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { Campo } from '../../componentes/Campo';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '../../componentes/Modal';
import { EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { SelectorMultiple } from '../../componentes/Selectores';
import { SelectSimple } from '../../componentes/SelectSimple';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type Edicion = Partial<Usuario> & { password?: string };
const ROLES = Object.keys(ETIQUETA_ROL) as Rol[];

export default function Usuarios() {
  const qc = useQueryClient();
  const avisos = useAvisos();
  const [u, setU] = useState<Edicion | null>(null);
  const { data: programas = [] } = useProgramas();
  const { data: usuarios = [], isLoading } = useQuery({ queryKey: ['usuarios'], queryFn: () => repos.usuarios.listar() });

  const guardar = useMutation({
    mutationFn: (x: Edicion) => repos.usuarios.guardar({
      id: x.id, nombre: x.nombre!.trim(), correo: x.correo!.trim(), rol: x.rol!, activo: x.activo !== false,
      programas: x.rol === 'jefe_departamento' ? x.programas ?? [] : [], password: x.password || undefined,
    }),
    onSuccess: () => { avisos.exito('Usuario guardado.'); setU(null); void qc.invalidateQueries({ queryKey: ['usuarios'] }); },
    onError: avisos.error,
  });

  const nombrePrograma = (id: string) => programas.find((p) => p.id === id)?.nombre ?? id;
  const esNuevo = !u?.id;
  const valido = !!u && !!u.nombre?.trim() && !!u.correo?.trim() && !!u.rol
    && (u.rol !== 'jefe_departamento' || (u.programas?.length ?? 0) > 0)
    && (!esNuevo || (u.password?.length ?? 0) >= 8);

  return (
    <>
      <EncabezadoPagina titulo="Usuarios" subtitulo="Asigne el rol y, para jefes de departamento, uno o varios programas."
        acciones={<Button onClick={() => setU({ rol: 'jefe_departamento', activo: true, programas: [] })}><Plus />Nuevo usuario</Button>} />
      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead><TableHead>Correo</TableHead><TableHead>Rol</TableHead>
              <TableHead>Programas</TableHead><TableHead>Estado</TableHead><TableHead><span className="sr-only">Editar</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <FilasCargando columnas={6} />}
            {usuarios.map((x) => (
              <TableRow key={x.id}>
                <TableCell className="font-medium">{x.nombre}</TableCell>
                <TableCell className="text-muted-foreground">{x.correo}</TableCell>
                <TableCell>{ETIQUETA_ROL[x.rol]}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {x.programas.map((p) => <Badge key={p} variant="outline" className="font-normal">{nombrePrograma(p)}</Badge>)}
                  </div>
                </TableCell>
                <TableCell><Badge variant={x.activo ? 'success' : 'muted'}>{x.activo ? 'Activo' : 'Inactivo'}</Badge></TableCell>
                <TableCell className="w-px py-1"><BotonIcono etiqueta={`Editar ${x.nombre}`} onClick={() => setU({ ...x })}><Pencil /></BotonIcono></TableCell>
              </TableRow>
            ))}
            {!isLoading && usuarios.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No hay usuarios.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>

      <Modal open={!!u} onOpenChange={(a) => { if (!a) setU(null); }}>
        <ModalContent>
          <ModalHeader>
            <ModalTitle>{esNuevo ? 'Nuevo usuario' : 'Editar usuario'}</ModalTitle>
            <ModalDescription>El rol define qué puede ver y hacer en el sistema.</ModalDescription>
          </ModalHeader>
          {u && (
            <div className="grid gap-3">
              <Campo label="Nombre" requerido><Input autoComplete="name" value={u.nombre ?? ''} onChange={(e) => setU({ ...u, nombre: e.target.value })} /></Campo>
              <Campo label="Correo" requerido><Input type="email" autoComplete="off" value={u.correo ?? ''} onChange={(e) => setU({ ...u, correo: e.target.value })} /></Campo>
              <Campo label="Rol" requerido>
                <SelectSimple value={u.rol ?? ''} onChange={(r) => setU({ ...u, rol: r as Rol })} opciones={ROLES.map((r) => ({ value: r, label: ETIQUETA_ROL[r] }))} />
              </Campo>
              {u.rol === 'jefe_departamento' && (
                <SelectorMultiple label="Programas asignados" requerido opciones={programas.filter((p) => p.activo).map((p) => ({ id: p.id, etiqueta: p.nombre }))}
                  valor={u.programas ?? []} onChange={(ids) => setU({ ...u, programas: ids })} />
              )}
              <Campo label={esNuevo ? 'Contraseña inicial' : 'Nueva contraseña'} requerido={esNuevo}
                ayuda={esNuevo ? 'Mínimo 8 caracteres.' : 'Déjela vacía para conservar la actual.'}>
                <Input type="password" autoComplete="new-password" value={u.password ?? ''} onChange={(e) => setU({ ...u, password: e.target.value })} />
              </Campo>
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2.5">
                <Label htmlFor="usuario-activo" className="font-normal">Usuario activo</Label>
                <Switch id="usuario-activo" checked={u.activo !== false} onCheckedChange={(activo) => setU({ ...u, activo })} />
              </div>
            </div>
          )}
          <ModalFooter>
            <Button variant="ghost" onClick={() => setU(null)}>Cancelar</Button>
            <Button disabled={!valido || guardar.isPending} onClick={() => u && guardar.mutate(u)}>Guardar</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

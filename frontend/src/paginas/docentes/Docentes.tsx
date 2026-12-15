import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, UserMinus } from 'lucide-react';
import { repos } from '../../data';
import type { Docente } from '../../dominio/tipos';
import { normalizar, programasDeDocente } from '../../dominio/utilidades';
import { useAuth } from '../../auth/AuthContext';
import { useAvisos } from '../../componentes/Avisos';
import { BotonIcono } from '../../componentes/BotonIcono';
import { DialogoConfirmar, EncabezadoPagina, FilasCargando } from '../../componentes/Comunes';
import { SelectSimple } from '../../componentes/SelectSimple';
import { useDialogoDocente } from '../../componentes/DialogoDocente';
import { useDocentes, useProgramas } from '../../hooks/useCatalogos';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

/** Docentes de los programas del jefe: agrega (crea o suma uno existente) y quita de la lista del programa. */
export default function Docentes() {
  const qc = useQueryClient();
  const avisos = useAvisos();
  const { usuario, tieneRol } = useAuth();
  const { data: docentes = [], isLoading } = useDocentes();
  const { data: programas = [] } = useProgramas();
  const { pedirDocente, dialogo } = useDialogoDocente();

  const misProgramas = useMemo(
    () => programas.filter((p) => p.activo && (tieneRol('admin') || usuario?.programas.includes(p.id))),
    [programas, usuario, tieneRol],
  );
  const [programaSel, setProgramaSel] = useState<string>('');
  const programaId = programaSel || misProgramas[0]?.id || '';

  const [filtro, setFiltro] = useState('');
  const [aQuitar, setAQuitar] = useState<Docente | null>(null);

  const visibles = useMemo(
    () => docentes
      .filter((d) => programasDeDocente(d).includes(programaId))
      .filter((d) => !filtro || normalizar(d.nombreCompleto).includes(normalizar(filtro))),
    [docentes, programaId, filtro],
  );

  const agregar = () => { pedirDocente(programaId).then(() => qc.invalidateQueries({ queryKey: ['catalogo', 'docentes'] }), () => undefined); };

  const quitar = useMutation({
    mutationFn: (d: Docente) => repos.catalogos.quitarDocente(d.id, programaId),
    onSuccess: (_, d) => {
      qc.setQueryData<Docente[]>(['catalogo', 'docentes'], (a = []) => a.map((x) => (x.id === d.id
        ? { ...x, programaIds: (x.programaIds ?? []).filter((p) => p !== programaId), programaId: x.programaId === programaId ? null : x.programaId }
        : x)));
      avisos.exito(`«${d.nombreCompleto}» ya no aparece en este programa.`);
      setAQuitar(null);
    },
    onError: (e) => { setAQuitar(null); avisos.error(e); },
  });

  return (
    <>
      <EncabezadoPagina titulo="Docentes" subtitulo="Los docentes que aparecen al registrar salidas y tutorías de su programa." />
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        {misProgramas.length > 1 && (
          <div className="sm:w-72">
            <SelectSimple value={programaId} onChange={setProgramaSel} opciones={misProgramas.map((p) => ({ value: p.id, label: p.nombre }))} />
          </div>
        )}
        <div className="relative sm:w-80">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Buscar docente" placeholder="Buscar" className="pl-9" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        </div>
        <Button className="sm:ml-auto" disabled={!programaId} onClick={agregar}><Plus />Agregar docente</Button>
      </div>

      <Card className="overflow-hidden">
        <div className="max-h-[65vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10">
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead className="hidden sm:table-cell">Correo</TableHead>
                <TableHead><span className="sr-only">Acciones</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <FilasCargando columnas={3} />}
              {visibles.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.nombreCompleto}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{d.correo ?? ''}</TableCell>
                  <TableCell className="w-px whitespace-nowrap py-1 text-right">
                    <BotonIcono etiqueta="Quitar del programa" className="text-destructive hover:text-destructive" onClick={() => setAQuitar(d)}><UserMinus /></BotonIcono>
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && visibles.length === 0 && <TableRow><TableCell colSpan={3} className="py-8 text-center text-muted-foreground">Este programa aún no tiene docentes.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </Card>

      {dialogo}

      <DialogoConfirmar
        abierto={!!aQuitar} titulo="Quitar docente" colorConfirmar="error" textoConfirmar="Quitar"
        mensaje={`«${aQuitar?.nombreCompleto ?? ''}» dejará de aparecer en las listas de este programa. Seguirá en los demás programas donde esté y en las salidas ya registradas.`}
        ocupado={quitar.isPending} onCancelar={() => setAQuitar(null)}
        onConfirmar={() => aQuitar && quitar.mutate(aQuitar)}
      />
    </>
  );
}

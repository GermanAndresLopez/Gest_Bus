import { useQueryClient } from '@tanstack/react-query';
import { nombreDocente, normalizar, programasDeDocente, type NombreDocente } from '../dominio/utilidades';
import { repos } from '../data';
import { ErrorNegocio } from '../data/errores';
import type { Asignatura, Docente } from '../dominio/tipos';
import type { Opcion } from '../componentes/Selectores';
import { useAvisos } from '../componentes/Avisos';

/** "Crear si no existe" para asignaturas y docentes, con detección de duplicados sin tildes ni mayúsculas. */
export function useCrearCatalogo() {
  const qc = useQueryClient();
  const avisos = useAvisos();

  const crearAsignatura = async (programaId: string | undefined, nombre: string): Promise<Opcion> => {
    try {
      if (!programaId) throw new ErrorNegocio('VALIDACION', 'Seleccione primero el programa para poder crear la asignatura.');
      // Primero en la lista ya cargada (instantáneo); solo si no está se consulta el servidor.
      const n = normalizar(nombre);
      const local = qc.getQueryData<Asignatura[]>(['catalogo', 'asignaturas'])?.find((a) => a.programaId === programaId && normalizar(a.nombre) === n);
      const existente = local ?? await repos.catalogos.buscarExistente('asignaturas', nombre, programaId);
      if (existente) {
        avisos.info(`«${existente.nombre}» ya existía: se seleccionó la existente.`);
        return { id: existente.id, etiqueta: existente.nombre };
      }
      const nueva = await repos.catalogos.guardar<Asignatura>('asignaturas', { programaId, nombre: nombre.trim(), activo: true }, true);
      qc.setQueryData<Asignatura[]>(['catalogo', 'asignaturas'], (a = []) => [...a, nueva]); // aparece al instante, sin esperar otra descarga
      avisos.exito(`Asignatura «${nueva.nombre}» creada.`);
      return { id: nueva.id, etiqueta: nueva.nombre };
    } catch (e) {
      avisos.error(e);
      throw e;
    }
  };

  const crearDocente = async (programaId: string | undefined, datos: NombreDocente & { correo: string }): Promise<Opcion> => {
    try {
      const nombre = nombreDocente(datos);
      const n = normalizar(nombre);
      const local = qc.getQueryData<Docente[]>(['catalogo', 'docentes'])?.find((d) => normalizar(d.nombreCompleto) === n);
      const existente = local ?? await repos.catalogos.buscarExistente('docentes', nombre);
      if (existente) {
        // Un docente puede estar en varios programas: si ya existía, se agrega a la lista de este programa.
        const ya = !programaId || programasDeDocente(existente).includes(programaId);
        if (!ya && programaId) {
          await repos.catalogos.vincularDocente(existente.id, programaId);
          qc.setQueryData<Docente[]>(['catalogo', 'docentes'], (a = []) => a.map((d) => (d.id === existente.id ? { ...d, programaIds: [...(d.programaIds ?? []), programaId] } : d)));
          avisos.info(`«${existente.nombreCompleto}» ya existía: se agregó a este programa y quedó seleccionado.`);
        } else avisos.info(`«${existente.nombreCompleto}» ya estaba en este programa: se seleccionó.`);
        return { id: existente.id, etiqueta: existente.nombreCompleto };
      }
      const nuevo = await repos.catalogos.guardar<Docente>('docentes', { ...datos, correo: datos.correo.trim(), nombreCompleto: nombre, programaId: programaId ?? null, activo: true }, true);
      const conPrograma = { ...nuevo, programaIds: programaId ? [programaId] : [] };
      qc.setQueryData<Docente[]>(['catalogo', 'docentes'], (a = []) => [...a, conPrograma]);
      avisos.exito(`Docente «${nuevo.nombreCompleto}» creado.`);
      return { id: nuevo.id, etiqueta: nuevo.nombreCompleto };
    } catch (e) {
      avisos.error(e);
      throw e;
    }
  };

  return { crearAsignatura, crearDocente };
}

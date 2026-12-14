import { useQuery } from '@tanstack/react-query';
import { repos } from '../data';
import type {
  Asignatura, Ciudad, Departamento, Docente, Facultad, Observacion, Parametro, Periodo, Programa, Vehiculo,
} from '../dominio/tipos';

const LARGO = { staleTime: 5 * 60_000 };

export const usePeriodos = () => useQuery({ queryKey: ['catalogo', 'periodos'], queryFn: () => repos.catalogos.listar<Periodo>('periodos'), ...LARGO });
export const useFacultades = () => useQuery({ queryKey: ['catalogo', 'facultades'], queryFn: () => repos.catalogos.listar<Facultad>('facultades'), ...LARGO });
export const useProgramas = () => useQuery({ queryKey: ['catalogo', 'programas'], queryFn: () => repos.catalogos.listar<Programa>('programas'), ...LARGO });
export const useDepartamentos = () => useQuery({ queryKey: ['catalogo', 'departamentos'], queryFn: () => repos.catalogos.listar<Departamento>('departamentos'), ...LARGO });
export const useCiudades = () => useQuery({ queryKey: ['catalogo', 'ciudades'], queryFn: () => repos.catalogos.listar<Ciudad>('ciudades'), ...LARGO });
export const useVehiculos = () => useQuery({ queryKey: ['vehiculos'], queryFn: () => repos.flota.vehiculos(), ...LARGO });

export const useAsignaturas = () =>
  useQuery({ queryKey: ['catalogo', 'asignaturas'], queryFn: () => repos.catalogos.listar<Asignatura>('asignaturas'), staleTime: 30_000 });
export const useDocentes = () =>
  useQuery({ queryKey: ['catalogo', 'docentes'], queryFn: () => repos.catalogos.listar<Docente>('docentes'), staleTime: 30_000 });

export const useObservaciones = (aplicaA: 'salida' | 'tutoria') =>
  useQuery({
    queryKey: ['catalogo', 'observaciones', aplicaA],
    queryFn: async () => (await repos.catalogos.listar<Observacion>('observaciones', { aplicaA, activo: true })),
    ...LARGO,
  });

export const useParametros = () =>
  useQuery({ queryKey: ['catalogo', 'parametros'], queryFn: () => repos.catalogos.listar<Parametro>('parametros'), ...LARGO });

export function usePeriodoActivo() {
  const q = usePeriodos();
  return { ...q, periodo: q.data?.find((p) => p.activo) };
}

/** Valor de un parámetro del sistema (con valor por defecto). */
export function useParametro(clave: string, defecto: string): string {
  const { data } = useParametros();
  return data?.find((p) => p.clave === clave)?.valor ?? defecto;
}

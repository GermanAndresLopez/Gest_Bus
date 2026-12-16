// Esquemas Zod de ayuda al usuario. Las reglas críticas se validan DE NUEVO en el servidor.
import { z } from 'zod';
import { ahoraIso, isoADia, isoAInputLocal } from './fechas';
import type { LugarDetalle } from './tipos';

export const esquemaFecha = z
  .object({
    fechaHoraSalida: z.string().min(1, 'Indique la fecha y hora de salida'),
    fechaHoraRegreso: z.string().min(1, 'Indique la fecha y hora de regreso'),
  })
  .refine((f) => !f.fechaHoraSalida || !f.fechaHoraRegreso || f.fechaHoraRegreso > f.fechaHoraSalida, {
    message: 'El regreso debe ser posterior a la salida',
    path: ['fechaHoraRegreso'],
  })
  // La salida debe ser en el futuro (hora de Bogotá): no se puede pedir «hoy a las 8 a. m.» cuando ya son las 3 p. m.
  .refine((f) => !f.fechaHoraSalida || f.fechaHoraSalida > isoAInputLocal(ahoraIso()), {
    message: 'La salida debe ser posterior a la hora actual',
    path: ['fechaHoraSalida'],
  });

export const esquemaSalida = z
  .object({
    programas: z.array(z.string()).min(1, 'Seleccione al menos un programa'),
    asignaturas: z.array(z.string()).min(1, 'Seleccione al menos una asignatura'),
    ciudades: z.array(z.string()).min(1, 'Seleccione al menos una ciudad'),
    docentes: z.array(z.string()).min(1, 'Seleccione al menos un docente tutor'),
    lugar: z.string().trim().min(1, 'El lugar de práctica es obligatorio'),
    lugarDetalle: z.custom<LugarDetalle | null>().nullable(),
    objetivo: z.string().trim().min(1, 'El objetivo de la práctica es obligatorio'),
    numEstudiantes: z.coerce.number({ invalid_type_error: 'Indique un número' }).int().min(1, 'Debe ser mayor que 0'),
    requiereTransporteInstitucional: z.boolean(),
    tipoTransporte: z.enum(['propio', 'externo', 'ninguno']),
    observaciones: z.array(z.object({ observacionId: z.string(), valor: z.string().nullable() })),
    observacionLibre: z.string().nullable(),
    fechas: z.array(esquemaFecha).min(1, 'Agregue al menos una fecha'),
  })
  .superRefine((v, ctx) => {
    // Las fechas de una misma salida no pueden solaparse.
    const f = v.fechas;
    for (let i = 0; i < f.length; i++) {
      for (let j = i + 1; j < f.length; j++) {
        if (f[i].fechaHoraSalida < f[j].fechaHoraRegreso && f[j].fechaHoraSalida < f[i].fechaHoraRegreso) {
          ctx.addIssue({ code: 'custom', path: ['fechas', j, 'fechaHoraSalida'], message: 'Las fechas no pueden solaparse' });
        }
      }
    }
  });
export type FormularioSalida = z.infer<typeof esquemaSalida>;

export const esquemaTutoria = z
  .object({
    programaId: z.string().min(1, 'Seleccione el programa'),
    asignaturaId: z.string().min(1, 'Seleccione la asignatura'),
    docenteId: z.string().min(1, 'Seleccione el docente'),
    ciudades: z.array(z.string()).min(1, 'Seleccione al menos una ciudad'),
    lugar: z.string().trim().min(1, 'El lugar es obligatorio'),
    estudiantes: z
      .array(z.object({
        primerNombre: z.string().trim().min(1, 'Obligatorio'), segundoNombre: z.string().trim(),
        primerApellido: z.string().trim().min(1, 'Obligatorio'), segundoApellido: z.string().trim(),
        identificacion: z.string().nullable(),
      }))
      .min(1, 'Registre al menos un estudiante'),
    fechaSalida: z.string().min(1, 'Indique la fecha de salida'),
    fechaRegreso: z.string().min(1, 'Indique la fecha de regreso'),
    duracionDias: z.coerce.number().min(0.5, 'Mínimo 0,5 días'),
    medioTransporte: z.enum(['aereo', 'terrestre']),
    observaciones: z.array(z.object({ observacionId: z.string(), valor: z.string().nullable() })),
    observacionLibre: z.string().nullable(),
  })
  .refine((v) => !v.fechaSalida || !v.fechaRegreso || v.fechaRegreso >= v.fechaSalida, {
    message: 'El regreso no puede ser anterior a la salida',
    path: ['fechaRegreso'],
  })
  .refine((v) => !v.fechaSalida || v.fechaSalida >= isoADia(ahoraIso()), {
    message: 'La fecha de salida no puede ser anterior a hoy',
    path: ['fechaSalida'],
  })
  .refine((v) => Math.round(v.duracionDias * 2) === v.duracionDias * 2, {
    message: 'La duración va en pasos de 0,5 días',
    path: ['duracionDias'],
  });
export type FormularioTutoria = z.infer<typeof esquemaTutoria>;

export const esquemaLogin = z.object({
  correo: z.string().trim().email('Correo inválido'),
  password: z.string().min(1, 'Ingrese la contraseña'),
});

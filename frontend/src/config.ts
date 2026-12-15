// Configuración visual y de entorno. El verde institucional es configurable (RNF04).
export const COLOR_PRIMARIO = (import.meta.env.VITE_COLOR_PRIMARIO as string | undefined) ?? '#1b5e20';
export const COLOR_SECUNDARIO = (import.meta.env.VITE_COLOR_SECUNDARIO as string | undefined) ?? '#f9a825';
export const NOMBRE_SISTEMA = 'UPCGEST';
export const NOMBRE_UNIVERSIDAD = 'Universidad Popular del Cesar';
/** Espacio para el logo: reemplace `public/logo_unicesar_icono.png` por el logo oficial. */
export const RUTA_LOGO = '/logo_unicesar_icono.png';

export const TEXTO_AYUDA_APROBACION =
  'Solo una salida APROBADA aparta (ocupa) un vehículo. Las solicitudes en estado "registrada" no bloquean la flota: ' +
  'el registro no garantiza el vehículo, lo garantiza la aprobación de Vicerrectoría.';

/** Punto de partida de las salidas: sede de la universidad en Valledupar (centro de la ciudad, según DIVIPOLA). */
export const ORIGEN_RUTA = { nombre: 'Valledupar', lat: 10.460472, lng: -73.259398 };
/** Un bus es más lento que un automóvil (paradas, carga, límites de velocidad): el tiempo de la ruta se multiplica por este factor. */
export const FACTOR_TIEMPO_BUS = 1.25;

/** Un solo acento: el verde de marca. Los colores de estado (éxito, aviso, error, info) viven aparte, en los tokens semánticos.
 *  `Tono` se conserva por compatibilidad, pero todos los tonos resuelven al mismo estilo. */
export type Tono = 'verde' | 'azul' | 'violeta' | 'ambar' | 'cian' | 'rosa';

const MARCA = { chip: 'bg-primary/10 text-primary', punto: 'bg-primary', barra: 'bg-primary', texto: 'text-primary', borde: 'border-t-primary' };

export const TONOS: Record<Tono, typeof MARCA> = { verde: MARCA, azul: MARCA, violeta: MARCA, ambar: MARCA, cian: MARCA, rosa: MARCA };

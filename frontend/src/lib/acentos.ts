/** Colores de acento (además del verde de marca). Clases literales para que Tailwind las genere. */
export type Tono = 'verde' | 'azul' | 'violeta' | 'ambar' | 'cian' | 'rosa';

export const TONOS: Record<Tono, { chip: string; punto: string; barra: string; texto: string; borde: string }> = {
  verde:   { chip: 'bg-primary/12 text-primary',               punto: 'bg-primary',        barra: 'bg-primary',        texto: 'text-primary',        borde: 'border-t-primary' },
  azul:    { chip: 'bg-acento-azul/12 text-acento-azul',       punto: 'bg-acento-azul',    barra: 'bg-acento-azul',    texto: 'text-acento-azul',    borde: 'border-t-acento-azul' },
  violeta: { chip: 'bg-acento-violeta/12 text-acento-violeta', punto: 'bg-acento-violeta', barra: 'bg-acento-violeta', texto: 'text-acento-violeta', borde: 'border-t-acento-violeta' },
  ambar:   { chip: 'bg-acento-ambar/14 text-acento-ambar',     punto: 'bg-acento-ambar',   barra: 'bg-acento-ambar',   texto: 'text-acento-ambar',   borde: 'border-t-acento-ambar' },
  cian:    { chip: 'bg-acento-cian/12 text-acento-cian',       punto: 'bg-acento-cian',    barra: 'bg-acento-cian',    texto: 'text-acento-cian',    borde: 'border-t-acento-cian' },
  rosa:    { chip: 'bg-acento-rosa/12 text-acento-rosa',       punto: 'bg-acento-rosa',    barra: 'bg-acento-rosa',    texto: 'text-acento-rosa',    borde: 'border-t-acento-rosa' },
};

import { cn } from '@/lib/utils';
import { PILDORA, PILDORA_ACTIVA } from '../lib/pildora';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface OpcionSimple { value: string; label: string; disabled?: boolean }

const VACIO = '__vacio__';

interface Props {
  id?: string;
  value: string;
  onChange: (valor: string) => void;
  opciones: OpcionSimple[];
  placeholder?: string;
  /** Etiqueta de la opción que representa "sin selección" (valor ''), p. ej. "Todos". */
  vacio?: string;
  disabled?: boolean;
  /** Modo filtro: píldora compacta con este prefijo (p. ej. «Facultad»). Se tiñe de verde cuando hay un valor elegido. */
  filtro?: string;
  className?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** Select de shadcn (Radix) que admite valor '' mediante una opción "vacío" (Radix no permite valores vacíos). */
export function SelectSimple({ id, value, onChange, opciones, placeholder = 'Seleccione', vacio, disabled, className, filtro, ...aria }: Props) {
  return (
    <Select value={value === '' ? (vacio ? VACIO : '') : value} onValueChange={(v) => onChange(v === VACIO ? '' : v)} disabled={disabled}>
      <SelectTrigger id={id} {...aria}
        className={cn(filtro && PILDORA, filtro && 'w-auto max-w-[min(17rem,100%)] data-[state=open]:shadow-s2 [&>span]:truncate', filtro && value !== '' && PILDORA_ACTIVA, className)}>
        {filtro && <span className="font-normal text-muted-foreground">{filtro}:</span>}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {vacio && <SelectItem value={VACIO}>{vacio}</SelectItem>}
        {opciones.map((o) => <SelectItem key={o.value} value={o.value} disabled={o.disabled}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

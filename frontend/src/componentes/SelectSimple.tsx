import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface OpcionSimple { value: string; label: string }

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
  className?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** Select de shadcn (Radix) que admite valor '' mediante una opción "vacío" (Radix no permite valores vacíos). */
export function SelectSimple({ id, value, onChange, opciones, placeholder = 'Seleccione', vacio, disabled, className, ...aria }: Props) {
  return (
    <Select value={value === '' ? (vacio ? VACIO : '') : value} onValueChange={(v) => onChange(v === VACIO ? '' : v)} disabled={disabled}>
      <SelectTrigger id={id} className={className} {...aria}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {vacio && <SelectItem value={VACIO}>{vacio}</SelectItem>}
        {opciones.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

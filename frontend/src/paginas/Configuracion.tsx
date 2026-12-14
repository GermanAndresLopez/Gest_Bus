import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, KeyRound, LogOut, Monitor, Moon, Palette, Pencil, RotateCcw, Sun, Type, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { usePreferencias, type TamanoTexto, type Tema } from '../contexto/Preferencias';
import { ETIQUETA_ROL } from '../dominio/utilidades';
import { usePeriodoActivo, useProgramas } from '../hooks/useCatalogos';
import { useAvisos } from '../componentes/Avisos';
import { Campo } from '../componentes/Campo';
import { EncabezadoPagina } from '../componentes/Comunes';
import { mensajeDeError } from '../data/errores';
import { iniciales } from '../componentes/layout/BarraSuperior';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';

const TEMAS: { v: Tema; t: string; i: LucideIcon }[] = [
  { v: 'claro', t: 'Claro', i: Sun },
  { v: 'oscuro', t: 'Oscuro', i: Moon },
  { v: 'sistema', t: 'Sistema', i: Monitor },
];
const TEXTOS: { v: TamanoTexto; t: string; muestra: string }[] = [
  { v: 'normal', t: 'Normal', muestra: 'text-sm' },
  { v: 'grande', t: 'Grande', muestra: 'text-base' },
  { v: 'extra', t: 'Extra grande', muestra: 'text-lg' },
];

const TARJETA = 'rounded-3xl border-0 p-6 shadow-s1';

/** Dato corto en una tarjetita blanca con sombra, como las de «Información general» del ejemplo. */
function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-card p-4 shadow-s1 ring-1 ring-border/40 dark:bg-secondary dark:shadow-none dark:ring-0">
      <div className="text-xs text-muted-foreground">{etiqueta}</div>
      <div className="mt-0.5 truncate text-sm font-medium" title={valor}>{valor}</div>
    </div>
  );
}

function Cabecera({ icono: Icono, titulo, descripcion }: { icono: LucideIcon; titulo: string; descripcion: string }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="grid size-16 place-items-center rounded-full bg-primary/10 text-primary"><Icono className="size-7" aria-hidden /></span>
      <h2 className="mt-4 text-lg font-semibold">{titulo}</h2>
      <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">{descripcion}</p>
    </div>
  );
}

function FilaAccion({ icono: Icono, titulo, descripcion, a, onClick }: { icono: LucideIcon; titulo: string; descripcion: string; a?: string; onClick?: () => void }) {
  const contenido = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Icono className="size-5" aria-hidden /></span>
      <span className="min-w-0 flex-1 text-left"><span className="block text-sm font-medium">{titulo}</span><span className="block text-xs text-muted-foreground">{descripcion}</span></span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </>
  );
  const clases = 'flex w-full items-center gap-3 rounded-2xl bg-card p-3 shadow-s1 ring-1 ring-border/40 transition-shadow hover:shadow-s2 dark:bg-secondary dark:shadow-none dark:ring-0 dark:hover:bg-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return a ? <Link to={a} className={clases}>{contenido}</Link> : <button type="button" onClick={onClick} className={clases}>{contenido}</button>;
}

function Interruptor({ id, titulo, descripcion, valor, onCambio }: { id: string; titulo: string; descripcion: string; valor: boolean; onCambio: (v: boolean) => void }) {
  return (
    <li className="flex items-center gap-3">
      <Switch id={id} checked={valor} onCheckedChange={onCambio} />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer"><span className="block text-sm font-medium">{titulo}</span><span className="block text-xs text-muted-foreground">{descripcion}</span></label>
    </li>
  );
}

/** Configuración: perfil, apariencia, tamaño de texto, cuenta y accesibilidad. Las preferencias se guardan en este dispositivo y se aplican al instante. */
export default function Configuracion() {
  const { usuario, cerrarSesion, actualizarPerfil } = useAuth();
  const avisos = useAvisos();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const { prefs, cambiar, restablecer } = usePreferencias();
  const { data: programas = [] } = useProgramas();
  const { periodo } = usePeriodoActivo();
  const propios = programas.filter((p) => usuario?.programas.includes(p.id)).map((p) => p.nombre);
  const empezar = () => { setNombre(usuario?.nombre ?? ''); setCorreo(usuario?.correo ?? ''); setError(null); setEditando(true); };
  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nombre.trim()) return setError('Escriba su nombre.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo.trim())) return setError('Escriba un correo válido.');
    setGuardando(true);
    try {
      await actualizarPerfil({ nombre: nombre.trim(), correo: correo.trim() });
      avisos.exito('Datos actualizados.');
      setEditando(false);
    } catch (err) { setError(mensajeDeError(err)); } finally { setGuardando(false); }
  };
  const textoActual = TEXTOS.find((t) => t.v === prefs.texto)!;

  return (
    <>
      <EncabezadoPagina titulo="Configuración" subtitulo="Se guarda en este dispositivo y se aplica al instante." />
      <div className="escalonado grid gap-5 lg:grid-cols-12">
        {/* Perfil */}
        <Card className={cn(TARJETA, 'p-3 lg:col-span-4')}>
          <div className="relative h-28 overflow-hidden rounded-2xl bg-primary" aria-hidden>
            <span className="absolute -right-6 -top-10 size-40 rounded-full bg-primary-foreground/10" />
            <span className="absolute -bottom-16 left-10 size-44 rounded-full bg-primary-foreground/10" />
            <span className="absolute right-24 top-8 size-10 rounded-full bg-primary-foreground/15" />
          </div>
          <div className="-mt-10 flex flex-col items-center px-3 pb-3 text-center">
            <Avatar className="size-20 ring-4 ring-card"><AvatarFallback className="bg-secondary text-xl font-semibold text-primary">{iniciales(usuario?.nombre)}</AvatarFallback></Avatar>
            <h2 className="mt-3 text-lg font-semibold">{usuario?.nombre}</h2>
            <p className="text-sm text-muted-foreground">{usuario && ETIQUETA_ROL[usuario.rol]}</p>
            <dl className="mt-5 grid w-full grid-cols-3 gap-2">
              {[[String(usuario?.programas.length ?? 0), 'Programas'], [periodo?.nombre ?? '—', 'Periodo'], [textoActual.t, 'Texto']].map(([v, e]) => (
                <div key={e} className="min-w-0"><dd className="truncate text-lg font-semibold tabular-nums">{v}</dd><dt className="text-xs text-muted-foreground">{e}</dt></div>
              ))}
            </dl>
          </div>
        </Card>

        {/* Tema */}
        <Card className={cn(TARJETA, 'lg:col-span-4')}>
          <Cabecera icono={Palette} titulo="Apariencia" descripcion="Claro, oscuro o el mismo que use su dispositivo." />
          <ToggleGroup type="single" variant="tile" value={prefs.tema} onValueChange={(v) => v && cambiar({ tema: v as Tema })} className="mt-6 grid grid-cols-3 gap-2" aria-label="Tema">
            {TEMAS.map(({ v, t, i: Icono }) => (
              <ToggleGroupItem key={v} value={v} className="h-auto flex-col gap-1.5 py-4"><Icono className="size-5" /><span className="text-xs">{t}</span></ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Card>

        {/* Tamaño de texto */}
        <Card className={cn(TARJETA, 'lg:col-span-4')}>
          <div className="grid gap-5">
            <div className="flex min-h-28 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/25 bg-primary/5 px-4 py-5 text-center">
              <Type className="mb-1 size-5 text-primary" aria-hidden />
              <p className={cn('font-semibold text-primary', textoActual.muestra)}>Así se verá el texto</p>
              <p className={cn('text-muted-foreground', textoActual.muestra)}>Salidas de práctica y tutorías</p>
            </div>
            <div>
              <h2 className="text-lg font-semibold">Tamaño de texto</h2>
              <p className="mb-3 mt-1 text-sm text-muted-foreground">Aumenta el texto de toda la aplicación.</p>
              <ToggleGroup type="single" variant="tile" value={prefs.texto} onValueChange={(v) => v && cambiar({ texto: v as TamanoTexto })} className="grid grid-cols-3 gap-2" aria-label="Tamaño de texto">
                {TEXTOS.map(({ v, t, muestra }) => (
                  <ToggleGroupItem key={v} value={v} className="h-auto flex-col gap-0.5 py-3"><span className={`${muestra} font-semibold leading-none`}>Aa</span><span className="text-[11px]">{t}</span></ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </div>
        </Card>

        {/* Cuenta */}
        <Card className={cn(TARJETA, 'lg:col-span-4')}>
          <h2 className="text-lg font-semibold">Cuenta</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Seguridad y sesión en este dispositivo.</p>
          <div className="grid gap-3">
            <FilaAccion icono={KeyRound} titulo="Cambiar contraseña" descripcion="Actualice su clave de acceso." a="/cuenta" />
            <FilaAccion icono={LogOut} titulo="Cerrar sesión" descripcion="Salir de este dispositivo." onClick={() => void cerrarSesion()} />
          </div>
        </Card>

        {/* Información general */}
        <Card className={cn(TARJETA, 'lg:col-span-4')}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg font-semibold">Información general</h2>
            {!editando && <Button variant="secondary" size="sm" onClick={empezar}><Pencil />Editar</Button>}
          </div>
          {editando ? (
            <form onSubmit={guardar} className="mt-4 grid gap-4" noValidate>
              <p className="text-sm text-muted-foreground">Corrija su nombre o su correo. Con el correo nuevo iniciará sesión desde ahora.</p>
              {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
              <Campo label="Nombre" requerido><Input value={nombre} onChange={(e) => setNombre(e.target.value)} autoComplete="name" maxLength={150} autoFocus /></Campo>
              <Campo label="Correo" requerido><Input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="email" maxLength={150} /></Campo>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditando(false)} disabled={guardando}><X />Cancelar</Button>
                <Button type="submit" disabled={guardando}><Check />{guardando ? 'Guardando…' : 'Guardar'}</Button>
              </div>
            </form>
          ) : (
            <>
              <p className="mb-5 mt-1 text-sm text-muted-foreground">Los datos con los que figura en el sistema. Puede corregir su nombre y su correo; el rol y los programas los cambia un administrador.</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2"><Dato etiqueta="Nombre" valor={usuario?.nombre ?? '—'} /></div>
                <div className="col-span-2"><Dato etiqueta="Correo" valor={usuario?.correo ?? '—'} /></div>
                <Dato etiqueta="Rol" valor={usuario ? ETIQUETA_ROL[usuario.rol] : '—'} />
                <Dato etiqueta="Estado" valor={usuario?.activo ? 'Activo' : 'Inactivo'} />
                <div className="col-span-2"><Dato etiqueta="Programas" valor={propios.length ? propios.join(', ') : 'Todos los programas'} /></div>
                <div className="col-span-2"><Dato etiqueta="Periodo activo" valor={periodo?.nombre ?? '—'} /></div>
              </div>
            </>
          )}
        </Card>

        {/* Accesibilidad */}
        <Card className={cn(TARJETA, 'lg:col-span-4')}>
          <h2 className="text-lg font-semibold">Accesibilidad</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">Ajustes para leer y usar la aplicación con más comodidad.</p>
          <ul className="space-y-5">
            <Interruptor id="cfg-mov" titulo="Reducir movimiento" descripcion="Sin animaciones ni transiciones." valor={prefs.sinMovimiento} onCambio={(v) => cambiar({ sinMovimiento: v })} />
            <Interruptor id="cfg-dal" titulo="Daltonismo" descripcion="Estados en azul, ámbar y bermellón en lugar de verde y rojo." valor={prefs.daltonismo} onCambio={(v) => cambiar({ daltonismo: v })} />
          </ul>
          <Button variant="secondary" className="mt-6 w-full" onClick={restablecer}><RotateCcw />Restablecer valores</Button>
        </Card>
      </div>
    </>
  );
}

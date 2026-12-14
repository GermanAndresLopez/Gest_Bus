import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { esquemaLogin } from '../../dominio/esquemas';
import { useAuth } from '../../auth/AuthContext';
import { mensajeDeError } from '../../data/errores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Campo } from '../../componentes/Campo';
import { InputPassword } from '../../componentes/InputPassword';
import TarjetaAcceso from '../../componentes/TarjetaAcceso';

interface Datos { correo: string; password: string }

/** Campos con borde tenue y sombra suave. */
const CAMPO_ACCESO = 'border border-foreground/15 bg-card shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-shadow focus-visible:shadow-s1';

export default function Login() {
  const { usuario, iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation() as { state?: { desde?: string } };
  const [error, setError] = useState<string | null>(null);
  const [intentos, setIntentos] = useState(0); // cada error vuelve a disparar la sacudida
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Datos>({ resolver: zodResolver(esquemaLogin) });

  if (usuario) return <Navigate to={ubicacion.state?.desde ?? '/'} replace />;

  const enviar = async (d: Datos) => {
    setError(null);
    try {
      await iniciarSesion(d.correo, d.password);
      navegar(ubicacion.state?.desde ?? '/', { replace: true });
    } catch (e) {
      setError(mensajeDeError(e));
      setIntentos((n) => n + 1);
    }
  };

  return (
    <TarjetaAcceso>
      <div className="escalonado">
        <h1 className="text-4xl font-bold leading-tight tracking-tight">Iniciar sesión</h1>
        <p className="mb-10 mt-3 text-base leading-relaxed text-muted-foreground">¡Qué bueno verle de nuevo! Ingrese con su correo institucional para continuar.</p>
      <form onSubmit={handleSubmit(enviar)} noValidate aria-busy={isSubmitting} className="grid gap-7">
        {error && <Alert key={intentos} variant="destructive" className="sacude"><AlertDescription>{error}</AlertDescription></Alert>}
        <fieldset disabled={isSubmitting} className="contents">
        <Campo className="gap-2.5" label="Correo institucional" error={errors.correo?.message}>
          <Input placeholder="nombre@unicesar.edu.co" className={CAMPO_ACCESO} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...register('correo')} />
        </Campo>
        <Campo className="gap-2.5" label="Contraseña" error={errors.password?.message}>
          <InputPassword placeholder="Ingrese su contraseña" className={CAMPO_ACCESO} autoComplete="current-password" {...register('password')} />
        </Campo>
        </fieldset>
        <Button type="submit" size="lg" disabled={isSubmitting} className="mt-1 h-12 text-base font-semibold disabled:opacity-90">
          {isSubmitting ? <><Loader2 className="animate-spin" aria-hidden />Ingresando…</> : 'Iniciar sesión'}
        </Button>
        <Button asChild variant="ghost" size="sm" className="mx-auto h-auto px-3 py-1.5 text-muted-foreground hover:text-primary"><Link to="/recuperar">¿Olvidó su contraseña?</Link></Button>
      </form>
      </div>
    </TarjetaAcceso>
  );
}

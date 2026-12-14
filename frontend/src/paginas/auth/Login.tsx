import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { esquemaLogin } from '../../dominio/esquemas';
import { useAuth } from '../../auth/AuthContext';
import { mensajeDeError } from '../../data/errores';
import { NOMBRE_SISTEMA, NOMBRE_UNIVERSIDAD, RUTA_LOGO } from '../../config';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Campo } from '../../componentes/Campo';
import TarjetaAcceso from '../../componentes/TarjetaAcceso';

interface Datos { correo: string; password: string }

export default function Login() {
  const { usuario, iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation() as { state?: { desde?: string } };
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Datos>({ resolver: zodResolver(esquemaLogin) });

  if (usuario) return <Navigate to={ubicacion.state?.desde ?? '/'} replace />;

  const enviar = async (d: Datos) => {
    setError(null);
    try {
      await iniciarSesion(d.correo, d.password);
      navegar(ubicacion.state?.desde ?? '/', { replace: true });
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  return (
    <TarjetaAcceso>
      <div className="mb-4 flex flex-col items-center gap-1 text-center">
        <img src={RUTA_LOGO} alt="Logo de la Universidad Popular del Cesar" className="h-16" />
        <h1 className="text-xl font-semibold">{NOMBRE_SISTEMA}</h1>
        <p className="text-sm text-muted-foreground">{NOMBRE_UNIVERSIDAD}</p>
      </div>
      <form onSubmit={handleSubmit(enviar)} noValidate className="grid gap-4">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <Campo label="Correo institucional" error={errors.correo?.message}>
          <Input type="email" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...register('correo')} />
        </Campo>
        <Campo label="Contraseña" error={errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...register('password')} />
        </Campo>
        <Button type="submit" size="lg" disabled={isSubmitting}>{isSubmitting ? 'Ingresando…' : 'Iniciar sesión'}</Button>
        <Button asChild variant="link" size="sm"><Link to="/recuperar">¿Olvidó su contraseña?</Link></Button>
      </form>
    </TarjetaAcceso>
  );
}

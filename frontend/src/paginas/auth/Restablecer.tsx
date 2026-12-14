import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Campo } from '../../componentes/Campo';
import TarjetaAcceso from '../../componentes/TarjetaAcceso';

/** Se llega aquí desde el enlace del correo de recuperación (en Supabase la sesión ya está activa; en PHP el enlace trae token y correo). */
export default function Restablecer() {
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState(false);
  const navegar = useNavigate();

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (nueva.length < 8) return setError('La contraseña debe tener al menos 8 caracteres.');
    if (nueva !== repetir) return setError('Las contraseñas no coinciden.');
    try {
      await repos.auth.cambiarPassword(nueva);
      setHecho(true);
      setTimeout(() => navegar('/'), 1500);
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  return (
    <TarjetaAcceso>
      <h1 className="mb-6 text-4xl font-bold leading-tight tracking-tight">Nueva contraseña</h1>
      <form onSubmit={enviar} className="grid gap-4">
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        {hecho && <Alert variant="success"><AlertDescription>Contraseña actualizada. Ingresando…</AlertDescription></Alert>}
        <Campo label="Nueva contraseña"><Input type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} /></Campo>
        <Campo label="Repita la contraseña"><Input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></Campo>
        <Button type="submit" disabled={hecho}>Guardar contraseña</Button>
      </form>
    </TarjetaAcceso>
  );
}

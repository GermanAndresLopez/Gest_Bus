import { useState } from 'react';
import { Link } from 'react-router-dom';
import { repos } from '../../data';
import { mensajeDeError } from '../../data/errores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Campo } from '../../componentes/Campo';
import TarjetaAcceso from '../../componentes/TarjetaAcceso';

export default function Recuperar() {
  const [correo, setCorreo] = useState('');
  const [estado, setEstado] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setEstado(null);
    try {
      await repos.auth.recuperarPassword(correo.trim());
      // Mensaje genérico: no revela si el correo existe.
      setEstado({ tipo: 'ok', texto: 'Si el correo está registrado, recibirá un enlace para restablecer su contraseña.' });
    } catch (err) {
      setEstado({ tipo: 'error', texto: mensajeDeError(err) });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TarjetaAcceso>
      <h1 className="mb-6 text-4xl font-bold leading-tight tracking-tight">Recuperar contraseña</h1>
      <form onSubmit={enviar} className="grid gap-4">
        {estado && <Alert variant={estado.tipo === 'ok' ? 'success' : 'destructive'}><AlertDescription>{estado.texto}</AlertDescription></Alert>}
        <Campo label="Correo institucional" requerido>
          <Input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </Campo>
        <Button type="submit" disabled={enviando || !correo}>Enviar enlace</Button>
        <Button asChild variant="link" size="sm"><Link to="/login">Volver al inicio de sesión</Link></Button>
      </form>
    </TarjetaAcceso>
  );
}

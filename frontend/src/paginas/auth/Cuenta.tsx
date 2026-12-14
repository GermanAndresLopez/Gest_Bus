import { useState } from 'react';
import { repos } from '../../data';
import { useAuth } from '../../auth/AuthContext';
import { useAvisos } from '../../componentes/Avisos';
import { EncabezadoPagina, Dato } from '../../componentes/Comunes';
import { ETIQUETA_ROL } from '../../dominio/utilidades';
import { mensajeDeError } from '../../data/errores';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Campo } from '../../componentes/Campo';

export default function Cuenta() {
  const { usuario } = useAuth();
  const avisos = useAvisos();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [error, setError] = useState<string | null>(null);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (nueva.length < 8) return setError('La nueva contraseña debe tener al menos 8 caracteres.');
    if (nueva !== repetir) return setError('Las contraseñas no coinciden.');
    try {
      await repos.auth.cambiarPassword(nueva, actual);
      avisos.exito('Contraseña actualizada.');
      setActual(''); setNueva(''); setRepetir('');
    } catch (err) {
      setError(mensajeDeError(err));
    }
  };

  return (
    <>
      <EncabezadoPagina titulo="Mi cuenta" />
      <Card className="max-w-[480px]">
        <CardContent className="p-5">
          <Dato etiqueta="Nombre">{usuario?.nombre}</Dato>
          <Dato etiqueta="Correo">{usuario?.correo}</Dato>
          <Dato etiqueta="Rol">{usuario && ETIQUETA_ROL[usuario.rol]}</Dato>
          <form onSubmit={guardar} className="mt-4 grid gap-4">
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <Campo label="Contraseña actual"><Input type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} /></Campo>
            <Campo label="Nueva contraseña"><Input type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} /></Campo>
            <Campo label="Repita la nueva contraseña"><Input type="password" autoComplete="new-password" value={repetir} onChange={(e) => setRepetir(e.target.value)} /></Campo>
            <Button type="submit" disabled={!actual || !nueva}>Cambiar contraseña</Button>
          </form>
        </CardContent>
      </Card>
    </>
  );
}

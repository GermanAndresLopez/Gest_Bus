import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export default function SinPermiso() {
  return (
    <Alert variant="warning" className="m-4 max-w-xl">
      <ShieldAlert className="h-4 w-4" />
      <AlertTitle>Sin permiso</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-4">
        Su rol no tiene acceso a esta página.
        <Button asChild variant="outline" size="sm"><Link to="/">Ir al inicio</Link></Button>
      </AlertDescription>
    </Alert>
  );
}

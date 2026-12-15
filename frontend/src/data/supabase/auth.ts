import type { AuthRepo } from '../contratos';
import type { Usuario } from '../../dominio/tipos';
import { ErrorNegocio, aErrorNegocio } from '../errores';
import { supabase, ok, rpc } from './cliente';

// select('*'): si la columna de preferencias aún no existe (migración sin aplicar), el inicio de sesión sigue funcionando.
async function cargarUsuario(id: string): Promise<Usuario> {
  const perfil = ok(await supabase.from('perfil').select('*').eq('id', id).single()) as any;
  const progs = ok(await supabase.from('usuario_programa').select('programa_id').eq('usuario_id', id));
  return {
    id: perfil.id,
    nombre: perfil.nombre,
    correo: perfil.correo,
    rol: perfil.rol,
    activo: perfil.activo,
    programas: (progs ?? []).map((p: any) => p.programa_id),
    preferencias: perfil.preferencias ?? null,
  };
}

export const authSupabase: AuthRepo = {
  async iniciarSesion(correo, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: correo, password });
    if (error) throw aErrorNegocio(error);
    const u = await cargarUsuario(data.user.id);
    if (!u.activo) {
      await supabase.auth.signOut();
      throw new ErrorNegocio('INACTIVO', 'Su usuario está inactivo. Comuníquese con el administrador.');
    }
    return u;
  },

  async cerrarSesion() {
    await supabase.auth.signOut();
  },

  async usuarioActual() {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const u = await cargarUsuario(data.session.user.id);
    return u.activo ? u : null;
  },

  async recuperarPassword(correo) {
    const { error } = await supabase.auth.resetPasswordForEmail(correo, {
      redirectTo: `${window.location.origin}/restablecer`,
    });
    if (error) throw aErrorNegocio(error);
  },

  async actualizarPerfil({ nombre, correo }) {
    await rpc('fn_actualizar_mi_perfil', { p_nombre: nombre, p_correo: correo });
    await supabase.auth.refreshSession(); // el token pasa a llevar el correo nuevo
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new ErrorNegocio('AUTH', 'Su sesión expiró. Inicie sesión de nuevo.');
    return cargarUsuario(data.user.id);
  },

  async guardarPreferencias(prefs) {
    await rpc('fn_guardar_mis_preferencias', { p_preferencias: prefs });
  },

  async cambiarPassword(nueva, actual) {
    if (actual) {
      const { data } = await supabase.auth.getUser();
      const correo = data.user?.email;
      if (!correo) throw new ErrorNegocio('AUTH', 'Su sesión expiró. Inicie sesión de nuevo.');
      const { error } = await supabase.auth.signInWithPassword({ email: correo, password: actual });
      if (error) throw new ErrorNegocio('AUTH', 'La contraseña actual no es correcta.');
    }
    const { error } = await supabase.auth.updateUser({ password: nueva });
    if (error) throw aErrorNegocio(error);
  },

  alCambiarSesion(cb) {
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT') cb('cerrada');
      else if (evento === 'PASSWORD_RECOVERY') cb('recuperacion');
      else cb('activa');
    });
    return () => data.subscription.unsubscribe();
  },
};

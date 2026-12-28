/** Mínimo para contraseñas nuevas. No se aplica al iniciar sesión: las cuentas anteriores siguen entrando. */
export const MIN_PASSWORD = 12
export const passwordProblem = (p: string) =>
  [...p].length < MIN_PASSWORD ? `Usa una contraseña de al menos ${MIN_PASSWORD} caracteres.` : null

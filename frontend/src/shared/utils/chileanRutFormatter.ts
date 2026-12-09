/**
 * Formatea un RUT chileno al formato XX.XXX.XXX-X
 * Ej: "12345678-9" → "12.345.678-9"
 * Ej: "123456789" → "12.345.678-9"
 */
export function formatChileanRut(rut: string | null | undefined): string {
  if (!rut || rut.trim() === '') {
    return '-';
  }

  // Remover puntos y guiones existentes
  const cleanRut = rut.replace(/[.-]/g, '');

  // Validar que tenga al menos 8 caracteres (7 dígitos + verificador)
  if (cleanRut.length < 2) {
    return rut;
  }

  // Separar el cuerpo del dígito verificador
  const body = cleanRut.slice(0, -1);
  const verifier = cleanRut.slice(-1);

  // Un cuerpo con letras no es un RUT: se muestra tal cual
  if (!/^\d+$/.test(body)) return rut;

  // Miles con punto, sin rellenar con ceros (RUT de 7 dígitos: 5.123.456-7)
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${verifier}`;
}

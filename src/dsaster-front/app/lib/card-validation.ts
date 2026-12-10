/** Strips the spaces and dashes buyers type to group card digits. */
export function cardDigits(value: string): string {
  return value.replaceAll(/[\s-]/g, "");
}

export function cardNumberError(value: string): string {
  if (!value.trim()) return "Introduce el número de tu tarjeta.";
  return /^\d{13,19}$/.test(cardDigits(value))
    ? ""
    : "Introduce un número de tarjeta válido.";
}

export function cardExpiryError(value: string): string {
  if (!value.trim()) return "Introduce la fecha de vencimiento.";
  return /^(0[1-9]|1[0-2])\/\d{2}$/.test(value.trim())
    ? ""
    : "Usa el formato MM/AA.";
}

export function cardCvvError(value: string): string {
  if (!value.trim()) return "Introduce el código de seguridad.";
  return /^\d{3,4}$/.test(value.trim())
    ? ""
    : "El código de seguridad tiene 3 o 4 dígitos.";
}

/** Strips the spaces and dashes buyers type to group card digits. */
export function cardDigits(value: string): string {
  return value.replaceAll(/[\s-]/g, "");
}

/** American Express prints 15 digits as 4-6-5 and asks for a 4-digit code. */
export function isAmex(digits: string): boolean {
  return /^3[47]/.test(digits);
}

/** Groups the digits as the card prints them: 4-6-5 for American Express, fours for the rest. */
export function formatCardNumber(value: string): string {
  const all = value.replaceAll(/\D/g, "");
  const digits = all.slice(0, isAmex(all) ? 15 : 19);
  const sizes = isAmex(digits) ? [4, 6, 5] : [4, 4, 4, 4, 3];
  const groups: string[] = [];
  let start = 0;
  for (const size of sizes) {
    if (start >= digits.length) break;
    groups.push(digits.slice(start, start + size));
    start += size;
  }
  return groups.join(" ");
}

/**
 * Writes the expiry as MM/AA while the buyer types digits only. A first digit
 * that cannot start a month (2–9, or 1 followed by 3–9) is read as 0X. The
 * slash appears after the month unless the buyer is deleting, so backspace
 * never gets stuck on it.
 */
export function formatExpiry(value: string, deleting = false): string {
  let digits = value.replaceAll(/\D/g, "");
  if (/^[2-9]/.test(digits) || /^1[3-9]/.test(digits)) digits = `0${digits}`;
  digits = digits.slice(0, 4);
  if (digits.length > 2 || (digits.length === 2 && !deleting)) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

export function cardNumberError(value: string): string {
  if (!value.trim()) return "Introduce el número de tu tarjeta.";
  return /^\d{13,19}$/.test(cardDigits(value))
    ? ""
    : "Introduce un número de tarjeta válido.";
}

export function cardExpiryError(value: string, now = new Date()): string {
  if (!value.trim()) return "Introduce la fecha de vencimiento.";
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(value.trim());
  if (!match) return "Usa el formato MM/AA.";
  // A card is valid through the last day of its expiry month.
  const expiry = (2000 + Number(match[2])) * 12 + Number(match[1]) - 1;
  return expiry < now.getFullYear() * 12 + now.getMonth()
    ? "Esta tarjeta ya venció. Usa otra tarjeta."
    : "";
}

export function cardCvvLength(amex: boolean): number {
  return amex ? 4 : 3;
}

export function cardCvvError(value: string, amex = false): string {
  if (!value.trim()) return "Introduce el código de seguridad.";
  const length = cardCvvLength(amex);
  return new RegExp(`^\\d{${length}}$`).test(value.trim())
    ? ""
    : `El código de seguridad tiene ${length} dígitos.`;
}

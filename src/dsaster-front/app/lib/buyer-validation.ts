export const INVALID_EMAIL = "Introduce un correo electrónico válido.";
export const FULL_NAME_TOO_LONG =
  "Tu nombre no puede tener más de 64 caracteres.";

export function emailFieldError(input: HTMLInputElement): string {
  if (!input.value.trim()) {
    return "Introduce tu correo electrónico.";
  }

  return !input.validity.valid || input.value.trim().length > 254
    ? INVALID_EMAIL
    : "";
}

export function fullNameFieldError(input: HTMLInputElement): string {
  const fullName = input.value.trim();
  if (!fullName) return "Introduce tu nombre completo.";
  // Booking rejects names over 64 characters.
  return fullName.length > 64 ? FULL_NAME_TOO_LONG : "";
}

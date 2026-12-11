import { isAxiosError } from "axios";
import { startPurchase, type ErrorResponse } from "@/api/booking";
import { FULL_NAME_TOO_LONG, INVALID_EMAIL } from "@/app/lib/buyer-validation";

export interface Buyer {
  readonly fullName: string;
  readonly email: string;
}

export type StartCheckoutResult =
  | {
      readonly status: "success";
      readonly expiresAt: string;
      readonly purchaseId: string;
    }
  | {
      readonly status: "invalid";
      readonly fullName?: string;
      readonly email?: string;
    }
  | { readonly status: "error"; readonly message: string };

const GENERIC_MESSAGE = "No se pudo iniciar la compra. Inténtalo de nuevo.";

/**
 * Starts the purchase session (POST /purchase) for the buyer. On success it
 * returns the session `expiresAt`, which drives the countdown timer and is the
 * same instant every held seat expires at.
 */
export async function startCheckout(
  eventId: string,
  buyer: Buyer,
): Promise<StartCheckoutResult> {
  try {
    const response = await startPurchase({
      eventId,
      name: buyer.fullName,
      email: buyer.email,
    });
    return {
      status: "success",
      expiresAt: response.expiresAt,
      purchaseId: response.purchaseId,
    };
  } catch (error) {
    if (isAxiosError<ErrorResponse>(error) && error.response?.status === 400) {
      // Booking keys errors by JSON field: `name` and `email`.
      const errors = error.response.data?.errors ?? {};
      if (errors.name || errors.email) {
        return {
          status: "invalid",
          fullName: errors.name ? FULL_NAME_TOO_LONG : undefined,
          email: errors.email ? INVALID_EMAIL : undefined,
        };
      }
    }
    return { status: "error", message: messageFor(error) };
  }
}

/**
 * Maps the documented POST /purchase failures to a message the buyer can act on.
 * A 400 on name or email is returned as field errors by `startCheckout`.
 */
function messageFor(error: unknown): string {
  if (!isAxiosError(error)) return GENERIC_MESSAGE;

  switch (error.response?.status) {
    case 404:
      return "No encontramos este evento.";
    case 409:
      return "La venta de entradas para este evento no está abierta.";
    case 429:
      return "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
    default:
      return GENERIC_MESSAGE;
  }
}

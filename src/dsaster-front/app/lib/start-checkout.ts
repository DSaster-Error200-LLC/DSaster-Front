import { isAxiosError } from "axios";
import { startPurchase } from "@/api/booking";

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
    return { status: "error", message: messageFor(error) };
  }
}

/**
 * Maps the documented POST /purchase failures to a message the buyer can act on.
 * 400 is not mapped: the form already validates name and email before sending.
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

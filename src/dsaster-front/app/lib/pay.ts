import { isAxiosError } from "axios";
import {
  confirmPurchase,
  startPayment,
  type ErrorResponse as BookingError,
  type TicketResponse,
} from "@/api/booking";
import {
  AuthorizeResponseStatus,
  patchAuthorize,
  type AuthorizeRequestCardDetails,
  type ErrorResponse as PaymentError,
} from "@/api/payment";

// Start, authorize and pay wait on Payment or the card provider; the shared 1 s
// timeout is too short (Booking alone waits up to 5 s for Payment's /init).
const PROVIDER_TIMEOUT_MS = 15_000;

const GENERIC_MESSAGE = "No se pudo completar el pago. Inténtalo de nuevo.";

export type RequestPaymentTokenResult =
  | { readonly status: "success"; readonly token: string }
  | { readonly status: "expired" }
  | { readonly status: "error"; readonly message: string };

export type AuthorizeCardResult =
  | { readonly status: "authorized" }
  | { readonly status: "declined" }
  | { readonly status: "void" }
  | { readonly status: "expired" }
  | { readonly status: "error"; readonly message: string };

export type PayPurchaseResult =
  | { readonly status: "success"; readonly tickets: readonly TicketResponse[] }
  | { readonly status: "expired" }
  | { readonly status: "error"; readonly message: string };

function httpStatus(error: unknown): number | undefined {
  return isAxiosError(error) ? error.response?.status : undefined;
}

/** Asks Booking (POST /startpayment) for the payment token of the held seats. */
export async function requestPaymentToken(): Promise<RequestPaymentTokenResult> {
  try {
    const { token } = await startPayment({ timeout: PROVIDER_TIMEOUT_MS });
    return { status: "success", token };
  } catch (error) {
    switch (httpStatus(error)) {
      case 401:
        return { status: "expired" };
      case 409:
        return {
          status: "error",
          message: "No tienes asientos reservados para pagar.",
        };
      default:
        return {
          status: "error",
          message: "No se pudo preparar el pago. Inténtalo de nuevo.",
        };
    }
  }
}

/**
 * Authorizes the buyer's card with Payment (PATCH /authorize). Every attempt
 * needs a new idempotency key; a declined card keeps the token usable.
 */
export async function authorizeCard(
  token: string,
  card: AuthorizeRequestCardDetails,
  idempotencyKey: string,
): Promise<AuthorizeCardResult> {
  try {
    const { status } = await patchAuthorize(
      { token, cardDetails: card },
      { "Idempotency-Key": idempotencyKey },
      { timeout: PROVIDER_TIMEOUT_MS },
    );
    // PENDING (e.g. 3-D Secure) is not supported by this flow.
    return status === AuthorizeResponseStatus.AUTHORIZED ||
      status === AuthorizeResponseStatus.CAPTURED
      ? { status: "authorized" }
      : { status: "error", message: GENERIC_MESSAGE };
  } catch (error) {
    if (!isAxiosError<{ status?: string } & PaymentError>(error)) {
      return { status: "error", message: GENERIC_MESSAGE };
    }
    const body = error.response?.data;
    switch (error.response?.status) {
      case 400:
        return body?.status === AuthorizeResponseStatus.DECLINED
          ? { status: "declined" }
          : {
              status: "error",
              message: "Revisa los datos de tu tarjeta.",
            };
      case 429:
        return { status: "void" };
      case 409:
        return body?.error?.code === "SESSION_EXPIRED"
          ? { status: "expired" }
          : { status: "error", message: GENERIC_MESSAGE };
      default:
        return { status: "error", message: GENERIC_MESSAGE };
    }
  }
}

/**
 * Sells the held seats and captures the payment (POST /purchase/pay). Reuse
 * the same idempotency key when retrying so the buyer is never charged twice.
 */
export async function payPurchase(
  idempotencyKey: string,
): Promise<PayPurchaseResult> {
  try {
    const { tickets } = await confirmPurchase(
      { "Idempotency-Key": idempotencyKey },
      { timeout: PROVIDER_TIMEOUT_MS },
    );
    return { status: "success", tickets };
  } catch (error) {
    if (!isAxiosError<BookingError>(error)) {
      return { status: "error", message: GENERIC_MESSAGE };
    }
    if (error.response?.status === 401) return { status: "expired" };
    if (error.response?.data?.statusCode === "SEAT_ALREADY_SOLD") {
      return {
        status: "error",
        message:
          "Uno de tus asientos ya fue vendido. No se realizó ningún cobro.",
      };
    }
    return { status: "error", message: GENERIC_MESSAGE };
  }
}

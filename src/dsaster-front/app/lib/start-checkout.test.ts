import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startPurchase } from "@/api/booking";
import { startCheckout } from "@/app/lib/start-checkout";

vi.mock("@/api/booking", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/booking")>()),
  startPurchase: vi.fn(),
}));

const start = vi.mocked(startPurchase);
const buyer = { fullName: "Ada", email: "a@a" };

function httpError(status: number, data: unknown = {}) {
  return Object.assign(new AxiosError("HTTP error"), {
    response: { status, data },
  });
}

function validationError(errors: Record<string, string[]>) {
  return httpError(400, { statusCode: "VALIDATION_FAILED", errors });
}

beforeEach(() => {
  start.mockReset();
});

describe("startCheckout", () => {
  it("returns the session expiry and purchase id", async () => {
    start.mockResolvedValueOnce({ purchaseId: "p-1", expiresAt: "x" });
    expect(await startCheckout("event-1", buyer)).toEqual({
      status: "success",
      expiresAt: "x",
      purchaseId: "p-1",
    });
  });

  it("maps a rejected email to a field error", async () => {
    start.mockRejectedValueOnce(
      validationError({ email: ["email is not a valid email address."] }),
    );
    expect(await startCheckout("event-1", buyer)).toEqual({
      status: "invalid",
      email: "Introduce un correo electrónico válido.",
    });
  });

  it("maps a rejected name to a field error", async () => {
    start.mockRejectedValueOnce(
      validationError({ name: ["name must be at most 64 characters."] }),
    );
    expect(await startCheckout("event-1", buyer)).toEqual({
      status: "invalid",
      fullName: "Tu nombre no puede tener más de 64 caracteres.",
    });
  });

  it.each([
    [400, { errors: { eventId: ["eventId is required."] } }],
    [400, {}],
    [500, {}],
  ])("falls back to the generic message on %i %j", async (status, data) => {
    start.mockRejectedValueOnce(httpError(status, data));
    expect(await startCheckout("event-1", buyer)).toEqual({
      status: "error",
      message: "No se pudo iniciar la compra. Inténtalo de nuevo.",
    });
  });
});

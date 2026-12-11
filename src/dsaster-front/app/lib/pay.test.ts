import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { confirmPurchase, startPayment } from "@/api/booking";
import { patchAuthorize } from "@/api/payment";
import { authorizeCard, payPurchase, requestPaymentToken } from "@/app/lib/pay";

vi.mock("@/api/booking", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/booking")>()),
  startPayment: vi.fn(),
  confirmPurchase: vi.fn(),
}));
vi.mock("@/api/payment", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/payment")>()),
  patchAuthorize: vi.fn(),
}));

const start = vi.mocked(startPayment);
const authorize = vi.mocked(patchAuthorize);
const confirm = vi.mocked(confirmPurchase);
const card = { number: "4242424242424242", expiry: "12/30", cvv: "123" };

function httpError(status: number, data: unknown = {}) {
  return Object.assign(new AxiosError("HTTP error"), {
    response: { status, data },
  });
}

beforeEach(() => {
  start.mockReset();
  authorize.mockReset();
  confirm.mockReset();
});

describe("requestPaymentToken", () => {
  it("returns the token", async () => {
    start.mockResolvedValueOnce({ token: "pay_tok_1", expiresAt: "x" });
    expect(await requestPaymentToken()).toEqual({
      status: "success",
      token: "pay_tok_1",
    });
    expect(start).toHaveBeenCalledWith({ timeout: 15_000 });
  });

  it.each([
    [401, { status: "expired" }],
    [
      409,
      { status: "error", message: "No tienes asientos reservados para pagar." },
    ],
    [
      502,
      {
        status: "error",
        message: "No se pudo preparar el pago. Inténtalo de nuevo.",
      },
    ],
  ])("maps %i", async (status, expected) => {
    start.mockRejectedValueOnce(httpError(status));
    expect(await requestPaymentToken()).toEqual(expected);
  });
});

describe("authorizeCard", () => {
  it("sends the card with the idempotency key", async () => {
    authorize.mockResolvedValueOnce({ token: "t", status: "AUTHORIZED" });

    expect(await authorizeCard("t", card, "key-1")).toEqual({
      status: "authorized",
    });
    expect(authorize).toHaveBeenCalledWith(
      { token: "t", cardDetails: card },
      { "Idempotency-Key": "key-1" },
      { timeout: 15_000 },
    );
  });

  it.each([
    ["declined card", httpError(400, { status: "DECLINED" }), "declined"],
    ["attempt limit", httpError(429, { status: "VOID" }), "void"],
    [
      "expired session",
      httpError(409, { error: { code: "SESSION_EXPIRED" } }),
      "expired",
    ],
    ["invalid body", httpError(400, {}), "error"],
    ["provider outage", httpError(502), "error"],
    ["network failure", new Error("offline"), "error"],
  ])("maps a %s", async (_, error, status) => {
    authorize.mockRejectedValueOnce(error);
    expect(await authorizeCard("t", card, "k")).toMatchObject({ status });
  });

  it("treats a pending authorization as an error", async () => {
    authorize.mockResolvedValueOnce({ token: "t", status: "PENDING" });
    expect(await authorizeCard("t", card, "k")).toMatchObject({
      status: "error",
    });
  });
});

describe("payPurchase", () => {
  it("returns the issued tickets", async () => {
    const tickets = [
      {
        eventId: "e",
        seatNumber: "A-1",
        ticketCode: "TK-1",
        createdAt: "2026-12-09T00:00:00Z",
      },
    ];
    confirm.mockResolvedValueOnce({ purchaseId: "p", tickets });

    expect(await payPurchase("key-1")).toEqual({ status: "success", tickets });
    expect(confirm).toHaveBeenCalledWith(
      { "Idempotency-Key": "key-1" },
      { timeout: 15_000 },
    );
  });

  it("maps an expired session", async () => {
    confirm.mockRejectedValueOnce(httpError(401));
    expect(await payPurchase("k")).toEqual({ status: "expired" });
  });

  it("explains a seat sold meanwhile", async () => {
    confirm.mockRejectedValueOnce(
      httpError(409, { statusCode: "SEAT_ALREADY_SOLD" }),
    );
    expect(await payPurchase("k")).toEqual({
      status: "error",
      message:
        "Uno de tus asientos ya fue vendido. No se realizó ningún cobro.",
    });
  });

  it("falls back to a generic message", async () => {
    confirm.mockRejectedValueOnce(httpError(504));
    expect(await payPurchase("k")).toMatchObject({ status: "error" });
  });
});

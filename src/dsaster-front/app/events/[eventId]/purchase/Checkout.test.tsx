import { StrictMode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Event } from "@/api/search";
import { reserveSeat } from "@/api/booking";
import { getVenueMap, type MapVersion } from "@/api/venue";
import Checkout from "@/app/events/[eventId]/purchase/Checkout";
import {
  getSeatAvailability,
  SeatStatus,
} from "@/app/lib/get-seat-availability";
import { authorizeCard, payPurchase, requestPaymentToken } from "@/app/lib/pay";
import { startCheckout } from "@/app/lib/start-checkout";

const { mockReplace } = vi.hoisted(() => ({ mockReplace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
vi.mock("@/app/lib/start-checkout", () => ({ startCheckout: vi.fn() }));
vi.mock("@/app/lib/pay", () => ({
  requestPaymentToken: vi.fn(),
  authorizeCard: vi.fn(),
  payPurchase: vi.fn(),
}));
vi.mock("@/app/lib/get-seat-availability", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/get-seat-availability")>()),
  getSeatAvailability: vi.fn(),
}));
vi.mock("@/api/booking", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/booking")>()),
  reserveSeat: vi.fn(),
  releaseSeat: vi.fn(),
}));
vi.mock("@/api/venue", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/venue")>()),
  getVenueMap: vi.fn(),
}));

const event: Event = {
  id: "event-1",
  name: "Evento del backend",
  artist: "Artista del backend",
  date: "2026-10-18T20:30:00Z",
  venue: {
    id: "venue-1",
    name: "Recinto del backend",
    location: "Ciudad del backend",
  },
};
const venueMap: MapVersion = {
  venueId: "venue-1",
  version: 1,
  createdAt: "2026-12-09T12:00:00Z",
  stage: {
    outline: [
      { x: 0.4, y: 0.1 },
      { x: 0.6, y: 0.1 },
      { x: 0.6, y: 0.2 },
      { x: 0.4, y: 0.2 },
    ],
  },
  zones: [],
  seats: [],
};
const start = vi.mocked(startCheckout);
const getSeats = vi.mocked(getSeatAvailability);
const getMap = vi.mocked(getVenueMap);
const reserve = vi.mocked(reserveSeat);
const requestToken = vi.mocked(requestPaymentToken);
const authorize = vi.mocked(authorizeCard);
const pay = vi.mocked(payPurchase);
const ticket = {
  eventId: event.id,
  seatNumber: "A-1",
  row: "A",
  ticketCode: "TK-0123456789abcdef",
  createdAt: "2026-12-09T00:00:00Z",
};

function futureExpiry(): string {
  return new Date(Date.now() + 10 * 60_000).toISOString();
}

beforeEach(() => {
  start.mockReset().mockResolvedValue({
    status: "success",
    expiresAt: futureExpiry(),
    purchaseId: "00000000-0000-4000-8000-000000000000",
  });
  getSeats.mockReset().mockResolvedValue({ status: "success", seats: [] });
  getMap.mockReset().mockResolvedValue(venueMap);
  reserve.mockReset().mockResolvedValue({
    seatNumber: "A-1",
    expiresAt: futureExpiry(),
  });
  mockReplace.mockReset();
  requestToken
    .mockReset()
    .mockResolvedValue({ status: "success", token: "pay_tok_1" });
  authorize.mockReset().mockResolvedValue({ status: "authorized" });
  pay.mockReset().mockResolvedValue({ status: "success", tickets: [ticket] });
});

function currentStep() {
  return screen
    .getByRole("list", { name: "Pasos de compra" })
    .querySelector('[aria-current="step"]');
}

async function fillBuyerDetails(user = userEvent.setup()) {
  await user.type(screen.getByLabelText("Nombre completo"), "  Ada  ");
  await user.type(
    screen.getByLabelText("Correo electrónico"),
    "ada@example.com ",
  );
  await user.click(screen.getByRole("button", { name: "Iniciar compra" }));
  await screen.findByRole("heading", { name: "Elige tus asientos", level: 1 });
}

async function goToPayment(user = userEvent.setup(), strict = false) {
  getSeats.mockResolvedValue({
    status: "success",
    seats: [
      {
        eventSeatId: "ticket-1",
        seatNumber: "A-1",
        status: SeatStatus.Available,
        price: 65.5,
      },
    ],
  });
  const checkout = <Checkout event={event} />;
  render(strict ? <StrictMode>{checkout}</StrictMode> : checkout);
  await fillBuyerDetails(user);
  await user.click(
    await screen.findByRole("checkbox", { name: /A-1, Disponible/ }),
  );
  await user.click(screen.getByRole("button", { name: "Reservar 1 asiento" }));
  const continueButton = screen.getByRole("button", {
    name: "Continuar al pago",
  });
  await waitFor(() => expect(continueButton).toBeEnabled());
  await user.click(continueButton);
  await waitFor(() =>
    expect(screen.getByLabelText("Número de tarjeta")).toBeEnabled(),
  );
}

async function fillCard(
  user: ReturnType<typeof userEvent.setup>,
  number: string,
) {
  await user.clear(screen.getByLabelText("Número de tarjeta"));
  await user.type(screen.getByLabelText("Número de tarjeta"), number);
  await user.clear(screen.getByLabelText("Fecha de vencimiento"));
  await user.type(screen.getByLabelText("Fecha de vencimiento"), "12/30");
  await user.clear(screen.getByLabelText("CVV"));
  await user.type(screen.getByLabelText("CVV"), "123");
  await user.click(screen.getByRole("button", { name: "Pagar" }));
}

describe("Checkout", () => {
  it("shows every step and starts on buyer details", () => {
    render(<Checkout event={event} />);

    for (const label of ["Datos", "Asientos", "Pago", "Listo"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(currentStep()).toHaveTextContent("Datos");
    expect(
      screen.getByRole("link", { name: "Volver al evento" }),
    ).toHaveAttribute("href", `/events/${event.id}`);
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  });

  it("blocks invalid details without calling the API", async () => {
    const user = userEvent.setup();
    render(<Checkout event={event} />);

    await user.type(screen.getByLabelText("Correo electrónico"), "not-email");
    await user.click(screen.getByRole("button", { name: "Iniciar compra" }));

    expect(
      screen.getByText("Introduce tu nombre completo."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Introduce un correo electrónico válido."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nombre completo")).toHaveFocus();
    expect(start).not.toHaveBeenCalled();
    expect(currentStep()).toHaveTextContent("Datos");
  });

  it("shows the email error when Booking rejects it", async () => {
    const user = userEvent.setup();
    start.mockResolvedValueOnce({
      status: "invalid",
      email: "Introduce un correo electrónico válido.",
    });
    render(<Checkout event={event} />);

    await user.type(screen.getByLabelText("Nombre completo"), "Ada");
    await user.type(screen.getByLabelText("Correo electrónico"), "a@a");
    await user.click(screen.getByRole("button", { name: "Iniciar compra" }));

    expect(
      await screen.findByText("Introduce un correo electrónico válido."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Correo electrónico")).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(currentStep()).toHaveTextContent("Datos");
  });

  it("blocks a name over 64 characters without calling the API", async () => {
    const user = userEvent.setup();
    render(<Checkout event={event} />);

    await user.type(screen.getByLabelText("Nombre completo"), "a".repeat(65));
    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "ada@example.com",
    );
    await user.click(screen.getByRole("button", { name: "Iniciar compra" }));

    expect(
      screen.getByText("Tu nombre no puede tener más de 64 caracteres."),
    ).toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();
  });

  it("starts the purchase and shows the countdown timer", async () => {
    const user = userEvent.setup();
    render(<Checkout event={event} />);

    await fillBuyerDetails(user);

    expect(start).toHaveBeenCalledExactlyOnceWith(event.id, {
      fullName: "Ada",
      email: "ada@example.com",
    });
    expect(currentStep()).toHaveTextContent("Asientos");
    expect(screen.getByRole("timer")).toBeInTheDocument();
    expect(screen.queryByLabelText("Nombre completo")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Correo electrónico"),
    ).not.toBeInTheDocument();
  });

  it("reserves the selected seat and moves to the payment tab", async () => {
    const user = userEvent.setup();
    getSeats.mockResolvedValue({
      status: "success",
      seats: [
        {
          eventSeatId: "ticket-1",
          seatNumber: "A-1",
          status: SeatStatus.Available,
          price: 0,
        },
      ],
    });
    render(<Checkout event={event} />);
    await fillBuyerDetails(user);

    await user.click(
      await screen.findByRole("checkbox", { name: /A-1, Disponible/ }),
    );
    expect(reserve).not.toHaveBeenCalled();

    const reserveButton = screen.getByRole("button", {
      name: "Reservar 1 asiento",
    });
    await waitFor(() => expect(reserveButton).toBeEnabled());
    await user.click(reserveButton);
    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "ticket-1"),
    );

    const continueButton = screen.getByRole("button", {
      name: "Continuar al pago",
    });
    await waitFor(() => expect(continueButton).toBeEnabled());
    await user.click(continueButton);

    expect(currentStep()).toHaveTextContent("Pago");
    expect(screen.getByRole("heading", { name: "Pago" })).toBeInTheDocument();
  });

  it("stays on details when starting the purchase fails", async () => {
    const user = userEvent.setup();
    start.mockResolvedValueOnce({
      status: "error",
      message: "Demasiados intentos. Espera un momento e inténtalo de nuevo.",
    });
    render(<Checkout event={event} />);

    await user.type(screen.getByLabelText("Nombre completo"), "Ada");
    await user.type(
      screen.getByLabelText("Correo electrónico"),
      "ada@example.com",
    );
    await user.click(screen.getByRole("button", { name: "Iniciar compra" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demasiados intentos. Espera un momento e inténtalo de nuevo.",
    );
    expect(currentStep()).toHaveTextContent("Datos");
    expect(
      screen.getByRole("button", { name: "Iniciar compra" }),
    ).toBeEnabled();
  });

  it("informs and returns to the event details when the session expires", async () => {
    const user = userEvent.setup();
    start.mockResolvedValue({
      status: "success",
      expiresAt: "2000-01-01T00:00:00Z",
      purchaseId: "00000000-0000-4000-8000-000000000000",
    });
    render(<Checkout event={event} />);

    await fillBuyerDetails(user);

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(`/events/${event.id}`),
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Tu tiempo para completar la compra terminó.",
    );
  });

  it("pays with a card and shows the tickets", async () => {
    const user = userEvent.setup();
    await goToPayment(user);

    await fillCard(user, "4242 4242 4242 4242");

    expect(
      await screen.findByRole("heading", { name: "¡Ya estás dentro!" }),
    ).toBeInTheDocument();
    expect(authorize).toHaveBeenCalledWith(
      "pay_tok_1",
      { number: "4242424242424242", expiry: "12/30", cvv: "123" },
      expect.any(String),
    );
    expect(pay).toHaveBeenCalledOnce();
    const stepItems = within(
      screen.getByRole("list", { name: "Pasos de compra" }),
    ).getAllByRole("listitem");
    expect(stepItems[3]).toHaveClass("is-done");
    expect(stepItems[3]).toHaveTextContent("Listo");
    expect(stepItems[3]).toHaveTextContent("(completado)");
    expect(screen.getByText(/US\$65\.50/)).toBeInTheDocument();
    expect(screen.getByText(/con la tarjeta terminada en/)).toBeInTheDocument();
    expect(screen.getByText("4242")).toBeInTheDocument();
    expect(screen.getByText("A-1")).toBeInTheDocument();
    expect(screen.getByText("TK-0123456789abcdef")).toBeInTheDocument();
    expect(screen.queryByText(/^ORD-/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Volver al evento" }),
    ).toHaveAttribute("href", `/events/${event.id}`);
    expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  });

  it("asks Booking for the payment token once in Strict Mode", async () => {
    await goToPayment(userEvent.setup(), true);

    expect(requestToken).toHaveBeenCalledOnce();
  });

  it("blocks an invalid card without calling Payment", async () => {
    const user = userEvent.setup();
    await goToPayment(user);

    await user.click(screen.getByRole("button", { name: "Pagar" }));

    expect(
      screen.getByText("Introduce el número de tu tarjeta."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Número de tarjeta")).toHaveFocus();
    expect(authorize).not.toHaveBeenCalled();
  });

  it("formats the card as the buyer types and moves to the next field", async () => {
    const user = userEvent.setup();
    await goToPayment(user);

    await user.type(
      screen.getByLabelText("Número de tarjeta"),
      "4242424242424242",
    );
    expect(screen.getByLabelText("Número de tarjeta")).toHaveValue(
      "4242 4242 4242 4242",
    );
    expect(screen.getByLabelText("Fecha de vencimiento")).toHaveFocus();

    await user.keyboard("1230");
    expect(screen.getByLabelText("Fecha de vencimiento")).toHaveValue("12/30");
    expect(screen.getByLabelText("CVV")).toHaveFocus();
  });

  it("asks for the 4-digit code on American Express", async () => {
    const user = userEvent.setup();
    await goToPayment(user);

    await user.type(
      screen.getByLabelText("Número de tarjeta"),
      "378282246310005",
    );
    await user.type(screen.getByLabelText("CVV"), "123");
    await user.tab();

    expect(
      screen.getByText("El código de seguridad tiene 4 dígitos."),
    ).toBeInTheDocument();
  });

  it("lets the buyer try another card after a decline", async () => {
    const user = userEvent.setup();
    authorize.mockResolvedValueOnce({ status: "declined" });
    await goToPayment(user);

    await fillCard(user, "4000000000000002");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Tu tarjeta fue rechazada. Prueba con otra tarjeta.",
    );
    expect(pay).not.toHaveBeenCalled();

    await fillCard(user, "4242424242424242");
    expect(
      await screen.findByRole("heading", { name: "¡Ya estás dentro!" }),
    ).toBeInTheDocument();
    const [first, second] = authorize.mock.calls.map((call) => call[2]);
    expect(first).not.toBe(second);
  });

  it("ends the purchase when the payment token is void", async () => {
    const user = userEvent.setup();
    authorize.mockResolvedValueOnce({ status: "void" });
    await goToPayment(user);

    await fillCard(user, "4000000000000002");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demasiados intentos de pago. La compra no se puede completar.",
    );
    expect(screen.getByRole("button", { name: "Pagar" })).toBeDisabled();
    expect(screen.getByLabelText("Número de tarjeta")).toBeDisabled();
  });

  it("reuses the payment key when the buyer retries the sale", async () => {
    const user = userEvent.setup();
    pay.mockResolvedValueOnce({ status: "error", message: "Sin respuesta." });
    await goToPayment(user);

    await fillCard(user, "4242424242424242");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sin respuesta.",
    );
    await fillCard(user, "4242424242424242");

    await screen.findByRole("heading", { name: "¡Ya estás dentro!" });
    expect(pay.mock.calls[0][0]).toBe(pay.mock.calls[1][0]);
  });
});

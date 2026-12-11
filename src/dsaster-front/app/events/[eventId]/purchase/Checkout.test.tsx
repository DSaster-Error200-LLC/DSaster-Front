import { render, screen, waitFor } from "@testing-library/react";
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
import { startCheckout } from "@/app/lib/start-checkout";

const { mockReplace } = vi.hoisted(() => ({ mockReplace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
vi.mock("@/app/lib/start-checkout", () => ({ startCheckout: vi.fn() }));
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

function futureExpiry(): string {
  return new Date(Date.now() + 10 * 60_000).toISOString();
}

beforeEach(() => {
  start
    .mockReset()
    .mockResolvedValue({ status: "success", expiresAt: futureExpiry() });
  getSeats.mockReset().mockResolvedValue({ status: "success", seats: [] });
  getMap.mockReset().mockResolvedValue(venueMap);
  reserve.mockReset().mockResolvedValue({
    seatNumber: "A-1",
    expiresAt: futureExpiry(),
  });
  mockReplace.mockReset();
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
});

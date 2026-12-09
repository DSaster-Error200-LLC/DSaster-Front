import { AxiosError } from "axios";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Event } from "@/api/search";
import { releaseSeat, reserveSeat } from "@/api/booking";
import PurchaseForm from "@/app/events/[eventId]/purchase/PurchaseForm";
import {
  getSeatAvailability,
  SeatStatus,
  type Seat,
} from "@/app/lib/get-seat-availability";

vi.mock("@/app/lib/get-seat-availability", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/lib/get-seat-availability")>()),
  getSeatAvailability: vi.fn(),
}));
vi.mock("@/api/booking", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/booking")>()),
  reserveSeat: vi.fn(),
  releaseSeat: vi.fn(),
}));

const event: Event = {
  id: "event-1",
  name: "Evento del backend",
  artist: "Artista del backend",
  date: "2026-10-18T20:30:00Z",
  venue: { name: "Recinto del backend", location: "Ciudad del backend" },
};
const seats: Seat[] = [
  {
    eventSeatId: "seat-1",
    seatNumber: "A-1",
    status: SeatStatus.Available,
    price: 65.5,
  },
  {
    eventSeatId: "seat-2",
    seatNumber: "A-2",
    status: SeatStatus.Available,
    price: 35.5,
  },
  {
    eventSeatId: "seat-3",
    seatNumber: "A-3",
    status: SeatStatus.Sold,
    price: 20,
  },
  {
    eventSeatId: "seat-4",
    seatNumber: "A-4",
    status: SeatStatus.Available,
    price: 15,
  },
  {
    eventSeatId: "seat-5",
    seatNumber: "A-5",
    status: SeatStatus.Available,
    price: 10,
  },
];
const getSeats = vi.mocked(getSeatAvailability);
const reserve = vi.mocked(reserveSeat);
const release = vi.mocked(releaseSeat);

beforeEach(() => {
  getSeats.mockReset().mockResolvedValue({ status: "success", seats });
  reserve.mockReset().mockResolvedValue({
    seatNumber: "A-1",
    expiresAt: "2026-12-08T12:10:00Z",
  });
  release.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderForm(onSessionExpired: () => void = vi.fn()) {
  const onContinue = vi.fn();
  render(
    <PurchaseForm
      event={event}
      onContinue={onContinue}
      onSessionExpired={onSessionExpired}
    />,
  );
  return { onContinue };
}

async function pickAvailableSeat() {
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole("checkbox", { name: /A-1, Disponible/ }),
  );
  return user;
}

describe("seat selection and reservation", () => {
  it("only lets available seats be picked and sold seats stay disabled", async () => {
    renderForm();

    const group = await screen.findByRole("group", {
      name: "Elige tus asientos",
    });
    expect(
      within(group).getByRole("checkbox", { name: /A-3, Vendido/ }),
    ).toBeDisabled();
    expect(
      within(group).getByRole("checkbox", { name: /A-1, Disponible/ }),
    ).toBeEnabled();
  });

  it("reserves a newly selected seat and releases it when deselected", async () => {
    const user = userEvent.setup();
    renderForm();

    const first = await screen.findByRole("checkbox", {
      name: /A-1, Disponible/,
    });
    await user.click(first);

    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "seat-1"),
    );
    expect(first).toBeChecked();

    // Wait for the refresh to settle before toggling again.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Continuar al pago" }),
      ).toBeEnabled(),
    );

    await user.click(first);
    await waitFor(() =>
      expect(release).toHaveBeenCalledWith(event.id, "seat-1"),
    );
    expect(first).not.toBeChecked();
  });

  it("shows the running total and enables continue once a seat is selected", async () => {
    const { onContinue } = renderForm();

    const continueButton = screen.getByRole("button", {
      name: "Continuar al pago",
    });
    expect(continueButton).toBeDisabled();
    expect(
      screen.getByText("US$0.00", { selector: "p.text-mono-m" }),
    ).toBeInTheDocument();

    await pickAvailableSeat();
    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "seat-1"),
    );

    expect(screen.getByText("1 asiento seleccionado")).toBeInTheDocument();
    expect(
      screen.getByText("US$65.50", { selector: "p.text-mono-m" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(continueButton).toBeEnabled());

    await userEvent.click(continueButton);
    expect(onContinue).toHaveBeenCalledOnce();
  });

  it("explains the seat limit and blocks further selections", async () => {
    const user = userEvent.setup();
    reserve.mockImplementation((_eventId, seatId) =>
      seatId === "seat-5"
        ? Promise.reject(
            Object.assign(new AxiosError("Seat limit reached"), {
              response: {
                status: 409,
                data: {
                  statusCode: "SEAT_LIMIT_REACHED",
                  message:
                    "The purchase already holds the maximum number of seats.",
                },
              },
            }),
          )
        : Promise.resolve({
            seatNumber: "A-1",
            expiresAt: "2026-12-08T12:10:00Z",
          }),
    );
    renderForm();

    for (const name of [
      /A-1, Disponible/,
      /A-2, Disponible/,
      /A-4, Disponible/,
    ]) {
      await user.click(await screen.findByRole("checkbox", { name }));
    }
    await waitFor(() => expect(reserve).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Continuar al pago" }),
      ).toBeEnabled(),
    );

    const extra = screen.getByRole("checkbox", {
      name: /A-5, Disponible/,
    });
    await user.click(extra);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Has alcanzado el máximo de 3 asientos por compra.",
    );
    expect(extra).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: /A-1, Disponible/ }),
    ).toBeChecked();

    await user.click(extra);
    expect(
      reserve.mock.calls.filter(([, seatId]) => seatId === "seat-5"),
    ).toHaveLength(1);
  });

  it("scrolls to the continue button from the floating shortcut", async () => {
    const user = userEvent.setup();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      top: 2000,
      bottom: 2050,
      left: 0,
      right: 100,
      width: 100,
      height: 50,
      x: 0,
      y: 2000,
      toJSON: () => ({}),
    });
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollIntoView",
    );
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      renderForm();

      const shortcut = await screen.findByRole("button", {
        name: "Ir al final",
      });
      await user.click(shortcut);

      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "center",
      });
    } finally {
      if (originalScrollIntoView) {
        Object.defineProperty(
          HTMLElement.prototype,
          "scrollIntoView",
          originalScrollIntoView,
        );
      } else {
        delete (HTMLElement.prototype as { scrollIntoView?: unknown })
          .scrollIntoView;
      }
    }
  });

  it("informs the buyer when a reservation fails", async () => {
    reserve.mockRejectedValueOnce(new Error("Seat conflict"));
    renderForm();

    await pickAvailableSeat();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudieron actualizar tus asientos.",
    );
  });

  it("reports a 401 as an expired session", async () => {
    const onSessionExpired = vi.fn();
    reserve.mockRejectedValueOnce(
      Object.assign(new AxiosError("Session expired"), {
        response: { status: 401 },
      }),
    );
    renderForm(onSessionExpired);

    await pickAvailableSeat();

    await waitFor(() => expect(onSessionExpired).toHaveBeenCalledOnce());
  });
});

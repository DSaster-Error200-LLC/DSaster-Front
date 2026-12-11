import { AxiosError } from "axios";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Event } from "@/api/search";
import { getVenueMap, type MapVersion } from "@/api/venue";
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
  zones: [
    {
      id: "zone-a",
      name: "Zona A",
      outline: [
        { x: 0.2, y: 0.3 },
        { x: 0.8, y: 0.3 },
        { x: 0.8, y: 0.8 },
      ],
    },
  ],
  seats: [
    {
      id: "map-seat-1",
      label: "A-1",
      row: "A",
      zone: "zone-a",
      position: { x: 0.3, y: 0.4 },
    },
  ],
};
const getSeats = vi.mocked(getSeatAvailability);
const reserve = vi.mocked(reserveSeat);
const release = vi.mocked(releaseSeat);
const getMap = vi.mocked(getVenueMap);

beforeEach(() => {
  getSeats.mockReset().mockResolvedValue({ status: "success", seats });
  getMap.mockReset().mockResolvedValue(venueMap);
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

async function seatCheckbox(seatNumber: string) {
  return screen.findByRole("checkbox", {
    name: new RegExp(`^${seatNumber},`),
  });
}

async function pickSeat(
  user: ReturnType<typeof userEvent.setup>,
  seatNumber: string,
) {
  const checkbox = await seatCheckbox(seatNumber);
  await user.click(checkbox);
  return checkbox;
}

async function waitForHeldSeats() {
  const continueButton = await screen.findByRole("button", {
    name: "Continuar al pago",
  });
  await waitFor(() => expect(continueButton).toBeEnabled());
  return continueButton;
}

/**
 * Finishes the oldest pending booking request and lets the hook run its
 * follow-up work before the next assertion.
 */
async function settleNextRequest(pending: (() => void)[]) {
  await act(async () => {
    pending.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("seat selection and reservation", () => {
  it("loads and renders the map for the event venue", async () => {
    let requestedVenueId: string | undefined;
    let hasRequestSignal = false;
    let requestBaseURL: string | undefined;
    getMap.mockImplementationOnce((venueId, _params, options) => {
      requestedVenueId = venueId;
      hasRequestSignal = options?.signal !== undefined;
      requestBaseURL = options?.baseURL;
      return Promise.resolve(venueMap);
    });
    renderForm();

    const map = await screen.findByRole("img", {
      name: "Mapa del recinto con escenario, zonas y asientos",
    });

    expect(requestedVenueId).toBe(event.venue.id);
    expect(hasRequestSignal).toBe(true);
    expect(requestBaseURL).toBe("");
    expect(map.querySelectorAll("polygon")).toHaveLength(2);
    expect(map.querySelectorAll("circle")).toHaveLength(1);
    expect(map.querySelector("polygon")?.getAttribute("points")).toBe(
      "400,100 600,100 600,200 400,200",
    );
  });

  it("only lets available seats be picked and sold seats stay disabled", async () => {
    renderForm();

    const group = await screen.findByRole("group", {
      name: "Asientos disponibles",
    });
    expect(
      screen.getByRole("checkbox", { name: /A-3, Vendido/ }),
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: /A-1, Disponible/ }),
    ).toBeEnabled();
    expect(group).toBeInTheDocument();
  });

  it("groups the seat map by zone, then by row and number", async () => {
    getSeats.mockResolvedValueOnce({
      status: "success",
      seats: [
        {
          eventSeatId: "general-a10",
          seatNumber: "A-10",
          row: "A",
          zoneId: "zone-general",
          zoneName: "General",
          status: SeatStatus.Available,
          price: 10,
        },
        {
          eventSeatId: "pro-b1",
          seatNumber: "B-1",
          row: "B",
          zoneId: "zone-pro",
          zoneName: "Pro",
          status: SeatStatus.Available,
          price: 20,
        },
        {
          eventSeatId: "general-a2",
          seatNumber: "A-2",
          row: "A",
          zoneId: "zone-general",
          zoneName: "General",
          status: SeatStatus.Available,
          price: 10,
        },
        {
          eventSeatId: "pro-a2",
          seatNumber: "A-2",
          row: "A",
          zoneId: "zone-pro",
          zoneName: "Pro",
          status: SeatStatus.Available,
          price: 20,
        },
      ],
    });
    renderForm();

    const zoneHeadings = await screen.findAllByRole("heading", { level: 3 });
    expect(zoneHeadings.map((heading) => heading.textContent)).toEqual([
      "General",
      "Pro",
    ]);

    const general = screen.getByRole("region", { name: "General" });
    const generalSeats = within(general).getAllByRole("checkbox");
    expect(generalSeats[0]).toHaveAccessibleName(/^A-2,/);
    expect(generalSeats[1]).toHaveAccessibleName(/^A-10,/);

    const pro = screen.getByRole("region", { name: "Pro" });
    const proSeats = within(pro).getAllByRole("checkbox");
    expect(proSeats[0]).toHaveAccessibleName(/^A-2,/);
    expect(proSeats[1]).toHaveAccessibleName(/^B-1,/);
  });

  it("holds the whole selection only when the reserve button is pressed", async () => {
    const user = userEvent.setup();
    renderForm();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");

    expect(reserve).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Continuar al pago" }),
    ).not.toBeInTheDocument();

    const reserveButton = screen.getByRole("button", {
      name: "Reservar 2 asientos",
    });
    expect(reserveButton).toBeEnabled();
    await user.click(reserveButton);

    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "seat-1"),
    );
    expect(reserve).toHaveBeenCalledWith(event.id, "seat-2");
    expect(reserve).toHaveBeenCalledTimes(2);

    expect(
      await screen.findByText("Los asientos A-1 y A-2 son tuyos"),
    ).toBeInTheDocument();
    await waitForHeldSeats();
    expect(
      screen.getByText("Toca otros asientos para cambiar."),
    ).toBeInTheDocument();
  });

  it("caps the selection at the booking API limit", async () => {
    const user = userEvent.setup();
    renderForm();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");
    await pickSeat(user, "A-4");

    expect(await seatCheckbox("A-5")).toBeDisabled();
    expect(
      screen.getByText(
        "Has elegido el máximo de 3 asientos. Suelta uno para elegir otro.",
      ),
    ).toBeInTheDocument();
    expect(reserve).not.toHaveBeenCalled();

    await user.click(await seatCheckbox("A-2"));

    await waitFor(() =>
      expect(screen.getByRole("checkbox", { name: /^A-5,/ })).toBeEnabled(),
    );
  });

  it("shows the running total and continues only after the hold", async () => {
    const user = userEvent.setup();
    const { onContinue } = renderForm();

    expect(screen.getByText("US$0.00")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continuar al pago" }),
    ).not.toBeInTheDocument();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");

    expect(screen.getByText("US$101.00")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reservar 2 asientos" }),
    ).toBeEnabled();

    await user.click(
      screen.getByRole("button", { name: "Reservar 2 asientos" }),
    );
    const continueButton = await waitForHeldSeats();

    await user.click(continueButton);
    expect(onContinue).toHaveBeenCalledOnce();
    expect(onContinue).toHaveBeenCalledWith(
      101,
      expect.arrayContaining([
        expect.objectContaining({ eventSeatId: "seat-1" }),
        expect.objectContaining({ eventSeatId: "seat-2" }),
      ]),
    );
  });

  it("switches seats by reserving the new ones before releasing the old ones", async () => {
    const user = userEvent.setup();
    renderForm();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");
    await user.click(
      screen.getByRole("button", { name: "Reservar 2 asientos" }),
    );
    await waitForHeldSeats();
    reserve.mockClear();
    release.mockClear();

    await user.click(await seatCheckbox("A-2"));
    await pickSeat(user, "A-4");

    expect(
      screen.getByRole("button", { name: "Cambiar a A-1 y A-4" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continuar al pago" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Tus asientos actuales solo se liberan si el cambio funciona.",
      ),
    ).toBeInTheDocument();
    expect(reserve).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Cambiar a A-1 y A-4" }),
    );

    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "seat-4"),
    );
    await waitFor(() =>
      expect(release).toHaveBeenCalledWith(event.id, "seat-2"),
    );
    expect(reserve.mock.invocationCallOrder[0]).toBeLessThan(
      release.mock.invocationCallOrder[0],
    );

    expect(await screen.findByText("Cambiado a A-1 y A-4")).toBeInTheDocument();
    expect(screen.getByText(/Hemos liberado A-2/)).toBeInTheDocument();
    await waitForHeldSeats();
  });

  it("releases first for a full switch and restores the old seats when it fails", async () => {
    const user = userEvent.setup();
    renderForm();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");
    await pickSeat(user, "A-4");
    await user.click(
      screen.getByRole("button", { name: "Reservar 3 asientos" }),
    );
    await waitForHeldSeats();
    reserve.mockClear();
    release.mockClear();
    reserve.mockImplementation((_eventId, seatId) =>
      seatId === "seat-5"
        ? Promise.reject(new Error("Seat conflict"))
        : Promise.resolve({
            seatNumber: "A-2",
            expiresAt: "2026-12-08T12:10:00Z",
          }),
    );

    await user.click(await seatCheckbox("A-2"));
    await user.click(await seatCheckbox("A-4"));
    await pickSeat(user, "A-5");

    const switchButton = screen.getByRole("button", {
      name: "Cambiar a A-1 y A-5",
    });
    await user.click(switchButton);

    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "seat-5"),
    );
    expect(release).toHaveBeenCalledWith(event.id, "seat-2");
    expect(release).toHaveBeenCalledWith(event.id, "seat-4");
    expect(release.mock.invocationCallOrder[0]).toBeLessThan(
      reserve.mock.invocationCallOrder[0],
    );

    await waitFor(() =>
      expect(reserve).toHaveBeenCalledWith(event.id, "seat-2"),
    );
    expect(reserve).toHaveBeenCalledWith(event.id, "seat-4");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo hacer el cambio.",
    );
    expect(
      screen.queryByRole("button", { name: "Continuar al pago" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Cambiar a A-1 y A-5" }),
    ).toBeInTheDocument();
  });

  it("releases held seats one at a time so the purchase is never changed twice at once", async () => {
    const user = userEvent.setup();
    renderForm();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");
    await user.click(
      screen.getByRole("button", { name: "Reservar 2 asientos" }),
    );
    await waitForHeldSeats();
    release.mockClear();

    const pendingReleases: (() => void)[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    release.mockImplementation(() => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      return new Promise<void>((resolve) => {
        pendingReleases.push(() => {
          inFlight -= 1;
          resolve();
        });
      });
    });

    await user.click(await seatCheckbox("A-1"));
    await user.click(await seatCheckbox("A-2"));
    await user.click(screen.getByRole("button", { name: "Soltar asientos" }));

    // BookingService answers SESSION_CONFLICT when two requests change the
    // same purchase at once, so the second release waits for the first one.
    await waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    expect(release).toHaveBeenCalledWith(event.id, "seat-1");

    await settleNextRequest(pendingReleases);

    await waitFor(() => expect(release).toHaveBeenCalledTimes(2));
    expect(release).toHaveBeenCalledWith(event.id, "seat-2");

    await settleNextRequest(pendingReleases);

    expect(
      await screen.findByText("Has soltado tus asientos"),
    ).toBeInTheDocument();
    expect(maxInFlight).toBe(1);
  });

  it("releases the seats it already held when one hold in the batch fails", async () => {
    const user = userEvent.setup();
    reserve.mockImplementation((_eventId, seatId) =>
      seatId === "seat-2"
        ? Promise.reject(new Error("Seat conflict"))
        : Promise.resolve({
            seatNumber: "A-1",
            expiresAt: "2026-12-08T12:10:00Z",
          }),
    );
    renderForm();

    await pickSeat(user, "A-1");
    await pickSeat(user, "A-2");
    await user.click(
      screen.getByRole("button", { name: "Reservar 2 asientos" }),
    );

    await waitFor(() =>
      expect(release).toHaveBeenCalledWith(event.id, "seat-1"),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudieron reservar tus asientos.",
    );
    expect(
      screen.getByRole("button", { name: "Reservar 2 asientos" }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Continuar al pago" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Nada reservado todavía.")).toBeInTheDocument();
  });

  it("scrolls to the action from the floating shortcut", async () => {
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

  it("reports a 401 as an expired session", async () => {
    const onSessionExpired = vi.fn();
    reserve.mockRejectedValue(
      Object.assign(new AxiosError("Session expired"), {
        response: { status: 401 },
      }),
    );
    const user = userEvent.setup();
    renderForm(onSessionExpired);

    await pickSeat(user, "A-1");
    await user.click(
      screen.getByRole("button", { name: "Reservar 1 asiento" }),
    );

    await waitFor(() => expect(onSessionExpired).toHaveBeenCalledOnce());
  });
});

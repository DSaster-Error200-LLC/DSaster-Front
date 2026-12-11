import { AxiosError } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEventSeats } from "@/api/booking";
import {
  getSeatAvailability,
  SeatStatus,
} from "@/app/lib/get-seat-availability";

vi.mock("@/api/booking", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/booking")>()),
  getEventSeats: vi.fn(),
}));

const eventSeats = vi.mocked(getEventSeats);

beforeEach(() => {
  eventSeats.mockReset();
});

describe("getSeatAvailability", () => {
  it("maps the documented 200 seats and converts the API price to dollars", async () => {
    eventSeats.mockResolvedValueOnce([
      {
        eventSeatId: "seat-1",
        seatNumber: "A-1",
        row: "A",
        status: "Available",
        zoneId: "zone-a",
        zoneName: "Pro",
        price: 65500,
      },
      {
        eventSeatId: "seat-2",
        seatNumber: "B-2",
        status: "Reserved",
        zoneId: "zone-a",
        price: 3500,
      },
      {
        eventSeatId: "seat-3",
        seatNumber: "C-3",
        status: "Sold",
        zoneId: "zone-a",
        price: null,
      },
    ]);
    const { signal } = new AbortController();

    const result = await getSeatAvailability("event-1", signal);

    expect(eventSeats).toHaveBeenCalledWith(
      "event-1",
      expect.objectContaining({ signal }),
    );
    expect(result).toEqual({
      status: "success",
      seats: [
        {
          eventSeatId: "seat-1",
          seatNumber: "A-1",
          row: "A",
          zoneId: "zone-a",
          zoneName: "Pro",
          status: SeatStatus.Available,
          price: 65.5,
        },
        {
          eventSeatId: "seat-2",
          seatNumber: "B-2",
          zoneId: "zone-a",
          status: SeatStatus.Reserved,
          price: 3.5,
        },
        {
          eventSeatId: "seat-3",
          seatNumber: "C-3",
          zoneId: "zone-a",
          status: SeatStatus.Sold,
          price: 0,
        },
      ],
    });
  });

  it("orders the returned seats by row and number, with rowless seats last", async () => {
    eventSeats.mockResolvedValueOnce([
      {
        eventSeatId: "seat-a10",
        seatNumber: "A-10",
        row: "A",
        status: "Available",
        zoneId: "zone-a",
        price: 1000,
      },
      {
        eventSeatId: "seat-2",
        seatNumber: "2",
        status: "Available",
        zoneId: "zone-a",
        price: 1000,
      },
      {
        eventSeatId: "seat-a2",
        seatNumber: "A-2",
        row: "A",
        status: "Available",
        zoneId: "zone-a",
        price: 1000,
      },
      {
        eventSeatId: "seat-7",
        seatNumber: "7",
        status: "Available",
        zoneId: "zone-a",
        price: 1000,
      },
      {
        eventSeatId: "seat-b1",
        seatNumber: "B-1",
        row: "B",
        status: "Available",
        zoneId: "zone-a",
        price: 1000,
      },
    ]);

    const result = await getSeatAvailability(
      "event-1",
      new AbortController().signal,
    );

    expect(result.status).toBe("success");
    if (result.status !== "success") return;
    expect(result.seats.map((seat) => seat.seatNumber)).toEqual([
      "A-2",
      "A-10",
      "B-1",
      "2",
      "7",
    ]);
  });

  it("collapses exact repeats within a zone but keeps the same label in another zone", async () => {
    eventSeats.mockResolvedValueOnce([
      {
        eventSeatId: "seat-pro-1",
        seatNumber: "10",
        row: "I",
        status: "Available",
        zoneId: "z-pro",
        zoneName: "Pro",
        price: 3000,
      },
      {
        eventSeatId: "seat-pro-2",
        seatNumber: "10",
        row: "I",
        status: "Available",
        zoneId: "z-pro",
        zoneName: "Pro",
        price: 3000,
      },
      {
        eventSeatId: "seat-general-1",
        seatNumber: "10",
        row: "I",
        status: "Available",
        zoneId: "z-general",
        zoneName: "General",
        price: 5000,
      },
    ]);

    const result = await getSeatAvailability(
      "event-1",
      new AbortController().signal,
    );

    expect(result.status).toBe("success");
    if (result.status !== "success") return;
    expect(result.seats).toHaveLength(2);
    expect(result.seats.map((seat) => seat.zoneName)).toEqual(
      expect.arrayContaining(["General", "Pro"]),
    );
  });

  it("reports the documented 404 as a missing event", async () => {
    eventSeats.mockRejectedValueOnce(
      Object.assign(new AxiosError("Event was not found"), {
        response: { status: 404 },
      }),
    );

    await expect(
      getSeatAvailability("missing-event", new AbortController().signal),
    ).resolves.toEqual({ status: "missing" });
  });

  it.each([
    new Error("Network failure"),
    Object.assign(new AxiosError("Server failure"), {
      response: { status: 500 },
    }),
  ])("reports any other failure as an error: %s", async (failure) => {
    eventSeats.mockRejectedValueOnce(failure);

    await expect(
      getSeatAvailability("event-1", new AbortController().signal),
    ).resolves.toEqual({ status: "error" });
  });
});

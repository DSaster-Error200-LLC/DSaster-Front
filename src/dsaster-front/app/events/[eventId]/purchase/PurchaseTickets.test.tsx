import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TicketResponse } from "@/api/booking";
import type { Event } from "@/api/search";
import PurchaseTickets from "@/app/events/[eventId]/purchase/PurchaseTickets";
import { SeatStatus, type Seat } from "@/app/lib/get-seat-availability";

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
const heldSeats: Seat[] = [
  {
    eventSeatId: "seat-1",
    seatNumber: "7",
    row: "J",
    zoneName: "Pro",
    status: SeatStatus.Available,
    price: 65,
  },
  {
    eventSeatId: "seat-2",
    seatNumber: "I2",
    zoneName: "General",
    status: SeatStatus.Available,
    price: 65,
  },
  {
    eventSeatId: "seat-3",
    seatNumber: "3",
    status: SeatStatus.Available,
    price: 65,
  },
];
const tickets: TicketResponse[] = [
  {
    eventId: event.id,
    seatNumber: "7",
    row: null,
    ticketCode: "TK-1",
    createdAt: "2026-12-09T00:00:00Z",
  },
  {
    eventId: event.id,
    seatNumber: "2",
    row: null,
    ticketCode: "TK-2",
    createdAt: "2026-12-09T00:00:00Z",
  },
  {
    eventId: event.id,
    seatNumber: "3",
    row: null,
    ticketCode: "TK-3",
    createdAt: "2026-12-09T00:00:00Z",
  },
];

describe("PurchaseTickets", () => {
  it("lists each ticket with its seat and code, rowless seats last", () => {
    render(
      <PurchaseTickets
        event={event}
        tickets={tickets}
        heldSeats={heldSeats}
        total={195}
        cardLast4="4242"
      />,
    );

    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "I2 · GeneralTK-2",
      "J7 · ProTK-1",
      "3TK-3",
    ]);
  });
});

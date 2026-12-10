import { defineConfig } from "orval";

const searchRelease = "v1.6.1";
const bookingRelease = "v2.1.0";
const venueRelease = "v0.4.1";
const paymentRelease = "v0.3.0";

export default defineConfig({
  search: {
    input: {
      target:
        "https://github.com/DSaster-Error200-LLC" +
        `/DSaster-SearchService/releases/download/${searchRelease}` +
        "/openapi.yml",
    },
    output: {
      target: "./api/search.ts",
      httpClient: "axios",
      override: {
        mutator: {
          path: "./app/lib/api-mutator.ts",
          name: "searchInstance",
        },
      },
    },
  },
  booking: {
    input: {
      target:
        "https://github.com/zackspike" +
        `/sales-module/releases/download/${bookingRelease}` +
        "/openapi.json",
    },
    output: {
      target: "./api/booking.ts",
      httpClient: "axios",
      headers: true,
      override: {
        mutator: {
          path: "./app/lib/api-mutator.ts",
          name: "bookingInstance",
        },
      },
    },
  },
  venue: {
    input: {
      target:
        "https://github.com/HectorBarrera13/venues" +
        `/releases/download/${venueRelease}` +
        "/openapi.json",
    },
    output: {
      target: "./api/venue.ts",
      httpClient: "axios",
      headers: true,
      override: {
        mutator: {
          path: "./app/lib/api-mutator.ts",
          name: "venueInstance",
        },
      },
    },
  },
  payment: {
    input: {
      target:
        "https://github.com/DanielKao72" +
        `/TicketDSaster-Payment/releases/download/${paymentRelease}` +
        "/openapi.json",
    },
    output: {
      target: "./api/payment.ts",
      httpClient: "axios",
      headers: true,
      override: {
        mutator: {
          path: "./app/lib/api-mutator.ts",
          name: "paymentInstance",
        },
      },
    },
  },
});

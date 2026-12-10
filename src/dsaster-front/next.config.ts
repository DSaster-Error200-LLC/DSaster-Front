import type { NextConfig } from "next";

const DEFAULT_SEARCH_API_URL = "http://localhost:5201";
const DEFAULT_BOOKING_API_URL = "http://localhost:5283";
const DEFAULT_VENUE_API_URL = "http://localhost:5284";
const DEFAULT_PAYMENT_API_URL = "http://localhost:5285";

function stripTrailingSlashes(value: string) {
  let url = value.trim();
  while (url.endsWith("/")) url = url.slice(0, -1);
  return url;
}

const nextConfig: NextConfig = {
  output: "standalone",
  // The design-system package ships TypeScript source; bundle it with the app.
  transpilePackages: ["@dsaster/ui"],
  rewrites() {
    const search = stripTrailingSlashes(
      process.env.SEARCH_API_URL ?? DEFAULT_SEARCH_API_URL,
    );
    const booking = stripTrailingSlashes(
      process.env.BOOKING_API_URL ?? DEFAULT_BOOKING_API_URL,
    );
    const venue = stripTrailingSlashes(
      process.env.VENUE_API_URL ?? DEFAULT_VENUE_API_URL,
    );

    const payment = stripTrailingSlashes(
      process.env.PAYMENT_API_URL ?? DEFAULT_PAYMENT_API_URL,
    );

    return [
      ...(search
        ? [{ source: "/api/search/:path*", destination: `${search}/:path*` }]
        : []),
      // Booking scopes its purchase cookie to /booking, so the browser must call
      // the proxy under that same prefix or the cookie is not sent.
      ...(booking
        ? [{ source: "/booking/:path*", destination: `${booking}/:path*` }]
        : []),
      ...(venue
        ? [{ source: "/venues/:path*", destination: `${venue}/:path*` }]
        : []),
      ...(payment
        ? [{ source: "/payment/:path*", destination: `${payment}/:path*` }]
        : []),
    ];
  },
};

export default nextConfig;

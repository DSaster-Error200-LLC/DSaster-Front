import {
  AxiosError,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from "axios";
import axios from "axios";
import { describe, expect, it } from "vitest";
import {
  bookingInstance,
  searchInstance,
  venueInstance,
  paymentInstance,
} from "@/app/lib/api-mutator";
import { getVenueMap as getVenueMapRequest } from "@/api/venue";

async function captureRequestConfig<T>(
  request: (adapter: AxiosAdapter) => Promise<T>,
): Promise<InternalAxiosRequestConfig> {
  let capturedConfig: InternalAxiosRequestConfig | undefined;
  const adapter: AxiosAdapter = (config) => {
    capturedConfig = config;
    return Promise.resolve({
      data: "ok",
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
  };

  await request(adapter);

  if (!capturedConfig) {
    throw new Error("The Axios adapter was not called");
  }
  return capturedConfig;
}

describe("API clients", () => {
  it.each([
    {
      name: "booking",
      baseURL: "/booking",
      request: (adapter: AxiosAdapter) =>
        bookingInstance<string>({ url: "/test", method: "GET", adapter }),
    },
    {
      name: "search",
      baseURL: "/api/search",
      request: (adapter: AxiosAdapter) =>
        searchInstance<string>({ url: "/test", method: "GET", adapter }),
    },
    {
      name: "venue",
      baseURL: "/venues",
      request: (adapter: AxiosAdapter) =>
        venueInstance<string>({
          url: "/venues/venue-1/map",
          method: "GET",
          adapter,
        }),
    },
    {
      name: "payment",
      baseURL: "/payment",
      request: (adapter: AxiosAdapter) =>
        paymentInstance<string>({ url: "/test", method: "GET", adapter }),
    },
  ])(
    "applies global resiliency defaults to $name endpoints",
    async ({ baseURL, request }) => {
      const config = await captureRequestConfig(request);

      expect(config.baseURL).toBe(baseURL);
      expect(config.timeout).toBe(1_000);
      expect(config.raxConfig).toMatchObject({
        retry: 3,
        backoffType: "exponential",
      });
    },
  );

  it("preserves Orval's venue path while applying the Venue base URL", async () => {
    const config = await captureRequestConfig((adapter) =>
      getVenueMapRequest("venue-1", undefined, { adapter }),
    );

    expect(config.baseURL).toBe("/venues");
    expect(config.url).toBe("/venues/venue-1/map");
    expect(axios.getUri(config)).toBe("/venues/venues/venue-1/map");
  });

  it("retries a failing endpoint at most three times", async () => {
    let attempts = 0;
    const adapter: AxiosAdapter = (config) => {
      attempts += 1;
      if (attempts <= 3) {
        return Promise.reject(
          new AxiosError("Server error", undefined, config, undefined, {
            data: "error",
            status: 500,
            statusText: "Server Error",
            headers: {},
            config,
          }),
        );
      }

      return Promise.resolve({
        data: "ok",
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      });
    };

    await expect(
      bookingInstance<string>({
        url: "/test",
        method: "GET",
        adapter,
      }),
    ).resolves.toBe("ok");
    expect(attempts).toBe(4);
  });
});

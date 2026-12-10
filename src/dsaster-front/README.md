# DSaster-Front

## Project setup

```bash
pnpm install
```

Create `.env.local` in this application directory and override the default service URLs if needed:

```dotenv
SEARCH_API_URL=http://localhost:5201
BOOKING_API_URL=http://localhost:5283
VENUE_API_URL=http://localhost:5284
PAYMENT_API_URL=http://localhost:3100
```

If `SEARCH_API_URL` or `BOOKING_API_URL` is not set, the app falls back to the
local development endpoints above. `PAYMENT_API_URL` has no default: Payment
listens on port 3000 by default, the same port as `next dev`, so run it on
another port and set the variable.
They stay on the server; do not prefix them with `NEXT_PUBLIC_`.

Generated browser clients use `/booking` for Booking, `/api/search` for Search,
`/venues` for Venue and `/payment` for Payment (card authorization). Next.js
rewrites forward those requests to the corresponding service, removing the
proxy prefix. Booking's purchase cookie is scoped to `/booking`, so its proxy
must keep that prefix for the cookie to be sent. Only configured services get a
proxy rewrite. Configure the variables for available services in the deployment
build environment and rebuild when service URLs change.
After changing API schemas or mutator configuration, regenerate clients with
`pnpm api`. Do not edit files under `api/` manually. API functions return response
payloads directly rather than Axios response objects.

## Run the project

```bash
pnpm dev
```

## Run with Docker

Install Docker and start its daemon. Run the following commands from
`src/dsaster-front/`, where the `Dockerfile` is located.

Build the production image, replacing the example URLs with service addresses
reachable from the container. Any of the build arguments may be omitted:

```bash
docker build \
  --build-arg BOOKING_API_URL=https://your-booking-host \
  --build-arg SEARCH_API_URL=https://your-search-host \
  --build-arg VENUE_API_URL=https://your-venue-host \
  --build-arg PAYMENT_API_URL=https://your-payment-host \
  -t dsaster-front .
```

Docker excludes `.env*` files from the build context. The API proxy URLs are
fixed at build time; rebuild the image when they change. Passing different URLs
to `docker run` does not update the proxies. Inside the container, `localhost`
and `127.0.0.1` refer to the container itself.

```bash
docker run --detach --rm --name dsaster-front -p 5200:5200 dsaster-front
```

Open [http://localhost:5200](http://localhost:5200).

To stop and remove the container, run:

```bash
docker stop dsaster-front
```

## Run before commit

```bash
pnpm build
pnpm lint
pnpm format
pnpm format:check
pnpm test
```

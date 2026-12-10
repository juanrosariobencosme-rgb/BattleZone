# Web Strike Rivals

## Deploy the frontend to Netlify

The repository includes `netlify.toml`; Netlify uses `npm run build`, publishes
`dist`, and serves the React app with SPA routing.

1. Import this repository into Netlify.
2. Deploy with the build settings from `netlify.toml`.
3. In **Site configuration → Environment variables**, set `VITE_WS_URL` to the
   public HTTPS/WSS origin of the game server, for example
   `wss://your-game-server.example.com`. The app adds `/ws` automatically; a
   value that already ends in `/ws` is also accepted.
4. Trigger a new deploy so Vite includes the environment variable in the build.

### Multiplayer server

Netlify hosts the static frontend, but Netlify Functions do not support this
game's persistent WebSocket connection. Deploy `server.ts` separately to a
Node.js host that supports WebSockets and long-running processes. Configure its
start command as `npm run start` and set `NODE_ENV=production`; the server reads
the host-provided `PORT` and exposes `/api/health` for health checks. Use the
same public server origin in Netlify's `VITE_WS_URL` setting.

If the frontend and server are hosted together on the same origin, leave
`VITE_WS_URL` unset; the app uses the current host and `/ws`.

## Run locally

Install dependencies with Bun (`bun install`, using `bun.lock`) and start the
combined development server:

```sh
bun run dev
```

For a separate local frontend and WebSocket server, set `VITE_WS_URL` in the
frontend environment to the server origin.

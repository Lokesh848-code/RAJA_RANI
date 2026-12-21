# Putting Raja Rani online

The game is two programs, and they need different homes:

| Part | Folder | Host |
| --- | --- | --- |
| Website | `apps/web` | **Vercel** |
| Game server (accounts, rooms, live play, database) | `apps/server` | An always-on host with a disk, such as **Render** |

The game server cannot run on Vercel. Live matches stay in one program's memory for as long as they
last, and accounts are saved in a SQLite file. Vercel's functions start and stop on demand and keep no files.

```
 Browser ── pages and /api ──> Vercel ── /api ──> Game server ── SQLite file on its disk
    └────────── live play (WebSocket) ──────────────────┘
```

Start with the game server, because Vercel needs its address.

## 1. Game server on Render

1. Push this repository to GitHub.
2. In Render choose **New → Blueprint** and pick the repository. It reads `render.yaml`.
3. Fill in the values it asks for:
   - `CLIENT_URL`: your Vercel address, such as `https://raja-rani.vercel.app`. If you do not have it yet,
     enter your best guess and correct it after step 2. Separate several addresses with commas and put the
     main one first, because reset emails link to it.
   - `RESEND_API_KEY` and `MAIL_FROM`: for password reset emails, from https://resend.com. Without them the
     game works, but players cannot reset a forgotten password.
4. When it is live, open `https://YOUR-SERVER.onrender.com/api/health`. It should say `"status":"healthy"`.

The blueprint uses a paid plan, because the free plan has no disk and would lose every account whenever it
restarts. Check Render's current prices first. Railway, Fly.io or your own machine also work:

| | |
| --- | --- |
| Build | `npm ci --include=dev && npm run build:server` |
| Start | `npm run start:server` (also applies database migrations) |
| Must have | One instance only, a persistent disk, WebSocket support, Node 20 or newer |
| Variables | `NODE_ENV=production`, `DATABASE_URL=file:/path/on/the/disk/raja-rani.db`, `CLIENT_URL`, `TRUST_PROXY` |

## 2. Website on Vercel

1. In Vercel choose **Add New → Project** and import the repository.
2. Set **Root Directory** to `apps/web`. The build settings come from `apps/web/vercel.json`.
3. Add one environment variable, for Production and Preview: `API_ORIGIN` = the game server's address, such as
   `https://raja-rani-server.onrender.com`. The build stops with a clear message if it is missing.
4. Deploy. If the final address differs from the `CLIENT_URL` you gave Render, update it there.

## 3. Check it

- Create an account, refresh, and you are still signed in.
- Start a match with AI players. If the hall says "Connection lost", `CLIENT_URL` on the game server does not
  exactly match the website's address (`https://`, no slash at the end).

## Good to know

- **Never run `prisma/seed.ts` on the live database.** Its demo accounts have publicly known passwords.
- Deploying the game server ends any match in progress. Accounts and scores are safe.
- Preview deployments share the live game server. Live play works on them only if their address is in `CLIENT_URL`.
- Back up the database with `sqlite3 /var/data/raja-rani.db ".backup /var/data/backup.db"`, then copy it off the host.
- `TRUST_PROXY` is the number of proxies in front of the server (2 behind Vercel and Render), so sign-in limits
  count each player separately.
- After changing `prisma/schema.prisma`, create a migration with `npx prisma migrate dev`. The server applies it on start.
  An existing local database made with `db push` first needs `npx prisma migrate resolve --applied 0_init`.
- Game timings and other optional settings are listed in `.env.example`.

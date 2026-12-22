# Putting Raja Rani online for free

The game has three parts, and each has a free home:

| Part | Folder | Host |
| --- | --- | --- |
| Database (accounts, scores, match history) | `prisma` | **Neon** (PostgreSQL) |
| Game server (sign-in, rooms, live play) | `apps/server` | **Render** |
| Website | `apps/web` | **Vercel** |

The game server cannot run on Vercel: live matches stay in one program's memory for as long as they last,
and Vercel's functions start and stop on demand.

```
 Browser ── pages and /api ──> Vercel ── /api ──> Game server (Render) ──> Database (Neon)
    └────────── live play (WebSocket) ─────────────────┘
```

Set them up in this order, because each needs the address of the one before.

## 1. Database on Neon

1. Sign up at https://neon.com and create a project. Choose the region **AWS Singapore**, the one nearest to India
   and the same area as the game server.
2. Press **Connect** and copy the connection string. It starts with `postgresql://` and contains the password,
   so keep it private and never put it in the repository.

The game server creates the tables by itself. Both the "pooled" and the direct string work.

## 2. Game server on Render

1. Push this repository to GitHub.
2. In Render choose **New → Blueprint** and pick the repository. It reads `render.yaml`.
3. Fill in the values it asks for:
   - `DATABASE_URL`: the connection string from Neon.
   - `CLIENT_URL`: your Vercel address, such as `https://raja-rani.vercel.app`. If you do not have it yet,
     enter your best guess and correct it after step 3. Separate several addresses with commas and put the
     main one first, because reset emails link to it.
   - `RESEND_API_KEY` and `MAIL_FROM`: for password reset emails, from https://resend.com. Without them the
     game works, but players cannot reset a forgotten password.
4. When it is live, open `https://YOUR-SERVER.onrender.com/api/health`. It should say `"status":"healthy"`.

Any other host that runs Node 20.9 or newer and supports WebSockets also works. Run one instance only.

| | |
| --- | --- |
| Build | `npm ci --include=dev && npm run build:server` |
| Start | `npm run start:server` (also applies database migrations) |
| Variables | `NODE_ENV=production`, `DATABASE_URL`, `CLIENT_URL`, `TRUST_PROXY` |

## 3. Website on Vercel

1. In Vercel choose **Add New → Project** and import the repository.
2. Set **Root Directory** to `apps/web`. The build settings come from `apps/web/vercel.json`.
3. Add one environment variable, for Production and Preview: `API_ORIGIN` = the game server's address, such as
   `https://raja-rani-server.onrender.com`. The build stops with a clear message if it is missing.
4. Deploy. If the final address differs from the `CLIENT_URL` you gave Render, update it there.

## 4. Check it

- Create an account, refresh, and you are still signed in.
- Start a match with AI players. If the hall says "Connection lost", `CLIENT_URL` on the game server does not
  exactly match the website's address (`https://`, no slash at the end).

## What free hosting means

- **The game server sleeps** after 15 minutes without visitors. The next visitor sees "The court is waking up"
  for about a minute. Players in a match keep it awake.
- **Render may restart a free server at any time.** That ends the matches in progress. Accounts and scores are safe.
- **There are monthly limits**, such as Render's server hours and Neon's 1 GB of storage and compute hours. They are
  plenty for playing with friends; see each host's pricing page.
- To keep the server always on, change `plan: free` to `plan: starter` in `render.yaml` (paid). Accounts stay where they are.

## Good to know

- Deploying the game server ends any match in progress.
- Preview deployments share the live game server. Live play works on them only if their address is in `CLIENT_URL`.
- Back up the database with `pg_dump "YOUR-CONNECTION-STRING" > backup.sql`, using the direct string.
- `TRUST_PROXY` is the number of proxies in front of the server (2 behind Vercel and Render), so sign-in limits
  count each player separately.
- After changing `prisma/schema.prisma`, start the local database with `npm run db:start` and create a migration with
  `npx prisma migrate dev`. The server applies it on start.
- Game timings and other optional settings are listed in `.env.example`.

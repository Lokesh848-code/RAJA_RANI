# Setup & Local Development Guide — Raja Rani Online

## Prerequisites
- Node.js (v20.9 or higher, tested on v24)
- npm (v9+ or v10+)

The database is PostgreSQL. `npm install` brings the programs, and the project runs its own small copy in
`.postgres/`, open to this computer only. Nothing else needs installing.

## Quick Start (Local Setup)

1. **Clone & Install Dependencies**
```bash
npm install
```

2. **Initialize Environment Variables**
Copy the `.env.example` file to `.env`:
```bash
cp .env.example .env
```
It already points at the project's local database. To use another PostgreSQL, change `DATABASE_URL`.

3. **Build Shared Packages**
```bash
npm run build --workspace=@raja-rani/shared
```

4. **Prepare the Database**
```bash
npx prisma generate
npm run db:start
```
`npm run dev:server` also starts the database and updates its tables. `npm run db:stop` stops it.
To start over with an empty one, stop it and delete the `.postgres` folder.

5. **Run Development Servers**
In terminal 1 (Backend API & Socket.IO Gateway on port 4000):
```bash
npm run dev:server
```

In terminal 2 (Next.js Frontend on port 3000):
```bash
npm run dev:web
```

Visit [http://localhost:3000](http://localhost:3000) in your browser.

## Running Tests
Run all unit, integration, and multiplayer socket E2E tests. They use a temporary database that is removed afterwards:
```bash
npx vitest run
```
Or run individually:
- Game Engine Unit Tests: `npx vitest run apps/server/test/gameEngine.test.ts`
- REST API Integration Tests: `npx vitest run apps/server/test/api.test.ts`
- Multiplayer Socket.IO E2E Flow: `npx vitest run apps/server/test/socket_e2e.test.ts`

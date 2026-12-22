# Implementation Plan — Raja Rani Online

## 1. Overview & Monorepo Architecture
We will build a high-performance, robust, and royal-themed real-time multiplayer application based on the traditional South Indian Raja Rani paper chit game.
The project will be structured as an npm workspaces monorepo:
- `packages/shared`: Shared TypeScript types, Zod schemas, game constants, role definitions, and socket events.
- `apps/server`: Node.js + Express + TypeScript + Socket.IO + Prisma + PostgreSQL.
- `apps/web`: Next.js 14+ (App Router) + React + Tailwind CSS + Lucide icons + Socket.io-client.
- `prisma`: PostgreSQL schema and migrations.
- `docs`: Architecture, setup, deployment, rules documentation.

## 2. Core Game Rules & Mechanics (Authoritative Server Engine)
Traditional paper chit game adapted for 5, 6, and 7 players:
- **Chits and points**: Raja 1000, Rani 900, Prince 850, Mantri 800, Senapathi 700, Sipahi 500, Chor 0.
  - 5 players: Raja, Rani, Mantri, Sipahi, Chor. 6 adds the Senapathi. 7 adds the Prince.
- **Turn flow**:
  1. Kulukkal: the chits are shaken in the bowl, then dealt randomly and secretly on the server.
  2. The Raja reveals himself and must find the Rani.
  3. Right guess: the seeker's points are locked in, and the found player hunts the next rank down.
  4. Wrong guess: the two chits are swapped. The named player takes over the hunt for the same rank, and the old seeker goes back into hiding.
  5. When only one hidden chit is left, it is found at once.
  6. When the Chor is caught, every player scores the chit they hold.
  7. The match ends when a player reaches the target score (3,000 by default) or after the last round (5 by default).
- Absolute role secrecy: Only the authorized user socket receives their role chit. Public socket payloads only contain masked player statuses.

## 3. Technology & Database Design
- Prisma ORM with PostgreSQL.
- Entities:
  - `User`, `Session`, `PasswordResetToken`
  - `Team`, `TeamMembership`
  - `GameRoom`, `GamePlayer`, `GameAction`, `MatchResult`, `PlayerStat`
- Passwords hashed with `bcryptjs`.
- HTTP-only signed/secure cookies for session auth.
- Socket.IO connection authenticated via session token.

## 4. Execution Phases
- **Phase 1**: Workspace setup, root package.json, npm workspaces, TypeScript configs.
- **Phase 2**: `packages/shared` - Types, DTOs, Zod schemas, game state machines, and socket contracts.
- **Phase 3**: Prisma PostgreSQL schema and migrations.
- **Phase 4**: `apps/server` - Express app, authentication, teams, matchmaking, game engine, Socket.IO gateway, and automated tests (Vitest/Supertest).
- **Phase 5**: `apps/web` - Next.js frontend, royal aesthetic (rich golds, deep royals, royal cards/chits, animations), dashboard, lobby, game screen, leaderboards, profile, and teams.
- **Phase 6**: Verification, end-to-end multi-client game test, documentation, and operational guides.

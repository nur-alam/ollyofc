# Ollyo FC

Office football team management. Plan games, build teams, score matches, and track player stats.

React 19 + TypeScript + Vite 7, Tailwind CSS 4, shadcn/ui, Firebase (Auth, Firestore, Storage), Zustand, React Router 7. Package manager is pnpm. Node is 22. Production site is `https://ollyofc.vercel.app`. Firebase Hosting only redirects there.

## Commands

```bash
pnpm install
pnpm dev          # Vite. Uses the ollyofcdev Firestore database.
pnpm prod         # Vite in production mode. Uses the (default) Firestore database.
pnpm typecheck    # tsc --noEmit
pnpm test         # Vitest. Runs src/**/*.test.ts once, in Node. No Firestore.
pnpm build        # typecheck, then production build (default Firestore database)
pnpm preview
```

Copy `.env.example` to `.env` and fill in `VITE_FIREBASE_*`. Do not commit `.env`.

## Firebase

`src/lib/firebase/index.ts` picks the database from the Vite mode:

- `pnpm dev` uses the named database `ollyofcdev`. A blue banner says so. Day-to-day local work stays on that database.
- `pnpm prod` uses `(default)`, the production database. An amber banner says so. Push from this server is still skipped.
- `pnpm build` / the Vercel site uses `(default)` and shows no banner.

The same `firestore.rules` and `storage.rules` apply to both databases. After rule changes: `firebase deploy --only firestore:rules`.

Collections: `users/{uid}` (role, profile, `stats`, `statsByYear`), `users/{uid}/fcmTokens`, `games/{id}`, `games/{id}/participants`, `yearlyAwards/{year}`, `visitorSessions`, `visitorDays`.

Roles on `users/{uid}.role`: `admin`, `moderator`, `user`. Staff means `admin` or `moderator` (`STAFF_ROLES` in `src/types/user.ts`). A new Google sign-in creates `role: "user"`. Promote someone by editing that field in Firestore.

## Layout

```
src/app/          router and providers
src/components/   shared layout and shadcn/ui primitives
src/features/     auth, games, players, awards, notifications, visitors
src/lib/          firebase, clock, timezone, utils
src/pages/        thin route pages
src/types/        shared types (game, player, user)
api/              Vercel functions: clock, image proxy, push, visitors, slack
api/slack/        one slash command per file
api/_lib/slack/   Slack helpers, not public routes
cloudflare/       kickoff reminder worker
docs/             numbered specs (01–06) and logic/ domain notes
```

Import with the `@/` alias (`@/features/...`). Feature modules follow `*.service.ts` (Firestore reads and writes), `*.hooks.ts` (subscriptions and derived state), `components/`, and `pages/`.

## Routes

Public: `/`, `/squad`, `/leaderboard`, `/awards`, `/player/:playerId`, `/games`, `/games/:gameId`.

Signed in: `/profile`. Staff: `/dashboard`. Admin only: `/notification`, `/visitors`.

Home (`UpcomingGamesList`) shows upcoming games, otherwise a live game, otherwise the last finished game.

## Domain

Game status is `draft | upcoming | active | completed | cancelled`. `completed` means staff finished the match. It is not a lock on every field. Scoring, toss, kick-off, join/leave, swaps, and rebuilds stop. Staff can still edit match details; admin can delete or reopen. See `docs/logic/completed-game-logic.md`.

Career stats are written only when a game is completed, then re-synced on reopen, add-player-to-finished-game, award edits, delete, and the dashboard rebuild. Live goals do not move career totals. Guests do not get career stats. Own goals never count as that player's goals. See `docs/logic/player-stats-docs.md`.

Points live on `users/{id}.stats.points`: `(goals × 3) + (assists × 1.7) + (award total × 2)`. A goal scored as a defender is 4 and an assist is 2, counted in `stats.defenderGoals` and `stats.defenderAssists`. A win with no goals, assists, or awards is worth 0.5, counted in `stats.winBonus`, and only on a game created with `scoringVersion` 3. A game created with `scoringVersion` 4 instead gives 0.5 participation when the player has no goals or assists, 1 more for a quiet win, 6 for a goalkeeper clean sheet, and 2 for a defender clean sheet. Compute in tenths so 1.7 stays exact: `(goals × 30 + assists × 17 + defenderGoals × 10 + defenderAssists × 3 + awardTotal × 20 + winBonus × 5 + participation × 5 + winnerBonus × 10 + goalkeeperCleanSheets × 60 + defenderCleanSheets × 20) / 10`. Format to one decimal only in the UI. `careerPoints` in `src/types/user.ts` is the source of that formula.

`users/{id}.stats` is the all-time total. `users/{id}.statsByYear` holds the same totals for one Bangladesh calendar year, keyed by the year of `games.date`. The leaderboard defaults to the current year. If that year has no finished game yet, it defaults to the latest earlier year that does. All-time is a separate view. Slack `/ollyofc-leaderboard` posts that same default board. After this field ships, an admin rebuild fills yearly totals for games that were already completed.

Defender scoring reads the position saved on the match (`participants/{uid}.position`), never the profile position. That position follows the profile until the game leaves `upcoming`, staff can pick one per match, and it locks at finish. Only games stamped `scoringVersion` 2 or higher use the rule. A game that leaves `upcoming` with no version is stamped `2`. A game created from now on is stamped `4`. Do not backfill it. Older games keep their points through reopen and rebuild.

Match awards are `result.awards`. MVP (`kind: "mvp"`) ranks by goals, then assists, until an admin locks it. A game created with `scoringVersion: 3` or higher ranks MVP by match points from goals and assists instead. A game with no version, and a game stamped `2`, keeps the old ranking, including after reopen. Extra awards are `kind: "custom"`. See `docs/notes/awards.md`.

Payment is manual. Staff can put bKash or bank instructions on a game and assign a payment verifier for that game only. A joined player submits a transaction ID, which stays pending until the admin or that game’s verifier marks it paid or cancelled. Those two can also mark a player paid when the player never tapped Pay. See `docs/payment.md`.

Times are Bangladesh local time (`src/lib/timezone.ts`). The match clock uses server time from `/api/time` (`src/lib/clock.ts`).

Push notifications go out from `api/notify-*.ts`. Creating a game must still succeed if push fails. The first Google sign-in notifies opted-in admins and moderators, and the new profile stays saved if that push fails. See `docs/notes/push-noti.md` and `docs/notes/pwa.md`.

`/ollyofc-leaderboard` in Slack posts to `POST /api/slack/leaderboard`. The route checks `SLACK_SIGNING_SECRET`, returns HTTP 200 immediately, then reads production `users.statsByYear` for the same default year as `/leaderboard` and posts that ranking back to Slack. `/ollyofc-games` posts to `POST /api/slack/games` and pages 10 at a time through `POST /api/slack/actions`. `/ollyofc-squad` posts to `POST /api/slack/squad` and uses that same actions route. `/ollyofc-me` posts to `POST /api/slack/me` and returns that Slack member's profile stats. A later command is another file under `api/slack/`.

## How to change the code

- Match the surrounding file. Keep changes limited to the task.
- Reuse `src/components/ui` and existing feature components before adding new ones.
- Put Firestore access in the feature `*.service.ts`, and UI state in hooks or the component.
- Toasts use `react-hot-toast`.
- After a TypeScript change, run `pnpm typecheck`.
- After a change to stats, points, or match-position logic, run `pnpm test`. Tests sit next to the code as `*.test.ts`. Keep them on pure functions. Do not import a `*.service.ts` file or `src/lib/firebase` from a test.
- After a UI change, run `pnpm dev` and check the affected page in the browser, including empty and signed-out states when those paths exist.
- Do not commit, push, or open a pull request unless asked. When asked, follow `.claude/skills/git-commits-prs/SKILL.md` (same skill under `.cursor/skills/`). Commits are authored as nur-alam without changing git config.

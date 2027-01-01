# Ollyo FC — Technical requirements

Locked to the versions installed in `pnpm-lock.yaml` on this repo. Ranges in `package.json` are not a license to jump a major version. Node is 22 (`engines.node`: `22.x`). The package manager is pnpm `10.33.2`.

## Stack

| Piece | Version | Role |
| --- | --- | --- |
| React | 19.2.8 | UI |
| React DOM | 19.2.8 | UI |
| TypeScript | 7.0.2 | `pnpm typecheck` is `tsc --noEmit` |
| Vite | 7.3.6 | Dev server and production build |
| `@vitejs/plugin-react` | 5.0.0 | React plugin |
| React Router DOM | 7.18.2 | Routes |
| Tailwind CSS | 4.3.3 | Utility CSS, via `@tailwindcss/vite` 4.3.3 |
| shadcn | 4.17.0 | UI kit. Primitives live in `src/components/ui` |
| `@base-ui/react` | 1.7.0 | Underlying headless controls |
| `@radix-ui/react-avatar` | 1.2.6 | Avatar |
| `class-variance-authority` | 0.7.1 | Variants |
| `clsx` | 2.1.1 | Class names |
| `tailwind-merge` | 3.6.0 | Class names |
| `tw-animate-css` | 1.4.0 | Animation utilities |
| Zustand | 5.0.15 | Auth session store |
| Firebase JS | 12.17.1 | Auth, Firestore, Storage, Messaging |
| `firebase-admin` | 14.3.0 | Declared for tooling. Edge routes do not import it. They call Google HTTP APIs. |
| `date-fns` | 4.4.0 | Dates |
| `react-day-picker` | 10.0.1 | Date field |
| `lucide-react` | 1.31.0 | Icons |
| `react-hot-toast` | 2.6.0 | Toasts |
| `@fontsource-variable/geist` | 5.3.0 | Font |
| `vite-plugin-pwa` | 1.3.0 | Service worker |
| `workbox-window` | 7.4.1 | PWA registration |
| Sass | 1.102.0 | Shell SCSS |
| Vitest | 5.1.2 | `pnpm test` is `vitest run`. Runs `src/**/*.test.ts` in Node from `vitest.config.ts`, without the app's Vite plugins. |

`jwks-rsa` is pinned so its `jose` dependency stays `5.10.0`.

## Runtime split

| Surface | Where it runs | Database |
| --- | --- | --- |
| `pnpm dev` | Vite | Named Firestore database `ollyofcdev`. A blue banner says so. |
| `pnpm prod` | Vite, mode `production` | Firestore `(default)`. An amber banner says so. Push stays skipped on the local server. |
| `pnpm build` / Vercel production | Static app + `api/*.ts` edge routes | Firestore `(default)`. No banner. |
| Kickoff cron | Cloudflare Worker in `cloudflare/kickoff-reminder` | None. It POSTs to the Vercel reminder route. |

`src/lib/firebase/index.ts` chooses the database from the Vite mode. Mode `production` (`pnpm prod`, `pnpm build`) uses `(default)`. Any other mode uses `ollyofcdev`. The same `firestore.rules` and `storage.rules` apply to both databases. Rule changes ship with `firebase deploy --only firestore:rules`.

Firebase Hosting does not serve the app. Vercel rewrites non-API paths to `index.html`, and proxies `/__/auth/*` to `ollyofc-f97a1.firebaseapp.com` so installed PWAs can complete Google sign-in.

## Folder structure

```
src/app/            router and providers
src/components/     layout and shadcn/ui primitives
src/features/       auth, games, players, awards, notifications, visitors
src/lib/            firebase, clock, timezone, utils
src/pages/          thin route pages
src/types/          game, player, user
src/scss/           shell tokens and layout
api/                Vercel edge routes
api/slack/          one slash command per file (`leaderboard.ts`, `games.ts`, `squad.ts`, `me.ts`). `actions.ts` receives button clicks.
api/_lib/           shared server code, not a public route
api/_lib/slack/     Slack signature and command helpers, not a public route
cloudflare/         kickoff reminder worker
docs/               numbered specs (01–06)
docs/logic/         domain notes these specs summarize
```

Feature code is `*.service.ts` for Firestore, `*.hooks.ts` for subscriptions, then `components/` and `pages/`. Import features with `@/`.

## Environment

Browser variables are typed on `ImportMetaEnv` in `src/vite-env.d.ts`:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_VAPID_KEY` (optional)

Server variables are typed on `ServerEnv` in `api/_lib/env.ts` and read as `env.CRON_SECRET`, `env.SLACK_SIGNING_SECRET`, `env.SLACK_BOT_TOKEN`, and the `env.FIREBASE_*` fields. A blank value is `undefined`.

- `CRON_SECRET`
- `SLACK_SIGNING_SECRET`
- `SLACK_BOT_TOKEN`
- `FIREBASE_SERVICE_ACCOUNT` or the trio `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`

Never prefix a secret with `VITE_`. Never commit `.env`.

## HTTP surface

| Route | Caller | Auth |
| --- | --- | --- |
| `GET /api/time` | Match clock | Public. `Cache-Control: no-store`. The service worker must not cache it. |
| `GET /api/image` | Winning-team poster | Public proxy for an allowed photo URL, up to 3 MB. |
| `GET /api/track-visitor` | Visitor geo from Vercel IP headers | No user secret. The handler reads `x-forwarded-for` and `x-vercel-ip-*`. It does not call a separate geo vendor. |
| `POST /api/notify-game-created` | After a game document is created | Firebase ID token of a staff user. |
| `POST /api/notify-game-joined` | After a player joins | Firebase ID token. |
| `POST /api/notify-user-registered` | After the first Google sign-in creates `users/{uid}` | Firebase ID token of that new user. The server re-reads the user document and only sends when Firestore `createTime` is within 5 minutes. Recipients are opted-in admins and moderators. |
| `POST /api/notify-broadcast` | Admin notification page | Firebase ID token of an admin. |
| `GET` or `POST /api/notify-kickoff-reminder` | Cloudflare cron | `Authorization: Bearer <CRON_SECRET>`. Missing secret is 500. Wrong secret is 401. |
| `POST /api/slack/leaderboard` | Slack slash command `/ollyofc-leaderboard` | Slack signing secret (`X-Slack-Signature` over the raw body). The reply is always HTTP 200 so Slack can show it. A bad secret or signature is an ephemeral explanation and does not use `response_url`. A valid command returns 200 immediately, then the same default board as `/leaderboard` is posted to Slack's `response_url`. |
| `POST /api/slack/games` | Slack slash command `/ollyofc-games` | Same signing secret. First page is 10 games, upcoming first. Optional command text is a page number. |
| `POST /api/slack/squad` | Slack slash command `/ollyofc-squad` | Same signing secret. Active players, sorted by name, 10 per page. Optional command text is a page number. |
| `POST /api/slack/me` | Slack slash command `/ollyofc-me` | Same signing secret, plus `SLACK_BOT_TOKEN` with `users:read` and `users:read.email`. Looks up the Slack member's email and returns that player's profile stats. The reply stays ephemeral. |
| `POST /api/slack/actions` | Slack button clicks | Same signing secret. `games-previous` and `games-next` replace the games message. `squad-previous` and `squad-next` replace the squad message. |

Push failures are logged and toasted. They must not roll back the Firestore write that triggered them.

## Third-party APIs

| API | Use |
| --- | --- |
| Google Identity / Firebase Auth | Google sign-in only |
| Cloud Firestore | All app data. Two databases, one ruleset. |
| Cloud Storage | `profile-photos/{userId}/{fileName}` |
| FCM HTTP v1 | Push from the edge route, with a Google OAuth token minted from the service account |
| Google Maps | Embed and share links for the four grounds. No Maps API key in the client. |
| Vercel request headers on `/api/track-visitor` | IP, city, region, and country for the visitor page. A failed or empty response stores empty geo. |
| Slack slash commands | `/ollyofc-leaderboard` posts the production leaderboard into the channel. `/ollyofc-games` posts 10 games per page, upcoming first. `/ollyofc-squad` posts the active squad, 10 players per page. `/ollyofc-me` posts that member's profile stats only to them. Previous and Next replace a list message. The signing secret and bot token stay on the server. |

## Security constraints

- Authorization is the Firebase ID token plus `users/{uid}.role`. The client store is only a hint. `firestore.rules` is the enforcement.
- Roles are `admin`, `moderator`, and `user`. Staff means admin or moderator. A user cannot change their own role. An admin cannot change their own role in the same write that updates other fields of their document.
- `users` and `games` (including participants) are world-readable. Do not put secrets, tokens, or raw payment credentials on those documents. A transaction id is the only payment secret, and it is still readable because the participant document is public. Treat that as known.
- Participant payment writes are split. The player may set only their own row to `pending` with a transaction id of 5–120 characters, and only from unpaid or cancelled. Admin or that game’s `paymentVerifierId` may set `paid` or `cancelled`, and must stamp `paidBy` with their uid. Staff cannot touch payment fields through the general update.
- Guests use ids prefixed `guest_`. They cannot be given a payment submit, and they are excluded from career stats.
- FCM tokens live at `users/{uid}/fcmTokens/{sha256}`. The owner writes them. The owner or an admin reads them. The token document stores the raw token. Do not log it.
- Profile photos are public read, owner or staff write, under 3 MB, content type jpeg, png, or webp.
- Visitor session writes are unauthenticated and limited to a UUID id. Visitor reads and deletes are admin only. Do not widen visitor reads.
- `CRON_SECRET` is compared as the full `Bearer` value. Do not accept it in a query string.
- `SLACK_SIGNING_SECRET` verifies `v0:{timestamp}:{raw body}` with HMAC SHA-256. Reject timestamps more than five minutes off. A failed check is HTTP 200 with an ephemeral Slack message, and that request must not be posted to `response_url`. Do not log the secret, the bot token, or the signature.
- Service-account JSON and the private key exist only in server env. The edge route exchanges them for a short-lived Google access token.
- Own goals must not increment the conceding player's `stats.goals`. Career totals change only on finish, reopen, add-player-to-finished-game, award edits, delete, and the dashboard rebuild.
- `pnpm dev` must stay on `ollyofcdev`. `pnpm prod` is the local server for the production database. Writes there change real games and career stats.

## Commands

```bash
pnpm install
pnpm dev
pnpm prod
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

`pnpm typecheck` also checks the test files, because they live under `src`. `pnpm build` does not run the tests. A test must not import a `*.service.ts` file or `src/lib/firebase`, so a test run never opens a Firestore database.

After a rules change: `firebase deploy --only firestore:rules`.

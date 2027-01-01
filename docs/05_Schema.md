# Ollyo FC — Data schema

The database is Cloud Firestore, not a SQL engine. The tables below are the logical model: the document path is the primary key, a field that stores another document id is the foreign key, and `firestore.rules` is the row-level security policy. There is no `firestore.indexes.json`. Every query in the app is a single-field filter or a full collection listener, which Firestore indexes automatically.

Two databases share this shape and these rules: `ollyofcdev` for `pnpm dev`, and `(default)` for `pnpm prod` and production.

Timestamps are Firestore `Timestamp` unless the name ends in `Ms`, which is a number of milliseconds. Career points are a number computed in tenths.

## Auth flow

1. The client signs in with Google through Firebase Auth.
2. On the production host `ollyofc.vercel.app`, `authDomain` is the site host. Vercel proxies `/__/auth/*` to Firebase Hosting so the installed PWA can complete the redirect.
3. `ensureUserProfile` writes `users/{auth.uid}` if it is missing: `role: "user"`, `isActive: true`, empty `position`. That first write calls `POST /api/notify-user-registered`. Later sign-ins do not. A failed push leaves the profile in place.
4. The client listens to that document. `role` decides staff and admin UI.
5. Rules read the same document on every privileged write. A forged client role does nothing.
6. Sign-out clears the Zustand session. It does not delete the user document.
7. An admin changes `role` in Firestore (the squad role dialog writes that field). A user cannot change their own role. An admin cannot change their own role.

FCM tokens are a subcollection of the user, written only by that user after they opt in.

## users

Path: `users/{userId}`. Primary key `userId` is the Firebase Auth uid.

| Column | Type | Notes |
| --- | --- | --- |
| email | string | From Google. Required on create. |
| displayName | string | Required on create. |
| photoURL | string | Optional. Public Storage URL. |
| role | `admin` \| `moderator` \| `user` | Default `user`. |
| isActive | bool | Default true. |
| position | string | `goalkeeper`, `defender`, `midfielder`, `forward`, or empty. |
| isSeed | bool | Optional. Staff seed rows. |
| stats.games | number | Finished matches only. |
| stats.goals | number | Player goals. Own goals excluded. |
| stats.assists | number | |
| stats.defenderGoals | number | Part of `stats.goals` scored as a defender. Missing on older docs and read as 0. |
| stats.defenderAssists | number | Part of `stats.assists` made as a defender. Missing on older docs and read as 0. |
| stats.wins | number | |
| stats.losses | number | |
| stats.draws | number | |
| stats.awards | map of string to number | Keys such as `mvp`, `mostSaves`, `bestDefender`, or a camelCase custom title. |
| stats.winBonus | number | Wins where the player had no goals, assists, or awards. Worth 0.5 each. Missing on older docs and read as 0. Only a game created with `scoringVersion` 3 adds one. |
| stats.participation | number | Finished matches with no goals or assists. Worth 0.5 each. Missing on older docs and read as 0. Only a game created with `scoringVersion` 4 adds one. |
| stats.winnerBonus | number | Wins with no goals or assists. Worth 1 each. Missing on older docs and read as 0. Only a game created with `scoringVersion` 4 adds one. |
| stats.goalkeeperCleanSheets | number | Clean sheets played as a goalkeeper. Worth 6 each. Missing on older docs and read as 0. Only a game created with `scoringVersion` 4 adds one. |
| stats.defenderCleanSheets | number | Clean sheets played as a defender. Worth 2 each. Missing on older docs and read as 0. Only a game created with `scoringVersion` 4 adds one. |
| stats.points | number | `(goals × 30 + assists × 17 + defenderGoals × 10 + defenderAssists × 3 + awardTotal × 20 + winBonus × 5 + participation × 5 + winnerBonus × 10 + goalkeeperCleanSheets × 60 + defenderCleanSheets × 20) / 10`. A defender goal is 4, a defender assist is 2, an old quiet win is 0.5, participation is 0.5, a quiet win on a new match is 1, a goalkeeper clean sheet is 6, and a defender clean sheet is 2. All-time totals. |
| statsByYear | map of year string to the same fields as `stats` | One Bangladesh calendar year of finished games. A year with no games is omitted. Missing on older docs and read as no yearly games. |
| statGames | map of gameId to contribution | Legacy. Older docs may still have it. A stats write may delete it. |
| createdAt | timestamp | |
| updatedAt | timestamp | |

RLS:

- Get and list: public.
- Create: the signed-in user may create only their own id with `role: "user"`. Staff may create another user with `role: "user"`. Admin may create.
- Update: admin may update anyone except their own role. Staff may update `displayName`, `email`, `position`, `isActive`, `photoURL`, `updatedAt`. Staff may update `stats`, `statsByYear`, `statGames`, and `updatedAt` when a game is finished or rebuilt. The owner may update their profile fields and cannot change `role`.
- Delete: admin only.

### users/{userId}/fcmTokens/{tokenId}

Primary key `tokenId` is the SHA-256 hex of the FCM token.

| Column | Type | Notes |
| --- | --- | --- |
| token | string | Raw FCM token. Do not log it. |
| userAgent | string | |
| updatedAt | timestamp | |

Foreign key: parent `userId`.

RLS: the owner may write. The owner or an admin may read. A collection-group rule lets an admin read every `fcmTokens` doc. Deployed push uses the service account, which bypasses these rules.

## games

Path: `games/{gameId}`. Primary key is the Firestore auto id.

| Column | Type | Notes |
| --- | --- | --- |
| title | string | Optional. |
| date | timestamp | Kickoff calendar day. Interpreted in Asia/Dhaka. |
| startTime | string | `HH:mm` Bangladesh local. |
| location | string | One of the four grounds. |
| mapUrl | string | Optional https Google Maps URL. |
| status | `draft` \| `upcoming` \| `active` \| `completed` \| `cancelled` | |
| maxPlayers | number | Optional cap. |
| matchDurationMinutes | number | |
| notes | string | Optional. |
| paymentInfo | string | Optional. Blank hides payment UI. |
| paymentVerifierId | string | Optional. Foreign key to `users.userId`. One verifier per game. |
| teamCount | number | Always `2`. |
| teams.a.name | string | |
| teams.b.name | string | |
| teams.generatedAt | timestamp | Optional. |
| teams.generatedBy | string | Foreign key to `users`. |
| teamBuild.startedAt | timestamp | Optional. |
| teamBuild.startedAtMs | number | |
| teamBuild.startedBy | string | Foreign key to `users`. |
| teamBuild.dealOrder | array of `{ userId, teamId }` | `teamId` is `a` or `b`. |
| toss.winner | `a` \| `b` | |
| toss.spins | number | |
| toss.startedAtMs | number | |
| toss.startedBy | string | Foreign key to `users`. |
| result.a | number | Goals for team A. |
| result.b | number | Goals for team B. |
| result.winner | `a` \| `b` \| `draw` | |
| result.goals | array of goal | See goal row below. |
| result.awards | array of award | See award row below. |
| result.updatedAt | timestamp | Optional. |
| result.updatedAtMs | number | |
| result.updatedBy | string | Foreign key to `users`. |
| startedAt | timestamp | Optional. Set at kickoff. |
| startedAtMs | number | Optional. Clock start. |
| scoringVersion | number | Optional. `2` is written when a game that has no version leaves `upcoming`, and means defender scoring with MVP still ranked by goals, then assists. `3` is written when a game is created before the new extras, and means defender scoring, MVP ranked by match points, and the 0.5 win bonus. `4` is written when a game is created from now on, and adds participation, the 1-point winner bonus, and clean sheets. Leaving `upcoming` never raises `2` to `3` or `3` to `4`. Reopen and rebuild never add it. |
| statsApplied.players | map of userId to contribution | What this game last added to each player's `stats`: `teamId`, `result`, `goals`, `assists`, `awards`, `defenderGoals` and `defenderAssists` when above 0, `winBonus` when it is 1, and on a version 4 game `participation`, `winnerBonus`, `goalkeeperCleanSheets`, and `defenderCleanSheets` when they are 1. |
| statsApplied.year | number | Bangladesh calendar year this game last credited in `statsByYear`. Missing on a completed game until the dashboard rebuild or the next stats sync that can write the year. |
| statsApplied.at | timestamp | |
| kickoffReminderSentForMs | number | Optional. Dedupes the one-hour reminder. |
| createdBy | string | Foreign key to `users`. |
| createdAt | timestamp | |
| updatedAt | timestamp | |

Goal element (embedded, not its own collection):

| Column | Type | Notes |
| --- | --- | --- |
| id | string | Unique inside the game. |
| teamId | `a` \| `b` | Team the goal counts for. |
| kind | `player` \| `team` \| `own` | Missing on old rows. Infer `player` when `scorerId` is set, otherwise `team`. |
| scorerId | string | Optional. Foreign key to `users` or a guest id. |
| scorerName | string | Optional. |
| assistId | string | Optional. |
| assistName | string | Optional. |
| ownGoalById | string | Optional. Never a career goal. |
| ownGoalByName | string | Optional. |
| createdBy | string | Foreign key to `users`. |
| createdAtMs | number | |

Award element:

| Column | Type | Notes |
| --- | --- | --- |
| id | string | MVP uses a stable id. |
| kind | `mvp` \| `custom` | |
| title | string | `MVP`, `Most saves`, `Best defender`, or free text. |
| players | array of `{ playerId, playerName }` | |
| source | `auto` \| `manual` | Manual MVP is locked. Auto MVP ranks by goals, then assists unless the game was created with `scoringVersion` 3 or higher, which ranks by match points from goals and assists. Award points are not part of that ranking. |
| createdBy | string | |
| createdAtMs | number | |

RLS:

- Read: public.
- Create: staff.
- Update: any signed-in user, except `paymentVerifierId` may be set only by staff and only to an existing user id.
- Delete: admin. The client strips career stats before the delete.

### games/{gameId}/participants/{participantId}

Primary key `participantId` is the user uid, or `guest_` plus a generated id.

| Column | Type | Notes |
| --- | --- | --- |
| userId | string | Same as the document id. |
| kind | `user` \| `guest` | |
| displayName | string | |
| photoURL | string | Optional. |
| position | string | Position in this match. Copied from the profile at join, copied again when the game leaves `upcoming`, and not synced after that. Defender scoring reads this field, not `users.position`. |
| positionManual | bool | Optional. Staff picked `position` for this match. It no longer follows the profile. |
| teamId | `a` \| `b` | Optional until teams are dealt. |
| playedBoth | bool | Optional. Missing means one team. `teamId` stays their original side, and they are also listed on the other team. |
| joinedBy | string | Foreign key to `users`. |
| joinedAt | timestamp | |
| transactionId | string | Optional. Length 5–120 when set by the player. |
| paymentStatus | `pending` \| `paid` \| `cancelled` | Optional. |
| paymentSubmittedAt | timestamp | Optional. |
| paid | bool | Legacy. `true` with no status still means paid. |
| paidAt | timestamp | Optional. |
| paidBy | string | Optional. Foreign key to the admin or verifier. |

Foreign keys: parent `gameId`, and `userId` when `kind` is `user`.

RLS:

- Read: public.
- Create: staff, or the signed-in user creating their own non-guest row.
- Update: the player may submit their own pending transaction id from unpaid or cancelled. Admin or `games.paymentVerifierId` may set `paid` or `cancelled` and must set `paidBy` to themselves and `paidAt`. Staff may update every other field, and cannot touch payment fields on that path.
- Delete: staff, or the participant themselves.

## yearlyAwards

Path: `yearlyAwards/{year}`. Primary key `year` is the Bangladesh calendar year as a string, such as `2026`.

| Column | Type | Notes |
| --- | --- | --- |
| year | number | Same year as the document id. |
| status | `draft` \| `published` | Public reads only `published`. Save draft writes `draft`, including after a publish. |
| categories | array of category | Each podium category stores up to three places: `playerId`, `playerName`, optional `photoURL`. An empty place is `null`, so a named 3rd stays in the third slot. `bestVii` stores up to seven. |
| publishedAt | timestamp | Set when an admin publishes. Home opens the awards modal for ten Bangladesh calendar days from this time. |
| publishedBy | string | Foreign key to `users`. |
| updatedAt | timestamp | |
| updatedBy | string | Foreign key to `users`. |

This collection does not write `users.stats` or `users.statsByYear`.

RLS:

- Get: admin, a missing document, or `status == published`.
- List: admin, or `status == published`. The public query is `where("status", "==", "published")`.
- Create and update: admin, and the document must keep `year`, `status`, `categories`, `updatedBy`, and `updatedAt`.
- Delete: admin.

## visitorSessions

Path: `visitorSessions/{visitorId}`. Primary key is a UUID stored in the browser.

| Column | Type |
| --- | --- |
| visitorId | string |
| userId | string |
| displayName | string |
| photoURL | string |
| userAgent | string |
| device | string |
| isMobile | bool |
| isPwa | bool |
| ip | string |
| city | string |
| region | string |
| country | string |
| path | string |
| pageLabel | string |
| lastSeenDate | string `YYYY-MM-DD` |
| pageViews | number |
| online | bool |
| firstSeenAt | timestamp |
| lastSeenAt | timestamp |

RLS: anyone may create or update a doc whose id is a UUID and whose `visitorId` matches that id. Read and delete are admin only.

The live query is `where("online", "==", true)`. The all-time visitor count is the number of documents in this collection. One browser is one document, so the count does not depend on `visitorDays` and does not fall when old days are deleted.

## visitorDays

Path: `visitorDays/{day}`. Primary key `day` is `YYYY-MM-DD` in Bangladesh.

| Column | Type |
| --- | --- |
| date | string |
| uniqueVisitors | number |
| pageViews | number |
| signedIn | number |
| guests | number |
| updatedAt | timestamp |

RLS: anyone may create or update a day key of that shape. Read and delete are admin only. An admin delete of a day removes that document and every doc in `visitors`. Delete history removes days whose id is before the Bangladesh date 7 days ago, and leaves that day and every later day. It does not delete `visitorSessions`, so people still on the site stay in the live list.

### visitorDays/{day}/visitors/{visitorId}

Same columns as `visitorSessions`, plus `paths` (array of strings). Primary key is the same UUID. RLS matches the session: public create and update when the id is a UUID, admin read and delete.

## storage.objects (profile photos)

Path: `profile-photos/{userId}/{fileName}`.

| Constraint | Value |
| --- | --- |
| Read | Public |
| Write | Signed-in owner or staff |
| Size | Under 3 MB |
| Content type | `image/jpeg`, `image/png`, or `image/webp` |

This rule reads the user role from the `(default)` Firestore database.

## Indexes

No composite index is declared. Do not add a query that needs one unless `firestore.indexes.json` is committed in the same change.

## Invariants the schema must keep

- Guests have no `users` row and no `stats`.
- `stats` and `statsByYear` change only when a game is completed, reopened, repaired by adding a player to a finished game, when awards change, when a completed game's date moves to another year, when a game is deleted, or when an admin rebuilds.
- `stats.points` is recomputed from the new totals in the same write. Each `statsByYear` entry recomputes points from that year's counts.
- After a rebuild, all-time `stats` equals the sum of every `statsByYear` entry.
- An own goal never increments `stats.goals` for `ownGoalById`.
- `stats.defenderGoals` and `stats.defenderAssists` grow only from a game with `scoringVersion` 2 or higher, and only for a participant whose `position` on that game is `defender`. A game without `scoringVersion` adds 0 to both, on every sync and rebuild.
- `scoringVersion` `2` is written when a game with no version leaves `upcoming`. `3` was written when a game was created before the new extras. `4` is written when a game is created from now on. Do not backfill any of them onto older games, and do not raise `2` to `3` or `3` to `4`.
- `stats.winBonus` grows only from a game created with `scoringVersion` 3, and only for a player whose result is a win and whose goals, assists, and awards for that game are all 0. A later goal, assist, award, or result change removes it on the next sync. A game without that stamp adds 0.
- `stats.participation` and `stats.winnerBonus` grow only from a game created with `scoringVersion` 4. Participation is 1 when that game's goals and assists are both 0. The winner bonus is 1 when that player also won. A later goal or assist removes them on the next sync. An award does not. A game without that stamp adds 0.
- `stats.goalkeeperCleanSheets` and `stats.defenderCleanSheets` grow only from a game created with `scoringVersion` 4, and only when that player's side conceded 0. The match position must be `goalkeeper` or `defender`. A goal or an assist does not remove them. A player who played both sides needs both teams to have conceded 0. A game without that stamp adds 0.
- `playedBoth` does not add a second game. On finish that player gets a win when the match has a winner, and a draw when the match is a draw.
- `paymentVerifierId` on game A is not consulted for game B.

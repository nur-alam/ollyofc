# Ollyo FC — Implementation plan

Work is ordered by dependency. Phases 1–3 are shipped and checked. Do not rebuild them. Phase 4 is open. Vitest is installed and most of its cases are not written yet.

When you finish a step, check its box in this file in the same change. New work is appended as an unchecked box under the phase it depends on. Do not renumber checked steps.

## Phase 1: DB & Auth

- [x] Firebase project with Google sign-in, Firestore `(default)`, and Storage.
- [x] Named database `ollyofcdev` for `pnpm dev`, selected in `src/lib/firebase/index.ts`.
- [x] `pnpm prod` runs the Vite server in mode `production` so Firestore is `(default)`. `pnpm dev` stays on `ollyofcdev`.
- [x] `users/{uid}` created on first sign-in with `role: "user"`.
- [x] Roles `admin`, `moderator`, `user`. Staff is admin or moderator.
- [x] `firestore.rules` for users, games, participants, payments, and visitors.
- [x] `storage.rules` for `profile-photos/{userId}/{fileName}`.
- [x] Vercel `/__/auth/*` proxy so PWA Google sign-in stays on the site host.
- [x] Zustand session, `ProtectedRoute`, and `RoleGuard`.
- [x] Optional `playedBoth` on a participant. Missing means one team. `teamId` stays their original side.
- [x] Optional `scoringVersion` on a game, optional `positionManual` on a participant, and `stats.defenderGoals` and `stats.defenderAssists` on a user. A game with no `scoringVersion` keeps the old points. `firestore.rules` did not change.
- [x] `users.statsByYear` and `games.statsApplied.year`. Staff stats writes may update `statsByYear`.
- [x] `yearlyAwards/{year}` holds draft or published yearly awards. Public reads only a published year. Writes are admin only.
- [x] `users.stats` and yearly totals can store `participation`, `winnerBonus`, `goalkeeperCleanSheets`, and `defenderCleanSheets`. A game created from now on is stamped `scoringVersion: 4`. `firestore.rules` did not change.
- [x] Profile photo Storage writes allow files under 3 MB.

## Phase 2: Core API

- [x] Game, participant, goal, award, and payment writes in `src/features/games/game.service.ts`.
- [x] Career stats written only on finish, reopen, add-player-to-finished-game, award edits, delete, and dashboard rebuild.
- [x] Points formula in tenths: `(goals × 30 + assists × 17 + awardTotal × 20) / 10`.
- [x] `GET /api/time` with `Cache-Control: no-store`.
- [x] `GET /api/image` poster proxy.
- [x] `GET /api/track-visitor` from Vercel IP headers.
- [x] `POST /api/notify-game-created`, `/api/notify-game-joined`, and `/api/notify-broadcast` with a staff or admin ID token.
- [x] `GET` and `POST /api/notify-kickoff-reminder` gated by `env.CRON_SECRET`.
- [x] Typed server env in `api/_lib/env.ts`.
- [x] Cloudflare cron worker calling the reminder route with `Authorization: Bearer`.
- [x] Game creation stays committed when push fails.
- [x] `POST /api/notify-user-registered` after the first Google sign-in creates `users/{uid}`. Opted-in admins and moderators are notified. The profile stays saved if push fails.
- [x] `POST /api/slack/leaderboard` answers `/ollyofc-leaderboard` from production `users` stats. Slack's signing secret is required. The route returns HTTP 200 before the Firestore read, then posts the same ranking as `/leaderboard` to Slack's `response_url`. Later Slack commands are sibling files under `api/slack/`.
- [x] `POST /api/slack/games` answers `/ollyofc-games` with the first 10 games, upcoming first. Previous (`games-previous`) and Next (`games-next`) post to `POST /api/slack/actions` and replace the message.
- [x] `POST /api/slack/squad` answers `/ollyofc-squad` with active players, sorted by name, 10 per page. Previous (`squad-previous`) and Next (`squad-next`) use the same actions route.
- [x] `POST /api/slack/me` answers `/ollyofc-me` with the caller's profile match stats. `users.info` matches the Slack email to `users.email`. The reply is ephemeral.
- [x] The leaderboard slash command keeps that read alive with the edge handler `waitUntil`. The private request-context symbol is not set on this runtime, so Slack was waiting on the users read and timing out.
- [x] `setParticipantPlayedBoth`. A full move, rebuild, or clear removes the mark. Finish gives that player a win unless the match is a draw.
- [x] Defender scoring. A goal as a defender is 4 points and an assist is 2: `(goals × 30 + assists × 17 + defenderGoals × 10 + defenderAssists × 3 + awardTotal × 20) / 10`. It reads the position saved on the match, and only on a game stamped `scoringVersion: 2`.
- [x] `startGame` and `setGamePlayStatus` stamp `scoringVersion: 2` and save each profile position onto the participant when a game leaves `upcoming`. `setParticipantMatchPosition` lets staff pick a position for one match until it is finished.
- [x] `/ollyofc-me` shows defender goals and defender assists when above zero. Both Slack fallbacks use the new formula.
- [x] Auto MVP ranks by match points only on a game created with `scoringVersion: 3`. A game with no version, and a game already stamped `2`, keeps goals, then assists. Leaving `upcoming` does not raise `2` to `3`. The MVP award is not part of the points.
- [x] Winning bonus. On a game created with `scoringVersion: 3`, a win with no goals, assists, or awards is 0.5 (`winBonus`). A goal, an assist, any award, or a result change removes it on the next sync. Games already stamped `2` or with no version add 0.
- [x] Finish, reopen, award edits, delete, date edits, and the dashboard rebuild write `statsByYear` for the Bangladesh year of the game, and keep all-time `stats`.
- [x] `/ollyofc-leaderboard` posts the current Bangladesh year's board from `statsByYear`.
- [x] Yearly award suggestions rank the top three from that year's stats. Position awards use `users.position`. Average awards need half the year's official matches. Publishing does not write career stats.
- [x] `/ollyofc-leaderboard` posts the latest earlier year that has a finished game when the current Bangladesh year has none.
- [x] The winning-team poster photo proxy allows images up to 3 MB.
- [x] New point system. On a game created with `scoringVersion: 4`, a player with no goals or assists gets 0.5 participation, and 1 more for a quiet win. An award does not replace those. A clean sheet gives a goalkeeper 6 and a defender 2, on top of goals and assists. Games already stamped `3` keep the 0.5 win bonus.

## Phase 3: UI Integration

- [x] Public routes: `/`, `/squad`, `/leaderboard`, `/player/:playerId`, `/games`, `/games/:gameId`.
- [x] Signed-in `/profile`. Staff `/dashboard`. Admin `/notification` and `/visitors`.
- [x] Home order: upcoming game, otherwise live game, otherwise last finished game.
- [x] Restore Last Game Result header and card on home when there is no live game.
- [x] Join, leave lockout at 60 minutes, guests, two-team build, toss, kickoff, goals, finish, reopen, awards, payment.
- [x] Leaderboard sort: points, award total, win rate. Empty copy: "Nobody has played a finished game yet."
- [x] Header, mobile menu, staff sidebar, toasts, PWA install, push opt-in.
- [x] Shell hex tokens and shadcn OKLCH tokens documented in `03_UI_Spec.md`.
- [x] A played-both player is listed on both team cards with a "Played both sides" badge, can be picked for a goal or assist on either team, and appears on both sides of the winning poster.
- [x] Played both sides sits in the player row menu after the swap arrow.
- [x] Game teams panel lives in `components/GameTeamsPanel`, with PlayedBothMenu, PlayerLine, and TeamName in their own files.
- [x] Admin can delete one day's visitor history, or history from before 7 days ago, from `/visitors`. The last 7 days and live sessions stay.
- [x] Visitors page shows an all-time count of `visitorSessions`. Each browser is counted once, and deleting day history does not change the count.
- [x] Games list pages 10 at a time with the shadcn pagination control. Upcoming games stay first. The page lives in `?page=`.
- [x] Page query, clamp, and controls live in `usePagination` and `ListPagination` so another list can reuse them.
- [x] The player row menu lists the four positions for that match, with a check on the current one. Team cards and the joined list show the match position.
- [x] The Scorer, Own goal by, and Assist lists show the match position after each name on a match that uses defender scoring.
- [x] The leaderboard info popover explains defender points. The profile stats card shows "Defender goals" and "Defender assists" when above zero.
- [x] The awards card says match points on a game created with `scoringVersion` 3, and goals, then assists on a game stamped `2` or with no version.
- [x] The leaderboard info popover explains the 0.5 win bonus. The profile stats card shows "Win bonus" when it is above zero.
- [x] The result poster shows each player's assists beside a boot at the bottom-left of the photo and goals beside a ball at the bottom-right. A count of zero is left off, so the numbers sit clear of the face.
- [x] Poster players in a row sit further apart, and a player's goal and assist badges have a clear gap between them.
- [x] The result poster lists match awards under the score as a centered row of portraits. MVP is first. Each winner is a round photo, their name, and the award under the name.
- [x] On the result poster the MVP portrait is in the middle of the award row, and that photo is a little larger than the other award photos. The whole award row is centered.
- [x] A shared MVP on the result poster is labeled MVP for each winner.
- [x] The result poster pulls the score circles closer to the headline and leaves more space above and below the award portraits.
- [x] The result poster score circles sit a little higher and use a 56px radius. The numbers inside stay the same size. The circles, with their numbers and the dash, are 3 pixels higher than the team names under them.
- [x] The result poster has Night, Pitch, and Card templates. Choosing one redraws the image for download and share.
- [x] The result poster offers ten templates: Night, Pitch, Card, Dusk, Ocean, Royal, Ink, Rose, Sky, and Slate.
- [x] `/leaderboard` defaults to the current Bangladesh year, with a picker for another year or All-time.
- [x] `/leaderboard` stays on the latest earlier year that has a finished game until the current Bangladesh year has one.
- [x] `/leaderboard` has a second picker beside the year: All (default), Goals, and Assists. Goals and Assists rank the selected year or all-time by that stat.
- [x] Goals and Assists boards show only the columns for that category. Points on those boards are the points from goals or from assists in the selected year, or all-time.
- [x] On a phone, the leaderboard year picker and ranking picker sit side by side.
- [x] Public `/awards` shows each yearly award as its own section with 1st, 2nd, and 3rd player cards. Admin can edit and publish. Home shows the published board for seven days.
- [x] Admin edits one yearly award from the **Edit** button in that section's top-right corner. The full editor no longer sits under the board.
- [x] The yearly award place picker shows the player name, not the profile id.
- [x] A yearly award with no 3rd place leaves that slot blank. Adding a 3rd player by hand shows the third card.
- [x] Yearly award player cards keep rounded corners on the photo and the name bar.
- [x] `/awards` defaults to the previous Bangladesh year.
- [x] Editing a yearly award keeps the new 1st, 2nd, and 3rd places after the editor closes, and Save draft writes those places.
- [x] Admin Save draft and Publish award sit in a three-dot menu beside the year picker. Hovering the menu opens those two actions.
- [x] Each yearly award has a reset icon after Edit. Reset puts that award back to the suggested places.
- [x] The top of the yearly awards board stays dark navy, with stadium lights kept to the corners.
- [x] Home opens published yearly awards in a modal for ten Bangladesh calendar days after publish. After that the modal stays closed.
- [x] Save draft stores a yearly award as a draft, including after that year was published.
- [x] Profile photo upload accepts jpeg, png, or webp under 3 MB.
- [x] The leaderboard info popover explains participation, the 1-point winner bonus, and clean sheets. The profile stats card shows those counts when they are above zero.

## Phase 4: Edge-case tests

The runner is Vitest. `pnpm test` runs every `src/**/*.test.ts` in Node, from `vitest.config.ts`. A test file sits next to the code it checks. The tests so far cover pure functions and do not open Firestore. A case that needs Firestore, the rules, or a page stays unchecked until it has its own test.

- [x] Vitest runner, `pnpm test`, and the first tests: `src/features/games/playerStats.test.ts` and `src/types/game.test.ts`.
- [ ] Player cannot leave inside 60 minutes of kickoff.
- [ ] Player cannot set their own payment to `paid` or `cancelled`.
- [ ] A verifier for game A cannot mark game B paid.
- [ ] Guest join does not write `users.stats`.
- [x] Own goal does not increment the conceding player's `stats.goals`.
- [ ] Live goal write does not change `stats.points`. Finish does.
- [ ] Reopen removes that game's contribution. Finish again writes it back.
- [ ] Second stats sync with no diff does not change `stats`.
- [ ] Reminder route returns 401 without `Bearer <CRON_SECRET>` and 500 when the secret is unset.
- [ ] `/api/time` response is `no-store`.
- [ ] Role `user` is redirected away from `/dashboard`, `/notification`, and `/visitors`.
- [ ] Signed-out visit to `/profile` lands on `/login` and returns to `/profile` after Google sign-in.
- [ ] Map field rejects a non-Google URL and stores nothing.
- [ ] Transaction id shorter than 5 or longer than 120 is rejected.
- [ ] Delete game subtracts career stats before the game document is gone.
- [ ] Registration notify sends nothing when the user document is older than 5 minutes, and a failed push does not delete the new profile.
- [ ] `/api/slack/leaderboard` returns HTTP 200 with an ephemeral explanation when the Slack signature is bad or `SLACK_SIGNING_SECRET` is unset, and does not call `response_url`. A valid `/ollyofc-leaderboard` ranks like `/leaderboard`.
- [x] A game with no `scoringVersion` scores a defender's goal at 3 and assist at 1.7, including after reopen and finish.
- [x] A game with `scoringVersion: 2` scores a defender's goal at 4 and assist at 2, and a midfielder's at 3 and 1.7.
- [ ] A profile position change after finish does not change that match's points. The Dashboard rebuild keeps them too.
- [ ] The Dashboard rebuild leaves the points of every game without `scoringVersion` unchanged.
- [ ] A staff-picked match position is not overwritten by the profile at kickoff.
- [x] An unstamped finished game and a game stamped `scoringVersion: 2` give MVP to the goal leaders. A game stamped `3` gives it to the highest match points, with a defender goal at 4 and a defender assist at 2. Equal points share it.
- [x] A game stamped `3` gives 0.5 to a winner with no goals, assists, or awards, including a player who played both sides. A goal, an award, or a changed winner removes it. A game stamped `2` or with no version gives nothing.
- [x] A 2025 game and a 2026 game land in different `statsByYear` buckets. A year change moves the contribution. Ranking a year ignores all-time points.
- [x] Leaderboard Goals and Assists ranking uses the selected year's totals, and equal goals or assists share a rank.
- [x] Leaderboard Goals and Assists points count only that category, including defender goals at 4 and defender assists at 2, for the selected year or all-time.
- [x] Yearly award suggestions keep a midfielder off Forward of the Year, drop a player under the 50% game line from average awards, and hide the home banner on the eighth Bangladesh day.
- [x] The home awards modal stays open through the tenth Bangladesh calendar day after publish, and stays closed on the eleventh.
- [x] Save draft writes `draft`, and Publish award writes `published`.
- [x] A game stamped `4` gives 0.5 participation with no goals or assists, 1 more for a quiet win, 6 for a goalkeeper clean sheet, and 2 for a defender clean sheet. A goal or an assist drops participation and the winner bonus. An award does not. A game stamped `3` still gives only the 0.5 win bonus.

## Phase 5: Tournaments

Design is `docs/notes/tournaments.md`. A tournament groups existing games. It does not add a second match, a second career write, or a second payment flag. `01`–`05` stay as the shipped product until a step below lands, and that step updates them in the same change.

- [x] Design note: formats (`series`, `league`, `knockout`), screens, schema, and what stays on the game.
- [ ] Types, `tournaments` rules, and optional `tournament*` fields on `games`.
- [ ] Tournament service: status, entries, squads, link and unlink fixture, knockout decider.
- [ ] Standings computed from completed fixtures. Series first.
- [ ] Public `/tournaments` and `/tournaments/:tournamentId`, header link, home line, game-page link.
- [ ] Game form can attach a fixture. League and knockout can name the two squads.
- [ ] Registration cap, guest and own-goal exclusion, and “delete tournament does not delete games” locked as Phase 4 cases when a runner exists.

## How to extend

Add the next unchecked box under the earliest phase that can accept it. A schema change is Phase 1 and must land before the API step that writes the new field. A new route is Phase 3 and must land after the service it calls. A regression check is Phase 4 and names the rule it locks.

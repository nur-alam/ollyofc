# Ollyo FC — Application flow

Navigation uses React Router 7. The public header is on every page except the 404. Staff also get a left sidebar from the `md` breakpoint up. Phones use the header menu for Squad, Games, Leaderboard, and Awards, and the avatar menu for Profile, Dashboard, Visitors, and Notifications.

## Auth gates

| Gate | Behavior |
| --- | --- |
| Public | Render the page. |
| Signed in | `ProtectedRoute`. While auth is starting, show "Loading your session...". If there is no Firebase user, redirect to `/login` and remember `state.from`. |
| Staff | `RoleGuard` with `admin` and `moderator`. While the profile is loading, show "Checking permissions...". Anyone else goes to `/`. |
| Admin | `RoleGuard` with `admin` only. Same loading copy. Anyone else goes to `/`. |

`/login` sends an already signed-in user to `state.from`, or `/dashboard` if they opened login directly.

## Route map

| Route | Page | Who | Leaves |
| --- | --- | --- | --- |
| `/` | Home. Upcoming, else live, else last finished game. | Public | Game card links to `/games/:gameId`. Logo returns here. |
| `/login` | Google sign-in. | Public | Success goes to the saved path or `/dashboard`. "Back to home" goes to `/`. |
| `/squad` | Squad list. | Public | A row opens `/player/:playerId`. |
| `/leaderboard` | Points table. | Public | A row opens `/player/:playerId`. |
| `/awards` | Yearly awards, 1st, 2nd, and 3rd. | Public read. Admin can edit and publish. | A player card opens `/player/:playerId`. |
| `/player/:playerId` | One profile and career line. | Public | Back via header. |
| `/games` | All games, 10 per page, upcoming first. | Public | A non-cancelled row opens `/games/:gameId`. Cancelled rows do not navigate. |
| `/games/:gameId` | Match page: join, teams, toss, score, awards, payment. | Public read. Actions depend on role and status. | Header Games link uses `end` so this page is not the list highlight. |
| `/profile` | Own name, position, photo, push toggle. | Signed in | |
| `/dashboard` | Squad and match counts, rebuild stats. | Staff | Links to `/profile` and `/games`. |
| `/notification` | Broadcast, selected users, leaderboard note, optional game link. | Admin | |
| `/visitors` | Live visitors and a day history. | Admin | |
| `/home` | Redirect to `/`. | Public | |
| `*` | 404. "This page could not be found." Button "Back home" goes to `/`. | Public | |

The sidebar (staff, desktop) lists Dashboard, and for admins Visitors and Notifications, then Profile. The avatar menu repeats those entries plus Sign out.

## Screen states

### Home `/`

- Loading games: the list area waits on the games subscription.
- Has an upcoming game: show that card. Join and leave follow the game-detail rules.
- No upcoming game, a match is in the live window: show the live card. Copy: "Score updates here as they happen. No sign-in needed."
- Otherwise, if a finished game exists: show the last result.
- For ten Bangladesh calendar days after yearly awards are published, a visit to home opens that awards board in a modal. Closing the modal leaves the match on the page. After those ten days the modal no longer opens.
- None of those: "No upcoming game yet. Staff can create the next match from Games."
- Joined list empty: "No one has joined yet."
- Signed out and the game is joinable: the join control reads "Sign in to join" and goes to `/login`.

### Login `/login`

- Firebase env missing: helper text tells the developer to copy `.env.example` to `.env`. The Google button stays disabled.
- Auth in progress: button label "Checking session..." and the button is disabled.
- Google error: the message from the auth store renders under the button in the error color.
- Success: navigate away. A brand-new profile is `role: "user"`. That first write notifies opted-in admins and moderators. Sign-in still finishes if the push fails. A later sign-in does not send it again.

### Squad `/squad`

- Filters: search, position (all or one of goalkeeper, defender, midfielder, forward), status (all, active, inactive).
- No rows after filters: "No players match your filters."
- Slack `/ollyofc-squad` posts the active players, sorted by name, 10 per page. Columns are player, position, and email. Previous and Next replace that message. The slash command Request URL is `https://ollyofc.vercel.app/api/slack/squad`. The buttons use the same Interactivity Request URL as `/ollyofc-games`. An empty squad uses the same empty copy.
- Staff can add a player and edit name, email, position, active flag, and photo. Admin can assign a role and delete a user.
- Seed players, when shown, are marked `isSeed` and exist only as a staff tool.

### Leaderboard `/leaderboard`

- Loading: one table cell, "Loading leaderboard...".
- Default: the current Bangladesh year, ranked by points. If that year has no finished game yet, the default is the latest earlier year that does. The year lives in `?year=`. The default year omits the query. `?year=all` is all-time. A year picker lists the current year, every year that has a finished game, and All-time. Beside it, a ranking picker lists All, Goals, and Assists. All is the default and omits the query. Goals and Assists live in `?rank=`.
- Ready: rows with at least one finished game in the selected scope. A year uses `statsByYear`. All-time uses `stats`. All sorts by points, then award total, then win rate (`wins / games`). Goals sorts by goals. Assists sorts by assists. Ties on the ranked stat share a rank (`1, 2, 2, 4`).
- Columns on All: rank, player, games, goals, assists, awards, win rate, points. Goals shows rank, player, games, goals, and points from goals only. Assists shows rank, player, games, assists, and points from assists only. A defender goal is 4 and a defender assist is 2. Those numbers are the selected year, or all-time. Points render to one decimal.
- Info control explains the formula, including 4 points for a goal and 2 for an assist made as a defender, 0.5 for participation with no goals or assists, 1 for a quiet win, 6 for a goalkeeper clean sheet, and 2 for a defender clean sheet. It also says defender points use the match position. On Goals or Assists it explains that category's points only. Ranking copy follows the selected ranking. It does not change data.
- Empty year: "Nobody played a finished game in 2026." Empty all-time: "Nobody has played a finished game yet."
- Slack `/ollyofc-leaderboard` posts the same default board as `/leaderboard` into the channel where it was typed, as a table with a header row. Columns are rank, player, games, goals, assists, awards, win rate, and points. The message links to `/leaderboard`. An empty board uses the year empty copy. A failed load is visible only to the person who ran the command, and it does not change Firestore. The command takes no year argument.

### Awards `/awards`

- Loading: "Loading awards...".
- Default year is the previous Bangladesh year. The year lives in `?year=`. That default year omits the query.
- Published: one section per award. A named place shows a card with the rank, the player photo, and the name. A missing 2nd or 3rd place stays blank. Team of the Year is a separate Best VII row.
- Empty: "No awards published for 2026 yet." The year in that sentence is the selected year.
- Admin: each award section has an **Edit** button in its top-right corner, then a reset icon. Edit opens the places for that award only. Reset puts that award back to the suggested places from that year's stats. Position awards use the squad profile position. Admin can add a 3rd player by hand. Closing the editor keeps those place changes on the board. A three-dot menu sits beside the year picker. Hovering it opens **Save draft** and **Publish award**, which write the places currently on the board. **Save draft** stores the year as a draft, including after it was published. A draft is not shown to anyone else.

### Player `/player/:playerId`

- Unknown id: heading "Player not found".
- Known id: photo, name, position, and career totals. "Defender goals" and "Defender assists" tiles appear after Assists when they are above zero. "Win bonus", "Participation", "Winner bonus", "Goalkeeper clean sheets", and "Defender clean sheets" appear when they are above zero. Guests are not a route here. The id is a user id.

### Games `/games`

- Empty collection: "No games yet."
- The list shows 10 games per page. Upcoming games stay first. Page controls sit under the rows when more than one page exists. The page is `?page=`. Page 1 omits the query. A page past the end snaps back to the last page.
- Slack `/ollyofc-games` posts the same order, 10 games per page, into the channel. Previous and Next replace that message. The slash command Request URL is `https://ollyofc.vercel.app/api/slack/games`. The buttons use the app Interactivity Request URL `https://ollyofc.vercel.app/api/slack/actions`.
- Each row shows date, time, location, and a status badge derived from the clock (`upcoming`, `active`, `completed`) unless the stored status is `cancelled`.
- Staff: row menu can edit. Admin: row menu can delete. Delete asks for confirmation, then removes the game and strips career contributions first.
- Create opens `GameFormDialog`. Required pieces are date, start time, location (one of the four grounds), and duration. Map URL must be an http(s) Google Maps link or it is dropped. Payment instructions are optional. Blank payment instructions mean the game has no payment UI.

### Game `/games/:gameId`

Status stored on the document is `draft | upcoming | active | completed | cancelled`. The badge the list shows can say Live or Completed from the clock before staff tap the matching control.

Shared states:

- Missing id: "Game not found".
- Roster empty: "No one has joined yet."
- Signed out on an upcoming game: "Sign in to join this upcoming game." and a "Sign in to join" button to `/login`.
- Scoreboard with no goals: "No goals" on a side, and "Match draw. No goals scored." when the finished score is 0–0.

Actions by state:

| Action | upcoming | active | completed | cancelled |
| --- | --- | --- | --- | --- |
| Join (self) | Yes, until full | No | No | No |
| Leave (self) | Yes, until 60 minutes before kickoff | No | No | No |
| Staff add or remove a player | Yes | Yes | No | No |
| Staff edit guest name or position | Yes | Yes | Yes | No |
| Build, rebuild, clear teams, swap | Yes | Yes, swap until finish | No | No |
| Mark played both sides | Yes, after the player has a team | Yes, until finish | No | No |
| Staff set a player's match position | Yes, after the player has a team | Yes, when the match kicked off under defender scoring | No | No |
| Toss | Yes, 5 second animation | No | No | No |
| Kick off | Staff, sets `startedAtMs` | Already started | No | No |
| Record a goal | Only after the scheduled end if nobody kicked off | Yes | No | No |
| Finish | Staff, including when the clock has already ended | Staff | Already finished | No |
| Reopen to active | No | No | Admin | No |
| Edit match details | Staff | Staff | Staff | Staff |
| Delete | Admin | Admin | Admin | Admin |
| Awards | After a result exists. A game created with `scoringVersion` 3 or higher ranks auto MVP by match points. It stays auto until an admin locks it. | A live match stamped `2` or with no version still ranks by goals, then assists. | Admin may edit awards without reopening. That re-syncs career awards. A finished match stamped `2` keeps goals, then assists. | No |
| Payment UI | Hidden until the match has ended | Hidden until the match has ended | Shown when `paymentInfo` is set | Hidden |
| Winning-team poster | After a winner exists | After a winner exists | Yes | No |

When the poster is open, staff pick one of ten templates. Download and share use that template.

Goal kinds:

- Player goal: credits `scorerId` and optional `assistId`.
- Team goal: credits the team when the scorer is unknown. No career goal.
- Own goal: credits the opponent. `ownGoalById` is stored and never counted as that player's goal.
- Played both sides: staff open the row menu after the swap arrow and choose Both sides. The player stays on that team and also appears on the other, with a "Played both sides" badge. One side in that menu clears the mark. Scorer, assist, and own-goal lists for either team include them. Each goal still counts once, for the team selected when it is recorded. A full move, rebuild, or clear removes the mark.

Match position:

- Each player has a position for that match. Before kickoff it shows their profile position and follows a profile change.
- Staff open the same row menu as Played both sides and pick Goalkeeper, Defender, Midfielder, or Forward. The current one has a check. A picked position stops following the profile.
- At kickoff, or at the first finish of a match nobody kicked off, the position is saved on the match. After that a profile change does not show on that match.
- The Scorer, Own goal by, and Assist lists show the match position after the name, for example "Rahim Khan · Defender". A match that kicked off before defender scoring shows names only, and its row menu has no position list.
- A finished match locks the position. An admin reopens the match to change it.

Payment buttons on a participant:

- Unpaid player: "Pay". Opens the transaction-id field. Length 5–120. Submit sets `paymentStatus: "pending"`.
- Pending: waiting copy. The player cannot set paid.
- Admin or that game’s `paymentVerifierId`: "Paid" or "Cancelled". They can mark paid even when the player never tapped Pay.
- Cancelled: the player may submit again.
- Guests do not get the pay control.

Map: a location name opens `GameMapDialog` with a Google Maps embed. A bad map URL is ignored at save time.

### Profile `/profile`

- Signed-out users never see it. They hit `/login`.
- Save name and position. Photo upload accepts jpeg, png, or webp under 3 MB.
- Push toggle: asks notification permission, stores an FCM token, or removes it. If the browser has no push, the control explains that instead of failing the rest of the form.
- Slack `/ollyofc-me` shows the person who typed it their own match stats. The title is their name plus "match stats". The numbers use the same order as the profile card: games, points, goals, assists, defender goals and defender assists when they are above zero, win bonus, participation, winner bonus, goalkeeper clean sheets, and defender clean sheets when they are above zero, wins, losses, draws, awards, MVP, any extra awards, win rate, loss rate, and goals per game. The reply is visible only to them. Slack's email must match the Google email on `users`. The slash command Request URL is `https://ollyofc.vercel.app/api/slack/me`.

### Dashboard `/dashboard`

- Four counts: total players, active players, next game date or "None", played matches.
- Admin "Rebuild player stats" walks every game. Progress shows `done / count`. Success toast names the game count. Failure toast shows the error and does not claim the rebuild finished.
- Non-admin staff see the counts and the next-step links. They do not see rebuild.

### Notifications `/notification`

- Three sends: everyone opted in, a picked subset, and a leaderboard announcement.
- Optional game link must be a game path the field already validates.
- Empty audience: "No opted-in devices to notify."
- The page does not create the game. Game-created and game-joined pushes fire from those flows. If those calls fail, the game or the join stays saved and staff see an error toast.
- A first Google registration notifies opted-in admins and moderators and opens that player’s page. The new profile stays saved if the push fails, and the new player is not shown an error.

### Visitors `/visitors`

- Live list empty: "Nobody is on the site right now." A visitor counts as live for 90 seconds after the last ping.
- Day list empty: "No visitors recorded for this day."
- All time counts each browser once, from the saved visitor record. It does not add up daily totals, so a returning person is not counted again. Deleting a day does not change it. The card shows "—" while the count is loading.
- Bots are not written. Reads are admin only.
- "Delete day" removes the selected day's list and totals after confirmation. It stays disabled when that day has no record. "Delete history" removes days before 7 days ago in Bangladesh, after confirmation. The day that is 7 days ago and every later day stay. The button stays disabled when nothing is older than 7 days. Live visitors are left in place. Success and failure are toasts. After a day is deleted, that day shows "No visitors recorded for this day."

### Not found

- Any unknown path: 404, "This page could not be found.", one button back to `/`.

## Global feedback

- Mutations use `react-hot-toast`. Success and failure are both toasts. A toast is not a substitute for keeping the saved document on screen.
- Firestore listeners keep games, squad, and visitors current. A listener error surfaces as the feature's error string, not a blank page.
- The match clock reads `/api/time` and corrects the local offset. It does not trust the device clock for kickoff or elapsed time.

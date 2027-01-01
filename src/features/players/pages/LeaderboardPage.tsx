import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  buildLeaderboard,
  currentLeaderboardYear,
  defaultLeaderboardYear,
  LEADERBOARD_RANK_OPTIONS,
  leaderboardColumnCount,
  leaderboardDisplayPoints,
  leaderboardEmptyCopy,
  leaderboardRankLabel,
  leaderboardRankParam,
  leaderboardScopeParam,
  leaderboardSortCopy,
  leaderboardYears,
  parseLeaderboardRankBy,
  parseLeaderboardScope,
  usersForLeaderboard,
  type LeaderboardRankBy,
} from "@/features/players/leaderboard";
import { useSquad } from "@/features/players/player.hooks";
import { cn } from "@/lib/utils";
import { getAwardTotal } from "@/types/game";
import { formatPosition } from "@/types/player";
import { formatCareerPoints, type PlayerStatTotals } from "@/types/user";
import { InfoIcon } from "lucide-react";

const allPlayers = {
  search: "",
  position: "all",
  status: "all",
} as const;

const medalStyles: Record<number, string> = {
  1: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  2: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
  3: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
};

function formatWinRate(stats: PlayerStatTotals) {
  if (stats.games <= 0) {
    return "0%";
  }

  return `${Math.round((stats.wins / stats.games) * 100)}%`;
}

function PointsInfo({ rankBy }: { rankBy: LeaderboardRankBy }) {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="How points work"
            className="text-muted-foreground"
          />
        }
      >
        <InfoIcon />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 gap-3 p-4">
        <PopoverHeader>
          <PopoverTitle>How points work</PopoverTitle>
          <PopoverDescription>
            {rankBy === "goals"
              ? "This board counts points from goals only."
              : rankBy === "assists"
                ? "This board counts points from assists only."
                : "Points come from finished games. Awards include MVP."}
          </PopoverDescription>
        </PopoverHeader>
        {rankBy === "goals" ? (
          <>
            <ul className="space-y-1 text-sm">
              <li>1 goal = 3 points</li>
              <li>1 goal as a defender = 4 points</li>
            </ul>
            <p className="text-sm text-muted-foreground">
              Assists, awards, participation, winner bonuses, and clean sheets
              are left out. Defender goals use the position a player had in
              that match.
            </p>
          </>
        ) : rankBy === "assists" ? (
          <>
            <ul className="space-y-1 text-sm">
              <li>1 assist = 1.7 points</li>
              <li>1 assist as a defender = 2 points</li>
            </ul>
            <p className="text-sm text-muted-foreground">
              Goals, awards, participation, winner bonuses, and clean sheets
              are left out. Defender assists use the position a player had in
              that match.
            </p>
          </>
        ) : (
          <>
            <ul className="space-y-1 text-sm">
              <li>1 goal = 3 points</li>
              <li>1 assist = 1.7 points</li>
              <li>1 award = 2 points</li>
              <li>1 goal as a defender = 4 points</li>
              <li>1 assist as a defender = 2 points</li>
              <li>A finished match with no goals or assists = 0.5 points</li>
              <li>A win with no goals or assists = 1 point</li>
              <li>A goalkeeper clean sheet = 6 points</li>
              <li>A defender clean sheet = 2 points</li>
              <li>On an earlier match, a win with no goals, assists, or awards = 0.5 points</li>
            </ul>
            <p className="text-sm">
              Total points = (Goals × 3) + (Assists × 1.7) + (Awards × 2), with
              defender goals at 4 and defender assists at 2. A player with no
              goal or assist also gets 0.5 for playing, and 1 more for a win.
              A clean sheet adds 6 for a goalkeeper and 2 for a defender, even
              if they scored or assisted.
            </p>
            <p className="text-sm text-muted-foreground">
              5 goals, 4 assists, and 2 awards = 15 + 6.8 + 4 = 25.8 points.
            </p>
            <p className="text-sm text-muted-foreground">
              Defender points use the position a player had in that match, not
              their profile. They apply to matches played after this rule started.
              Earlier matches keep 3 and 1.7. The 0.5 win bonus applies to matches
              created after it started and before the new extras. A goal, an
              assist, or any award replaces that 0.5. Participation, the 1-point
              winner bonus, and clean sheets apply to matches created after those
              extras started.
            </p>
          </>
        )}
        <div className="space-y-1 text-sm">
          <p className="font-medium">Ranking</p>
          {rankBy === "goals" ? (
            <p className="text-muted-foreground">
              Highest goals first. Players with the same goals share a rank.
            </p>
          ) : rankBy === "assists" ? (
            <p className="text-muted-foreground">
              Highest assists first. Players with the same assists share a rank.
            </p>
          ) : (
            <>
              <ol className="list-decimal space-y-1 pl-4 text-muted-foreground">
                <li>Highest points</li>
                <li>If tied, more awards</li>
                <li>If still tied, higher win rate</li>
              </ol>
              <p className="text-muted-foreground">
                Players level on all three share a rank.
              </p>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const medal = medalStyles[rank];

  if (!medal) {
    return <span className="pl-2 tabular-nums text-muted-foreground">{rank}</span>;
  }

  return (
    <Badge
      variant="outline"
      className={cn("border-transparent font-semibold tabular-nums", medal)}
    >
      {rank}
    </Badge>
  );
}

export function LeaderboardPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { allUsers, loading, errorMessage } = useSquad(allPlayers);
  const currentYear = currentLeaderboardYear();
  const defaultYear = useMemo(
    () => defaultLeaderboardYear(allUsers, currentYear),
    [allUsers, currentYear],
  );
  const yearParam = searchParams.get("year");
  const rankParam = searchParams.get("rank");
  const scope = useMemo(
    () => parseLeaderboardScope(yearParam, defaultYear),
    [yearParam, defaultYear],
  );
  const rankBy = parseLeaderboardRankBy(rankParam);
  const years = useMemo(() => {
    const listed = leaderboardYears(allUsers, currentYear);

    if (scope.kind === "year" && !listed.includes(scope.year)) {
      return [...listed, scope.year].sort((left, right) => right - left);
    }

    return listed;
  }, [allUsers, currentYear, scope]);
  const rows = useMemo(
    () => buildLeaderboard(usersForLeaderboard(allUsers, scope), rankBy),
    [allUsers, scope, rankBy],
  );
  const scopeValue = scope.kind === "all" ? "all" : String(scope.year);
  const columnCount = leaderboardColumnCount(rankBy);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">Leaderboard</h1>
          <div className="flex gap-2">
            <p className="text-muted-foreground">
              {scope.kind === "all"
                ? `All-time, ${leaderboardSortCopy(rankBy)}`
                : `${scope.year}, ${leaderboardSortCopy(rankBy)}`}
            </p>
            <PointsInfo rankBy={rankBy} />
          </div>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Select
            value={scopeValue}
            onValueChange={(value) => {
              if (!value) {
                return;
              }

              const next = parseLeaderboardScope(value, defaultYear);
              const param = leaderboardScopeParam(next, defaultYear);

              setSearchParams(
                (current) => {
                  const nextParams = new URLSearchParams(current);

                  if (param) {
                    nextParams.set("year", param);
                  } else {
                    nextParams.delete("year");
                  }

                  return nextParams;
                },
                { replace: true },
              );
            }}
          >
            <SelectTrigger className="min-w-0 flex-1 sm:w-40 sm:flex-none" aria-label="Leaderboard year">
              <SelectValue>
                {scope.kind === "all" ? "All-time" : String(scope.year)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={String(year)}>
                  {year}
                </SelectItem>
              ))}
              <SelectItem value="all">All-time</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={rankBy}
            onValueChange={(value) => {
              if (!value) {
                return;
              }

              const next = parseLeaderboardRankBy(value);
              const param = leaderboardRankParam(next);

              setSearchParams(
                (current) => {
                  const nextParams = new URLSearchParams(current);

                  if (param) {
                    nextParams.set("rank", param);
                  } else {
                    nextParams.delete("rank");
                  }

                  return nextParams;
                },
                { replace: true },
              );
            }}
          >
            <SelectTrigger className="min-w-0 flex-1 sm:w-36 sm:flex-none" aria-label="Leaderboard ranking">
              <SelectValue>{leaderboardRankLabel(rankBy)}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {LEADERBOARD_RANK_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {errorMessage && <p className="error-text">{errorMessage}</p>}

      <div className="overflow-x-auto px-2 rounded-xl border bg-background shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">#</TableHead>
              <TableHead>Player</TableHead>
              <TableHead className="text-center">Games</TableHead>
              {rankBy !== "assists" ? (
                <TableHead className="text-center">Goals</TableHead>
              ) : null}
              {rankBy !== "goals" ? (
                <TableHead className="text-center">Assists</TableHead>
              ) : null}
              {rankBy === "all" ? (
                <>
                  <TableHead className="text-center">Awards</TableHead>
                  <TableHead className="text-center">Win rate</TableHead>
                </>
              ) : null}
              <TableHead className="text-center">Points</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={columnCount}
                  className="py-8 text-center text-muted-foreground"
                >
                  Loading leaderboard...
                </TableCell>
              </TableRow>
            ) : rows.length ? (
              rows.map(({ rank, player }) => (
                <TableRow
                  key={player.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`View ${player.displayName}`}
                  className="cursor-pointer"
                  onClick={() => navigate(`/player/${player.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      navigate(`/player/${player.id}`);
                    }
                  }}
                >
                  <TableCell>
                    <RankBadge rank={rank} />
                  </TableCell>
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar>
                        {player.photoURL ? (
                          <AvatarImage src={player.photoURL} alt={player.displayName} />
                        ) : null}
                        <AvatarFallback>
                          {player.displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{player.displayName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatPosition(player.position)}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-center tabular-nums">
                    {player.stats.games}
                  </TableCell>
                  {rankBy !== "assists" ? (
                    <TableCell className="text-center tabular-nums">
                      {player.stats.goals}
                    </TableCell>
                  ) : null}
                  {rankBy !== "goals" ? (
                    <TableCell className="text-center tabular-nums">
                      {player.stats.assists}
                    </TableCell>
                  ) : null}
                  {rankBy === "all" ? (
                    <>
                      <TableCell className="text-center tabular-nums">
                        {getAwardTotal(player.stats.awards)}
                      </TableCell>
                      <TableCell className="text-center tabular-nums">
                        {formatWinRate(player.stats)}
                      </TableCell>
                    </>
                  ) : null}
                  <TableCell className="text-center font-semibold tabular-nums">
                    {formatCareerPoints(leaderboardDisplayPoints(player.stats, rankBy))}
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columnCount}
                  className="py-8 text-center text-muted-foreground"
                >
                  {leaderboardEmptyCopy(scope)}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

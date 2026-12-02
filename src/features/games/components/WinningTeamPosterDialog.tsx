import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { DownloadIcon, Share2Icon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { sortTeamPlayers } from "@/features/games/buildTeams";
import {
  canSharePosterFile,
  drawWinningTeamPoster,
  getPosterFileName,
  POSTER_TEMPLATES,
  type PosterTemplateId,
} from "@/features/games/winningTeamPoster";
import { useUserMap } from "@/features/players/player.hooks";
import {
  formatGameDate,
  getGameDisplayTitle,
  getExtraAwards,
  getGameMvp,
  getGameScore,
  getPlayerGoalCounts,
  getResultWinner,
  getTeamName,
  isParticipantOnTeam,
  type Game,
  type GameParticipant,
  type GameResultWinner,
} from "@/types/game";

type WinningTeamPosterDialogProps = {
  open: boolean;
  game: Game;
  participants: GameParticipant[];
  onClose: () => void;
};

export function WinningTeamPosterDialog({
  open,
  game,
  participants,
  onClose,
}: WinningTeamPosterDialogProps) {
  const [previewUrl, setPreviewUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [template, setTemplate] = useState<PosterTemplateId>("night");
  const score = getGameScore(game);
  const winnerId: GameResultWinner =
    game.result?.winner ?? getResultWinner(score.a, score.b);
  const teamNameA = getTeamName(game, "a");
  const teamNameB = getTeamName(game, "b");
  const teamName = winnerId === "draw" ? "" : getTeamName(game, winnerId);
  const fileName =
    winnerId === "draw"
      ? getPosterFileName("draw", "draw", template)
      : getPosterFileName(teamName, "won", template);
  const shareText =
    winnerId === "draw"
      ? `Draw ${score.a}–${score.b}`
      : `${teamName} won ${score.a}–${score.b}`;
  const usersById = useUserMap();
  const title = getGameDisplayTitle(game);
  const dateLabel = formatGameDate(game);
  const talliesByPlayer = new Map(
    getPlayerGoalCounts(game.result?.goals ?? []).map((tally) => [tally.scorerId, tally]),
  );
  const toPosterPlayer = (participant: GameParticipant) => {
    const tally = talliesByPlayer.get(participant.userId);

    return {
      displayName: participant.displayName,
      photoURL:
        usersById.get(participant.userId)?.photoURL?.trim() ||
        participant.photoURL?.trim() ||
        undefined,
      goals: tally?.count ?? 0,
      assists: tally?.assists ?? 0,
    };
  };
  const playersA = sortTeamPlayers(
    participants.filter((participant) => isParticipantOnTeam(participant, "a")),
  ).map(toPosterPlayer);
  const playersB = sortTeamPlayers(
    participants.filter((participant) => isParticipantOnTeam(participant, "b")),
  ).map(toPosterPlayer);
  const profilePositions = new Map(
    participants.map((participant) => [
      participant.userId,
      usersById.get(participant.userId)?.position,
    ]),
  );
  const mvp = getGameMvp(game, participants, profilePositions);
  const toAwardWinner = (player: { playerId: string; playerName: string }) => {
    const participant = participants.find((item) => item.userId === player.playerId);

    return {
      displayName: player.playerName,
      photoURL:
        usersById.get(player.playerId)?.photoURL?.trim() ||
        participant?.photoURL?.trim() ||
        undefined,
    };
  };
  const awards = [
    ...(mvp.players.length
      ? [
          {
            title: "MVP",
            winners: mvp.players.map(toAwardWinner),
          },
        ]
      : []),
    ...getExtraAwards(game.result?.awards)
      .filter((award) => award.players.length > 0)
      .map((award) => ({
        title: award.title,
        winners: award.players.map(toAwardWinner),
      })),
  ];
  const playerKey = [...playersA, ...playersB]
    .map(
      (player) =>
        `${player.displayName}:${player.photoURL ?? ""}:${player.goals}:${player.assists}`,
    )
    .join("|");
  const awardKey = awards
    .map(
      (award) =>
        `${award.title}:${award.winners.map((winner) => `${winner.displayName}:${winner.photoURL ?? ""}`).join(",")}`,
    )
    .join("|");
  const canShare = useMemo(() => (file ? canSharePosterFile(file) : false), [file]);

  useEffect(() => {
    if (!open) {
      return;
    }

    let cancelled = false;
    let objectUrl = "";
    setLoading(true);
    setFile(null);
    setPreviewUrl("");

    void drawWinningTeamPoster(
      {
        title,
        dateLabel,
        teamNameA,
        teamNameB,
        scoreA: score.a,
        scoreB: score.b,
        winnerId,
        playersA,
        playersB,
        awards,
      },
      template,
    )
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);

        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }

        setPreviewUrl(objectUrl);
        setFile(new File([blob], fileName, { type: "image/png" }));
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Could not create the result image.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [open, winnerId, teamNameA, teamNameB, score.a, score.b, fileName, title, dateLabel, playerKey, awardKey, template]);

  if (!open) {
    return null;
  }

  const handleDownload = () => {
    if (!previewUrl) {
      return;
    }

    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = fileName;
    link.click();
  };

  const handleShare = async () => {
    if (!file || !canShare) {
      return;
    }

    try {
      // Slack (and some other apps) drop the image if text/title is also sent.
      await navigator.share({ files: [file] });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      toast.error("Could not share this image.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="winning-team-poster-title"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border bg-background p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="winning-team-poster-title" className="text-lg font-semibold">
              Share result
            </h2>
            <p className="text-sm text-muted-foreground">{shareText}</p>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            <XIcon className="h-4 w-4" />
          </Button>
        </div>

        <div className="mb-4">
          <p className="mb-2 text-sm font-medium">Template</p>
          <div className="grid grid-cols-5 gap-2">
            {POSTER_TEMPLATES.map((item) => (
              <Button
                key={item.id}
                type="button"
                size="sm"
                className="w-full"
                variant={template === item.id ? "default" : "outline"}
                aria-pressed={template === item.id}
                onClick={() => setTemplate(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border bg-muted">
          {loading || !previewUrl ? (
            <div className="flex aspect-square items-center justify-center text-sm text-muted-foreground">
              Creating image...
            </div>
          ) : (
            <img
              src={previewUrl}
              alt={shareText}
              className="aspect-square w-full object-cover"
            />
          )}
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={!previewUrl}
            onClick={handleDownload}
          >
            <DownloadIcon />
            Download
          </Button>
          {canShare ? (
            <Button type="button" disabled={!file} onClick={() => void handleShare()}>
              <Share2Icon />
              Share
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

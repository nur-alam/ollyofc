const POSTER_SIZE = 1080;
const FONT =
  '"Geist Variable", Geist, ui-sans-serif, system-ui, -apple-system, sans-serif';
const FIREWORK_COLORS = [
  "#fff7ed",
  "#fbbf24",
  "#fb7185",
  "#38bdf8",
  "#c4b5fd",
  "#facc15",
];

export type WinningTeamPosterPlayer = {
  displayName: string;
  photoURL?: string;
  goals?: number;
  assists?: number;
};

export type WinningTeamPosterAwardWinner = {
  displayName: string;
  photoURL?: string;
};

export type WinningTeamPosterAward = {
  title: string;
  winners: WinningTeamPosterAwardWinner[];
};

export type WinningTeamPosterInput = {
  title: string;
  dateLabel: string;
  teamNameA: string;
  teamNameB: string;
  scoreA: number;
  scoreB: number;
  winnerId: "a" | "b" | "draw";
  playersA: WinningTeamPosterPlayer[];
  playersB: WinningTeamPosterPlayer[];
  /** MVP first, then the other match awards. The poster draws the MVP in the middle. */
  awards?: WinningTeamPosterAward[];
};

type BurstSpec = {
  x: number;
  y: number;
  color: string;
  radius: number;
};

const BURSTS: BurstSpec[] = [
  { x: 130, y: 110, color: FIREWORK_COLORS[1], radius: 92 },
  { x: 950, y: 150, color: FIREWORK_COLORS[2], radius: 108 },
  { x: 70, y: 360, color: FIREWORK_COLORS[3], radius: 78 },
  { x: 1010, y: 390, color: FIREWORK_COLORS[4], radius: 86 },
  { x: 240, y: 58, color: FIREWORK_COLORS[5], radius: 64 },
  { x: 840, y: 64, color: FIREWORK_COLORS[0], radius: 70 },
  { x: 540, y: 48, color: FIREWORK_COLORS[2], radius: 58 },
  { x: 160, y: 980, color: FIREWORK_COLORS[3], radius: 62 },
  { x: 920, y: 990, color: FIREWORK_COLORS[1], radius: 70 },
];

export function getPosterFileName(teamName: string, outcome: "won" | "draw" = "won") {
  if (outcome === "draw") {
    return "ollyofc-draw.png";
  }

  const slug = teamName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return `ollyofc-${slug || "team"}-won.png`;
}

export function canSharePosterFile(file: File) {
  if (typeof navigator === "undefined" || typeof navigator.canShare !== "function") {
    return false;
  }

  try {
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function drawWinningTeamPoster(
  input: WinningTeamPosterInput,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = POSTER_SIZE;
  canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("Could not draw the result image.");
  }

  const players = [...input.playersA, ...input.playersB];
  const awardWinners = (input.awards ?? []).flatMap((award) => award.winners);
  const objectUrls: string[] = [];
  const photoByUrl = await loadPhotoMap(
    [...players, ...awardWinners].map((person) => person.photoURL),
    objectUrls,
  );
  const photos = players.map((player) => photoByUrl.get(player.photoURL?.trim() ?? "") ?? null);

  try {
    drawBackground(ctx);
    BURSTS.forEach((burst) => drawBurst(ctx, burst));
    drawCopy(ctx, input);
    const scoreBottom = drawScore(ctx, input);
    const awardsBottom = drawAwards(ctx, input.awards ?? [], photoByUrl, scoreBottom + 42);
    drawTeams(ctx, input, photos, awardsBottom == null ? scoreBottom + 28 : awardsBottom + 36);

    return await canvasToBlob(canvas);
  } finally {
    objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }
}

function drawBackground(ctx: CanvasRenderingContext2D) {
  const gradient = ctx.createLinearGradient(0, 0, 0, POSTER_SIZE);
  gradient.addColorStop(0, "#101d56");
  gradient.addColorStop(0.5, "#0c1433");
  gradient.addColorStop(1, "#070b16");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, POSTER_SIZE, POSTER_SIZE);

  const vignette = ctx.createRadialGradient(
    POSTER_SIZE / 2,
    POSTER_SIZE / 2,
    180,
    POSTER_SIZE / 2,
    POSTER_SIZE / 2,
    720,
  );
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, POSTER_SIZE, POSTER_SIZE);
}

function drawBurst(ctx: CanvasRenderingContext2D, burst: BurstSpec) {
  const sparks = 22;

  for (let index = 0; index < sparks; index += 1) {
    const angle = (index / sparks) * Math.PI * 2;
    const dist = burst.radius * (0.35 + (index % 5) * 0.13);
    const size = 2 + (index % 3);
    const x = burst.x + Math.cos(angle) * dist;
    const y = burst.y + Math.sin(angle) * dist;

    ctx.fillStyle = burst.color;
    ctx.globalAlpha = 0.42 + (index % 4) * 0.12;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.arc(
      burst.x + Math.cos(angle) * dist * 0.55,
      burst.y + Math.sin(angle) * dist * 0.55,
      size * 0.55,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(burst.x, burst.y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawCopy(ctx: CanvasRenderingContext2D, input: WinningTeamPosterInput) {
  const maxWidth = POSTER_SIZE - 128;
  const isDraw = input.winnerId === "draw";
  const headline = isDraw
    ? "DRAW"
    : input.winnerId === "a"
      ? input.teamNameA
      : input.teamNameB;
  const subline = isDraw ? `${input.teamNameA}  ·  ${input.teamNameB}` : "WON";

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#fbbf24";
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText("OLLYO FC", POSTER_SIZE / 2, 48);

  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.font = `500 26px ${FONT}`;
  const titleLines = wrapText(ctx, input.title, maxWidth).slice(0, 2);
  titleLines.forEach((line, index) => {
    ctx.fillText(line, POSTER_SIZE / 2, 90 + index * 32);
  });

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `500 22px ${FONT}`;
  ctx.fillText(input.dateLabel, POSTER_SIZE / 2, 90 + titleLines.length * 32 + 10);

  const teamTop = 90 + titleLines.length * 32 + 44;
  ctx.fillStyle = "#ffffff";
  const teamSize = fitText(ctx, headline, maxWidth, isDraw ? 72 : 56, 32, 800);
  ctx.font = `800 ${teamSize}px ${FONT}`;
  ctx.fillText(headline, POSTER_SIZE / 2, teamTop);

  ctx.fillStyle = "#fbbf24";
  const subSize = isDraw ? fitText(ctx, subline, maxWidth, 28, 16, 700) : 40;
  ctx.font = `${isDraw ? 700 : 800} ${subSize}px ${FONT}`;
  ctx.fillText(subline, POSTER_SIZE / 2, teamTop + teamSize + 8);
}

function drawScore(ctx: CanvasRenderingContext2D, input: WinningTeamPosterInput) {
  const y = 300;
  const radius = 56;
  const leftX = POSTER_SIZE / 2 - 210;
  const rightX = POSTER_SIZE / 2 + 210;

  const isDraw = input.winnerId === "draw";
  drawScoreCircle(ctx, leftX, y, radius, input.scoreA, isDraw || input.winnerId === "a");
  drawScoreCircle(ctx, rightX, y, radius, input.scoreB, isDraw || input.winnerId === "b");

  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.font = `700 36px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("–", POSTER_SIZE / 2, y);

  ctx.textBaseline = "top";
  ctx.fillStyle = isDraw || input.winnerId === "a" ? "#fbbf24" : "rgba(255,255,255,0.85)";
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(truncateText(ctx, input.teamNameA, 360), leftX, y + radius + 14);

  ctx.fillStyle = isDraw || input.winnerId === "b" ? "#fbbf24" : "rgba(255,255,255,0.85)";
  ctx.fillText(truncateText(ctx, input.teamNameB, 360), rightX, y + radius + 14);

  return y + radius + 14 + 24;
}

function drawScoreCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  value: number,
  winner: boolean,
) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = winner ? "rgba(251,191,36,0.16)" : "rgba(255,255,255,0.08)";
  ctx.fill();

  ctx.lineWidth = winner ? 8 : 4;
  ctx.strokeStyle = winner ? "#fbbf24" : "rgba(255,255,255,0.28)";
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 52px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(value), x, y + 2);
}

function getPlayerRowSizes(count: number, maxPerRow = 3) {
  if (count <= maxPerRow) {
    return [count];
  }

  const rows = Math.ceil(count / maxPerRow);
  const base = Math.floor(count / rows);
  const extra = count % rows;

  return Array.from({ length: rows }, (_, index) => base + (index < extra ? 1 : 0));
}

const AWARD_AVATAR = 80;
const AWARD_MVP_AVATAR = 80;
const AWARD_CELL_W = 132;
const AWARD_GAP_X = 28;

function isPosterMvpTitle(title: string) {
  return /^mvps?$/i.test(title.trim());
}

type AwardPortrait = {
  winner: WinningTeamPosterAwardWinner;
  title: string;
  name: string;
  titleLines: string[];
  isMvp: boolean;
};

function awardRowsPerLine() {
  return Math.max(1, Math.floor((POSTER_SIZE - 80 + AWARD_GAP_X) / (AWARD_CELL_W + AWARD_GAP_X)));
}

function chunkAwardPortraits<T>(items: T[], size: number) {
  const rows: T[][] = [];

  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }

  return rows;
}

function layoutAwardRows(items: AwardPortrait[]) {
  const mvps = items.filter((item) => item.isMvp);
  const others = items.filter((item) => !item.isMvp);
  const maxPerRow = awardRowsPerLine();

  if (!mvps.length) {
    return chunkAwardPortraits(others, maxPerRow);
  }

  const leftCount = Math.floor(others.length / 2);
  const ordered = [...others.slice(0, leftCount), ...mvps, ...others.slice(leftCount)];

  return chunkAwardPortraits(ordered, maxPerRow);
}

function awardRowLeftEdges(count: number) {
  const rowWidth = count * AWARD_CELL_W + (count - 1) * AWARD_GAP_X;
  const start = (POSTER_SIZE - rowWidth) / 2;
  const step = AWARD_CELL_W + AWARD_GAP_X;

  return Array.from({ length: count }, (_, index) => start + index * step);
}

function drawAwardRow(
  ctx: CanvasRenderingContext2D,
  row: AwardPortrait[],
  photoByUrl: Map<string, HTMLImageElement | null>,
  y: number,
) {
  const nameFont = `600 16px ${FONT}`;
  const titleFont = `700 15px ${FONT}`;
  const titleLines = Math.max(...row.map((item) => item.titleLines.length));
  const band = row.some((item) => item.isMvp) ? AWARD_MVP_AVATAR : AWARD_AVATAR;
  const leftEdges = awardRowLeftEdges(row.length);

  row.forEach((item, index) => {
    const size = item.isMvp ? AWARD_MVP_AVATAR : AWARD_AVATAR;
    const cx = leftEdges[index] + AWARD_CELL_W / 2;
    const cy = y + band - size / 2;
    const photo = photoByUrl.get(item.winner.photoURL?.trim() ?? "") ?? null;

    if (photo) {
      drawCircleImage(ctx, photo, cx, cy, size / 2 - 1);
    } else {
      drawInitialCircle(ctx, cx, cy, size / 2 - 1, item.winner.displayName);
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#ffffff";
    ctx.font = nameFont;
    ctx.fillText(item.name, cx, y + band + 8);
    ctx.fillStyle = "#fbbf24";
    ctx.font = titleFont;
    item.titleLines.forEach((line, lineIndex) => {
      ctx.fillText(line, cx, y + band + 28 + lineIndex * 18);
    });
  });

  return y + band + 8 + 20 + titleLines * 18 + 8;
}

function drawAwards(
  ctx: CanvasRenderingContext2D,
  awards: WinningTeamPosterAward[],
  photoByUrl: Map<string, HTMLImageElement | null>,
  top: number,
): number | null {
  const portraits = awards.flatMap((award) => {
    const title = award.title.trim();

    if (!title) {
      return [];
    }

    return award.winners
      .filter((winner) => winner.displayName.trim())
      .map((winner) => ({ winner, title }));
  });

  if (!portraits.length) {
    return null;
  }

  const nameFont = `600 16px ${FONT}`;
  const titleFont = `700 15px ${FONT}`;
  ctx.font = nameFont;

  const items = portraits.map((portrait) => {
    ctx.font = titleFont;
    const titleLines = wrapText(ctx, portrait.title, AWARD_CELL_W).slice(0, 2);
    ctx.font = nameFont;

    return {
      ...portrait,
      name: truncateText(ctx, portrait.winner.displayName.trim(), AWARD_CELL_W),
      titleLines,
      isMvp: isPosterMvpTitle(portrait.title),
    };
  });

  let y = top;

  for (const row of layoutAwardRows(items)) {
    y = drawAwardRow(ctx, row, photoByUrl, y);
  }

  return y;
}

function drawTeams(
  ctx: CanvasRenderingContext2D,
  input: WinningTeamPosterInput,
  photos: Array<HTMLImageElement | null>,
  startY: number,
) {
  const pad = 36;
  const gap = 24;
  const colWidth = (POSTER_SIZE - pad * 2 - gap) / 2;
  const leftX = pad;
  const rightX = pad + colWidth + gap;
  const maxRows = Math.max(
    getPlayerRowSizes(input.playersA.length).length,
    getPlayerRowSizes(input.playersB.length).length,
    1,
  );
  const nameH = 28;
  const rowGap = 8;
  let avatar = 92;
  let rowH = avatar + nameH + rowGap;

  if (startY + maxRows * rowH > POSTER_SIZE - 36) {
    const fitted = Math.floor((POSTER_SIZE - 36 - startY) / maxRows) - nameH - rowGap;
    avatar = Math.max(68, Math.min(92, fitted));
    rowH = avatar + nameH + rowGap;
  }

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(POSTER_SIZE / 2, startY - 16);
  ctx.lineTo(POSTER_SIZE / 2, POSTER_SIZE - 40);
  ctx.stroke();

  drawTeamPlayers(
    ctx,
    input.playersA,
    photos.slice(0, input.playersA.length),
    leftX,
    colWidth,
    startY,
    avatar,
    rowH,
  );
  drawTeamPlayers(
    ctx,
    input.playersB,
    photos.slice(input.playersA.length),
    rightX,
    colWidth,
    startY,
    avatar,
    rowH,
  );
}

function drawTeamPlayers(
  ctx: CanvasRenderingContext2D,
  players: WinningTeamPosterPlayer[],
  photos: Array<HTMLImageElement | null>,
  left: number,
  width: number,
  startY: number,
  maxAvatar: number,
  rowH: number,
) {
  if (!players.length) {
    return;
  }

  const rowSizes = getPlayerRowSizes(players.length);
  const maxCols = Math.max(...rowSizes);
  const gapX = 36;
  const avatar = Math.min(
    maxAvatar,
    Math.floor((width - gapX * (maxCols - 1)) / maxCols),
  );

  let index = 0;

  rowSizes.forEach((rowCount, row) => {
    const rowWidth = rowCount * avatar + (rowCount - 1) * gapX;
    const startX = left + (width - rowWidth) / 2 + avatar / 2;
    const y = startY + row * rowH + avatar / 2;

    for (let col = 0; col < rowCount; col += 1) {
      const player = players[index];
      const photo = photos[index];
      const x = startX + col * (avatar + gapX);

      if (photo) {
        drawCircleImage(ctx, photo, x, y, avatar / 2 - 2);
      } else {
        drawInitialCircle(ctx, x, y, avatar / 2 - 2, player.displayName);
      }

      drawPlayerStatPills(
        ctx,
        x,
        y,
        avatar / 2 - 2,
        player.goals ?? 0,
        player.assists ?? 0,
        gapX,
      );

      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = `600 16px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(
        truncateText(ctx, player.displayName, avatar + 8),
        x,
        y + avatar / 2 + 8,
      );

      index += 1;
    }
  });
}

type StatPillMetrics = {
  fontSize: number;
  height: number;
  icon: number;
  padX: number;
  gap: number;
  width: number;
};

function measureStatPill(
  ctx: CanvasRenderingContext2D,
  fontSize: number,
  count: number,
): StatPillMetrics {
  const height = Math.round(fontSize * 1.45);
  const icon = Math.round(fontSize * 0.95);
  const padX = Math.round(fontSize * 0.4);
  const gap = Math.max(2, Math.round(fontSize * 0.16));
  ctx.font = `800 ${fontSize}px ${FONT}`;
  const textWidth = ctx.measureText(String(count)).width;

  return {
    fontSize,
    height,
    icon,
    padX,
    gap,
    width: padX + icon + gap + textWidth + padX,
  };
}

function drawPlayerStatPills(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  goals: number,
  assists: number,
  gapX: number,
) {
  const showAssists = assists >= 1;
  const showGoals = goals >= 1;

  if (!showAssists && !showGoals) {
    return;
  }

  let fontSize = Math.round(Math.min(18, Math.max(13, radius * 0.4)));
  let assistBox = showAssists ? measureStatPill(ctx, fontSize, assists) : null;
  let goalBox = showGoals ? measureStatPill(ctx, fontSize, goals) : null;
  const indicatorGap = Math.max(14, Math.round(radius * 0.32));
  const maxSpan = radius * 2 + 4 + gapX - 12;

  while (
    assistBox &&
    goalBox &&
    assistBox.width + goalBox.width + indicatorGap > maxSpan &&
    fontSize > 11
  ) {
    fontSize -= 1;
    assistBox = measureStatPill(ctx, fontSize, assists);
    goalBox = measureStatPill(ctx, fontSize, goals);
  }

  const height = assistBox?.height ?? goalBox?.height;

  if (height == null) {
    return;
  }

  const centerY = y + radius - height * 0.42;

  if (assistBox && goalBox) {
    const total = assistBox.width + indicatorGap + goalBox.width;
    const left = x - total / 2;
    drawStatPill(ctx, "assist", assists, assistBox, left, centerY);
    drawStatPill(ctx, "goal", goals, goalBox, left + assistBox.width + indicatorGap, centerY);
    return;
  }

  if (assistBox) {
    drawStatPill(ctx, "assist", assists, assistBox, x - radius, centerY);
  }

  if (goalBox) {
    drawStatPill(ctx, "goal", goals, goalBox, x + radius - goalBox.width, centerY);
  }
}

function drawStatPill(
  ctx: CanvasRenderingContext2D,
  kind: "goal" | "assist",
  count: number,
  box: StatPillMetrics,
  left: number,
  centerY: number,
) {
  const top = centerY - box.height / 2;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1;
  traceRoundRect(ctx, left, top, box.width, box.height, box.height / 2);
  ctx.fillStyle = "#16a34a";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.stroke();

  const iconX = left + box.padX;
  const iconY = top + (box.height - box.icon) / 2;

  if (kind === "assist") {
    drawBootIcon(ctx, iconX, iconY, box.icon);
  } else {
    drawFootballIcon(ctx, iconX, iconY, box.icon);
  }

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${box.fontSize}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(String(count), iconX + box.icon + box.gap, centerY + 0.5);
  ctx.restore();
}

function traceRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawFootballIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
) {
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.34;

  ctx.save();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(1.2, size * 0.09);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const inner = r * 0.4;
  ctx.beginPath();

  for (let index = 0; index < 5; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 5;
    const px = cx + Math.cos(angle) * inner;
    const py = cy + Math.sin(angle) * inner;

    if (index === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }

  ctx.closePath();
  ctx.stroke();

  for (let index = 0; index < 5; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
    ctx.lineTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBootIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const scale = size / 36;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(2, 4);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.7 / scale;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(3, 19.5);
  ctx.lineTo(3, 12);
  ctx.quadraticCurveTo(3, 8, 8, 8);
  ctx.lineTo(12, 8);
  ctx.lineTo(14, 12);
  ctx.lineTo(21, 13.2);
  ctx.quadraticCurveTo(32, 14.6, 32, 18.6);
  ctx.lineTo(32, 19.6);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();

  for (const studX of [7, 15, 24]) {
    ctx.moveTo(studX, 19.8);
    ctx.lineTo(studX, 23.4);
  }

  ctx.stroke();
  ctx.restore();
}

function drawCircleImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  radius: number,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  const size = radius * 2;
  const scale = Math.max(size / image.width, size / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  ctx.restore();

  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

function drawInitialCircle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  name: string,
) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#1e2a55";
  ctx.fill();
  ctx.strokeStyle = "rgba(251,191,36,0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = "#fff7ed";
  ctx.font = `700 ${Math.round(radius * 0.9)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(getInitials(name), x, y + 1);
}

function getInitials(name: string) {
  return (name.trim().charAt(0) || "?").toUpperCase();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
  weight: number,
) {
  let size = maxSize;
  ctx.font = `${weight} ${size}px ${FONT}`;

  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${FONT}`;
  }

  return size;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;

    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
      continue;
    }

    if (current) {
      lines.push(current);
    }

    current = word;
  }

  if (current) {
    lines.push(current);
  }

  return lines.length ? lines : [text];
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }

  let truncated = text;

  while (truncated.length && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }

  return `${truncated}…`;
}

async function loadPhotoMap(urls: Array<string | undefined>, objectUrls: string[]) {
  const unique = [...new Set(urls.map((url) => url?.trim() ?? "").filter(Boolean))];
  const entries = await Promise.all(
    unique.map(async (url) => {
      const loaded = await loadSafeImage(url);

      if (loaded?.objectUrl) {
        objectUrls.push(loaded.objectUrl);
      }

      return [url, loaded?.image ?? null] as const;
    }),
  );

  return new Map(entries);
}

async function loadSafeImage(
  url: string,
): Promise<{ image: HTMLImageElement; objectUrl?: string } | null> {
  const objectUrl = await urlToObjectUrl(url);

  if (!objectUrl) {
    return null;
  }

  try {
    return { image: await decodeImage(objectUrl), objectUrl };
  } catch {
    URL.revokeObjectURL(objectUrl);
    return null;
  }
}

async function urlToObjectUrl(url: string) {
  try {
    const response = await fetch(`/api/image?url=${encodeURIComponent(url)}`, {
      cache: "reload",
    });

    if (!response.ok) {
      return null;
    }

    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  }
}

function decodeImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }

      reject(new Error("Could not create the result image."));
    }, "image/png");
  });
}

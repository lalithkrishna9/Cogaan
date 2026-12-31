import ExcelJS from "exceljs";
import { EventParticipant, Game, ScoreAttempt, VolunteerActivityItem } from "@/types/database";
import { sanitizeExcelString } from "@/lib/utils";
import { calculateBestScoresPerGame } from "./scoring-service";

/**
 * Creates and formats an ExcelJS Workbook with consistent styling
 */
function createBaseWorkbook(sheetName: string): { workbook: ExcelJS.Workbook; worksheet: ExcelJS.Worksheet } {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "COGAAN Events";
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  return { workbook, worksheet };
}

/**
 * Applies header styling and auto-fits column widths
 */
function styleWorksheet(worksheet: ExcelJS.Worksheet) {
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF181D2D" },
  };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 28;

  worksheet.columns.forEach((col) => {
    let maxLen = 12;
    if (col && col.eachCell) {
      col.eachCell({ includeEmpty: false }, (cell) => {
        const cellValue = cell.value ? String(cell.value) : "";
        if (cellValue.length > maxLen) {
          maxLen = cellValue.length;
        }
      });
    }
    col.width = Math.min(Math.max(maxLen + 4, 14), 45);
  });
}

/**
 * 1. PLAYER-WISE GAME POINTS REPORT (Matrix Export)
 */
export async function generatePlayerWisePointsReport(
  players: EventParticipant[],
  games: Game[],
  acceptedAttempts: ScoreAttempt[]
): Promise<Buffer> {
  const { workbook, worksheet } = createBaseWorkbook("Player Points Report");

  const sortedGames = [...games].sort((a, b) => a.name.localeCompare(b.name));
  const columns: Partial<ExcelJS.Column>[] = [
    { header: "University Roll Number", key: "roll_number" },
    { header: "Player Name", key: "full_name" },
    { header: "Player Email ID", key: "email" },
    { header: "Player Phone Number", key: "mobile" },
    ...sortedGames.map((game) => ({
      header: game.name,
      key: `game_${game.id}`,
    })),
    { header: "Total Points", key: "total_points" },
  ];

  worksheet.columns = columns;

  const attemptsByPlayer = new Map<string, ScoreAttempt[]>();
  for (const att of acceptedAttempts) {
    if (!attemptsByPlayer.has(att.player_id)) {
      attemptsByPlayer.set(att.player_id, []);
    }
    attemptsByPlayer.get(att.player_id)!.push(att);
  }

  for (const player of players) {
    const playerAttempts = attemptsByPlayer.get(player.id) || [];
    const bestByGame = calculateBestScoresPerGame(playerAttempts);

    const rowData: Record<string, any> = {
      roll_number: sanitizeExcelString(player.university_roll_number),
      full_name: sanitizeExcelString(player.full_name),
      email: sanitizeExcelString(player.university_email),
      mobile: sanitizeExcelString(player.mobile_number),
    };

    let totalPoints = 0;
    for (const game of sortedGames) {
      const best = bestByGame.get(game.id);
      const points = best ? best.awarded_points : 0;
      rowData[`game_${game.id}`] = points;
      totalPoints += points;
    }

    rowData.total_points = totalPoints;

    const row = worksheet.addRow(rowData);
    row.getCell("roll_number").numFmt = "@";
    row.getCell("mobile").numFmt = "@";
    row.alignment = { vertical: "middle" };
  }

  if (players.length > 0) {
    worksheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: players.length + 1, column: columns.length },
    };
  }

  styleWorksheet(worksheet);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * 2. FULL SCORE HISTORY EXPORT
 */
export async function generateScoreHistoryExport(attempts: ScoreAttempt[]): Promise<Buffer> {
  const { workbook, worksheet } = createBaseWorkbook("Score History");

  worksheet.columns = [
    { header: "Attempt ID", key: "id" },
    { header: "Timestamp (UTC)", key: "created_at" },
    { header: "Roll Number", key: "roll_number" },
    { header: "Player Name", key: "player_name" },
    { header: "Game Name", key: "game_name" },
    { header: "Scoring Method", key: "method" },
    { header: "Raw Score", key: "raw_score" },
    { header: "Awarded Points", key: "points" },
    { header: "Volunteer Name", key: "volunteer_name" },
    { header: "Volunteer Code", key: "volunteer_code" },
    { header: "Rule Version", key: "rule_version" },
    { header: "Status", key: "status" },
  ];

  for (const att of attempts) {
    const row = worksheet.addRow({
      id: att.id,
      created_at: new Date(att.created_at).toISOString(),
      roll_number: sanitizeExcelString(att.player?.university_roll_number || ""),
      player_name: sanitizeExcelString(att.player?.full_name || ""),
      game_name: sanitizeExcelString(att.game?.name || ""),
      method: att.scoring_method,
      raw_score: att.raw_score !== null ? att.raw_score : "N/A (Direct)",
      points: att.awarded_points,
      volunteer_name: sanitizeExcelString(att.volunteer?.display_name || "Unknown Volunteer"),
      volunteer_code: sanitizeExcelString(att.volunteer?.volunteer_code || "N/A"),
      rule_version: att.rule_version || "Manual",
      status: att.status,
    });
    row.getCell("roll_number").numFmt = "@";
  }

  styleWorksheet(worksheet);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * 3. PLAYER REGISTRATIONS EXPORT
 */
export async function generatePlayersExport(players: EventParticipant[]): Promise<Buffer> {
  const { workbook, worksheet } = createBaseWorkbook("Player Registrations");

  worksheet.columns = [
    { header: "University Roll Number", key: "roll_number" },
    { header: "Player Name", key: "full_name" },
    { header: "University Email", key: "email" },
    { header: "Mobile Number", key: "mobile" },
    { header: "Discovery Source", key: "source" },
    { header: "Status", key: "status" },
    { header: "Registered At", key: "created_at" },
  ];

  for (const p of players) {
    const row = worksheet.addRow({
      roll_number: sanitizeExcelString(p.university_roll_number),
      full_name: sanitizeExcelString(p.full_name),
      email: sanitizeExcelString(p.university_email),
      mobile: sanitizeExcelString(p.mobile_number),
      source: sanitizeExcelString(p.discovery_source),
      status: p.is_active ? "Active" : "Deactivated",
      created_at: new Date(p.registered_at || p.created_at).toISOString(),
    });
    row.getCell("roll_number").numFmt = "@";
    row.getCell("mobile").numFmt = "@";
  }

  styleWorksheet(worksheet);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * 4. OFFICIAL LEADERBOARD EXPORT
 */
export async function generateLeaderboardExport(
  leaderboardData: Array<{
    rank: number;
    full_name: string;
    university_roll_number: string;
    total_points: number;
    games_played: number;
  }>
): Promise<Buffer> {
  const { workbook, worksheet } = createBaseWorkbook("Official Leaderboard");

  worksheet.columns = [
    { header: "Rank", key: "rank" },
    { header: "University Roll Number", key: "roll_number" },
    { header: "Player Name", key: "full_name" },
    { header: "Total Points", key: "total_points" },
    { header: "Games Played", key: "games_played" },
  ];

  for (const entry of leaderboardData) {
    const row = worksheet.addRow({
      rank: entry.rank,
      roll_number: sanitizeExcelString(entry.university_roll_number),
      full_name: sanitizeExcelString(entry.full_name),
      total_points: entry.total_points,
      games_played: entry.games_played,
    });
    row.getCell("roll_number").numFmt = "@";
  }

  styleWorksheet(worksheet);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/**
 * 5. VOLUNTEER ACTIVITY & CORRECTION AUDIT EXPORT
 */
export async function generateVolunteerActivityExport(
  activities: VolunteerActivityItem[]
): Promise<Buffer> {
  const { workbook, worksheet } = createBaseWorkbook("Volunteer Activity");

  worksheet.columns = [
    { header: "Timestamp (UTC)", key: "timestamp" },
    { header: "Volunteer Name", key: "volunteer_name" },
    { header: "Volunteer Code", key: "volunteer_code" },
    { header: "Roll Number", key: "player_roll_number" },
    { header: "Player Name", key: "player_name" },
    { header: "Game", key: "game_name" },
    { header: "Action", key: "action" },
    { header: "Score Change", key: "score_change" },
    { header: "Points Change", key: "points_change" },
    { header: "Status", key: "status" },
    { header: "Correction Details", key: "correction_details" },
  ];

  for (const act of activities) {
    const row = worksheet.addRow({
      timestamp: new Date(act.timestamp).toISOString(),
      volunteer_name: sanitizeExcelString(act.volunteer_name),
      volunteer_code: sanitizeExcelString(act.volunteer_code),
      player_roll_number: sanitizeExcelString(act.player_roll_number),
      player_name: sanitizeExcelString(act.player_name),
      game_name: sanitizeExcelString(act.game_name),
      action: sanitizeExcelString(act.action),
      score_change: sanitizeExcelString(act.score_change),
      points_change: sanitizeExcelString(act.points_change),
      status: sanitizeExcelString(act.status),
      correction_details: sanitizeExcelString(act.correction_details || ""),
    });
    row.getCell("player_roll_number").numFmt = "@";
  }

  styleWorksheet(worksheet);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

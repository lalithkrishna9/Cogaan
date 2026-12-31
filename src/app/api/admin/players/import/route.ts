import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { resolveEventIdFromRequest } from "@/lib/events/resolve";
import { createAdminClient } from "@/lib/supabase/server";
import { playerSchema } from "@/lib/validation/schemas";
import { normalizeRollNumber } from "@/lib/utils";
import { DataStore } from "@/services/data-store";
import { Player } from "@/types/database";

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB

function normalizeHeader(value: string): string {
  return value.toLowerCase().trim().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function getCellString(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v).trim();
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text.trim();
    if ("result" in v && v.result !== undefined && v.result !== null) return String(v.result).trim();
    if ("richText" in v && Array.isArray(v.richText)) {
      return v.richText.map((part) => part.text || "").join("").trim();
    }
  }
  return "";
}

function matchColumn(header: string): "roll" | "name" | "email" | "phone" | "source" | null {
  const h = normalizeHeader(header);
  if (["university roll number", "roll number", "roll no", "rollno", "roll"].includes(h)) return "roll";
  if (["full name", "player name", "name", "student name"].includes(h)) return "name";
  if (["university email", "player email id", "email address", "email id", "email"].includes(h)) return "email";
  if (["mobile number", "player phone number", "phone number", "mobile", "phone", "contact"].includes(h))
    return "phone";
  if (["discovery source", "source", "where did you hear about us", "discovery"].includes(h)) return "source";
  return null;
}

export async function POST(req: NextRequest) {
  const auth = requireAdmin(req);
  if (auth.error) return auth.error;

  try {
    const formData = await req.formData();
    const resolved = await resolveEventIdFromRequest(req, {
      event_id: String(formData.get("event_id") || formData.get("eventId") || ""),
      eventSlug: String(formData.get("eventSlug") || formData.get("slug") || ""),
    });
    if (resolved.error) return resolved.error;

    const event = await DataStore.getEventById(resolved.eventId);
    if (!event) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Please upload an Excel (.xlsx) file." }, { status: 400 });
    }
    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: "Excel file must be 5 MB or smaller." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return NextResponse.json({ error: "Only .xlsx Excel files are supported." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);

    const worksheet = workbook.worksheets[0];
    if (!worksheet) {
      return NextResponse.json({ error: "Excel workbook contains no worksheets." }, { status: 400 });
    }

    // Map header row
    const colMap: Partial<Record<"roll" | "name" | "email" | "phone" | "source", number>> = {};
    const headerRow = worksheet.getRow(1);
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const mapped = matchColumn(getCellString(cell));
      if (mapped && !colMap[mapped]) {
        colMap[mapped] = colNumber;
      }
    });

    if (!colMap.roll || !colMap.name) {
      return NextResponse.json(
        {
          error:
            "Excel file must include header columns for Roll Number and Full Name (plus optional Email, Phone, Discovery Source).",
        },
        { status: 400 }
      );
    }

    const supa = createAdminClient();
    const summary = {
      totalRows: 0,
      added: 0,
      reused: 0,
      filledEmpty: 0,
      alreadyActive: 0,
      deactivated: [] as Array<{ row: number; roll: string; name: string }>,
      differences: [] as Array<{
        row: number;
        roll: string;
        field: string;
        existing: string;
        incoming: string;
      }>,
      errors: [] as Array<{ row: number; roll: string; message: string }>,
    };

    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
      const row = worksheet.getRow(rowNumber);
      const rawRoll = colMap.roll ? getCellString(row.getCell(colMap.roll)) : "";
      const rawName = colMap.name ? getCellString(row.getCell(colMap.name)) : "";
      const rawEmail = colMap.email ? getCellString(row.getCell(colMap.email)) : "";
      const rawPhone = colMap.phone ? getCellString(row.getCell(colMap.phone)) : "";
      const rawSource = colMap.source ? getCellString(row.getCell(colMap.source)) : "";

      if (!rawRoll && !rawName && !rawEmail && !rawPhone && !rawSource) {
        continue; // Skip blank rows
      }

      summary.totalRows += 1;
      const normalizedRoll = normalizeRollNumber(rawRoll);

      if (normalizedRoll.length < 2) {
        summary.errors.push({
          row: rowNumber,
          roll: rawRoll || "(empty)",
          message: "Roll number must be at least 2 characters.",
        });
        continue;
      }

      const { data: existingPlayer, error: findErr } = await supa
        .from("players")
        .select("*")
        .eq("university_roll_number", normalizedRoll)
        .maybeSingle();

      if (findErr) {
        summary.errors.push({ row: rowNumber, roll: normalizedRoll, message: findErr.message });
        continue;
      }

      if (existingPlayer) {
        const p = existingPlayer as Player;
        const fillUpdates: Partial<Player> = {};

        // Never overwrite non-empty existing fields — only fill empty ones, and report differences
        if (rawName && rawName !== p.full_name) {
          summary.differences.push({
            row: rowNumber,
            roll: normalizedRoll,
            field: "Full Name",
            existing: p.full_name,
            incoming: rawName,
          });
        }

        if (rawEmail) {
          if (!p.university_email) {
            fillUpdates.university_email = rawEmail.toLowerCase();
          } else if (rawEmail.toLowerCase() !== p.university_email.toLowerCase()) {
            summary.differences.push({
              row: rowNumber,
              roll: normalizedRoll,
              field: "Email",
              existing: p.university_email,
              incoming: rawEmail,
            });
          }
        }

        if (rawPhone) {
          if (!p.mobile_number) {
            fillUpdates.mobile_number = rawPhone;
          } else if (rawPhone !== p.mobile_number) {
            summary.differences.push({
              row: rowNumber,
              roll: normalizedRoll,
              field: "Phone",
              existing: p.mobile_number,
              incoming: rawPhone,
            });
          }
        }

        if (rawSource) {
          if (!p.discovery_source) {
            fillUpdates.discovery_source = rawSource;
          } else if (rawSource !== p.discovery_source) {
            summary.differences.push({
              row: rowNumber,
              roll: normalizedRoll,
              field: "Discovery Source",
              existing: p.discovery_source,
              incoming: rawSource,
            });
          }
        }

        if (Object.keys(fillUpdates).length > 0) {
          const { error: fillErr } = await supa.from("players").update(fillUpdates).eq("id", p.id);
          if (fillErr) {
            summary.errors.push({ row: rowNumber, roll: normalizedRoll, message: fillErr.message });
            continue;
          }
          summary.filledEmpty += 1;
        }

        // Check event registration status
        const { data: membership, error: memErr } = await supa
          .from("event_players")
          .select("is_active")
          .eq("event_id", event.id)
          .eq("player_id", p.id)
          .maybeSingle();

        if (memErr) {
          summary.errors.push({ row: rowNumber, roll: normalizedRoll, message: memErr.message });
          continue;
        }

        if (membership) {
          if (!membership.is_active) {
            // Never silently reactivate deactivated players
            summary.deactivated.push({
              row: rowNumber,
              roll: normalizedRoll,
              name: p.full_name,
            });
          } else {
            summary.alreadyActive += 1;
          }
        } else {
          const { error: linkErr } = await supa.from("event_players").insert({
            event_id: event.id,
            player_id: p.id,
            is_active: true,
          });
          if (linkErr) {
            summary.errors.push({ row: rowNumber, roll: normalizedRoll, message: linkErr.message });
            continue;
          }
          summary.reused += 1;
        }
      } else {
        // New player: apply full existing validation (discovery_source optional)
        const parsed = playerSchema.safeParse({
          full_name: rawName,
          university_roll_number: rawRoll,
          university_email: rawEmail,
          mobile_number: rawPhone,
          discovery_source: rawSource,
          is_active: true,
        });

        if (!parsed.success) {
          const firstIssue = parsed.error.issues[0]?.message || "Validation failed";
          summary.errors.push({ row: rowNumber, roll: normalizedRoll, message: firstIssue });
          continue;
        }

        try {
          await DataStore.createPlayer(event.id, parsed.data);
          summary.added += 1;
        } catch (err: unknown) {
          summary.errors.push({
            row: rowNumber,
            roll: normalizedRoll,
            message: err instanceof Error ? err.message : "Failed to create player",
          });
        }
      }
    }

    return NextResponse.json({ success: true, summary });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to import Excel file";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

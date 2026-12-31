const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

async function generateSQL() {
  const filePath = 'C:\\Users\\Tanuj\\Downloads\\🎮 COGAAN RETRO 2.0 - Guests - 2026-10-11-09-12-54.xlsx';
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];

  const headers = [];
  worksheet.getRow(1).eachCell((cell, col) => {
    headers[col] = cell.value ? String(cell.value).trim() : '';
  });

  const guests = [];
  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    let name = '';
    let email = '';
    let phone = '';

    headers.forEach((h, col) => {
      const val = row.getCell(col).value;
      const strVal = val ? (typeof val === 'object' && val.text ? val.text : String(val)).trim() : '';
      if (h === 'name') name = strVal;
      if (h === 'email') email = strVal;
      if (h === 'phone_number') phone = strVal;
    });

    if (!name && !email) continue;

    // Roll number is the string before the '@' symbol
    const emailClean = email.trim();
    const rollRaw = emailClean.includes('@') ? emailClean.split('@')[0].trim() : emailClean;
    const rollNormalized = rollRaw.toUpperCase();

    guests.push({
      fullName: name.trim(),
      rollNumber: rollNormalized,
      email: emailClean.toLowerCase(),
      phone: phone.trim(),
      discoverySource: 'Other',
      isActive: true,
    });
  }

  console.log(`Generated records: ${guests.length}`);

  let sql = `-- ==============================================================================
-- RETRO REBOOT 2.0 (COGAAN) - GUEST PLAYERS INSERTION
-- Source: 🎮 COGAAN RETRO 2.0 - Guests - 2026-10-11-09-12-54.xlsx
-- Total Records: ${guests.length}
-- Target Table: public.players
-- Description: Inserts guest participants into Supabase Postgres database.
--   - university_roll_number: string before '@' of email (uppercase normalized)
--   - full_name: guest full name
--   - discovery_source: 'Other'
--   - is_active: true
--   - mobile_number: '' (empty string, satisfies NOT NULL constraint)
-- ==============================================================================

BEGIN;

INSERT INTO public.players (
    full_name,
    university_roll_number,
    university_email,
    mobile_number,
    discovery_source,
    is_active
)
VALUES
`;

  const valuesRows = guests.map((g, index) => {
    const escapedName = g.fullName.replace(/'/g, "''");
    const escapedRoll = g.rollNumber.replace(/'/g, "''");
    const escapedEmail = g.email.replace(/'/g, "''");
    const escapedPhone = g.phone.replace(/'/g, "''");
    const escapedSource = g.discoverySource.replace(/'/g, "''");
    const comma = index === guests.length - 1 ? '' : ',';
    return `    ('${escapedName}', '${escapedRoll}', '${escapedEmail}', '${escapedPhone}', '${escapedSource}', true)${comma}`;
  });

  sql += valuesRows.join('\n');
  sql += `
ON CONFLICT (university_roll_number) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    university_email = EXCLUDED.university_email,
    discovery_source = EXCLUDED.discovery_source,
    updated_at = timezone('utc'::text, now());

COMMIT;
`;

  const outPath = path.join(__dirname, '..', 'supabase', 'insert_guests.sql');
  fs.writeFileSync(outPath, sql, 'utf8');
  console.log('Saved SQL script to:', outPath);
}

generateSQL().catch(console.error);

const ExcelJS = require('exceljs');

async function listAll() {
  const filePath = 'C:\\Users\\Tanuj\\Downloads\\🎮 COGAAN RETRO 2.0 - Guests - 2026-10-11-09-12-54.xlsx';
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];

  const headers = [];
  worksheet.getRow(1).eachCell((cell, col) => {
    headers[col] = cell.value ? String(cell.value).trim() : '';
  });

  const list = [];
  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    let name = '';
    let email = '';
    headers.forEach((h, col) => {
      const val = row.getCell(col).value;
      const strVal = val ? (typeof val === 'object' && val.text ? val.text : String(val)).trim() : '';
      if (h === 'name') name = strVal;
      if (h === 'email') email = strVal;
    });
    if (!name && !email) continue;
    const rollRaw = email.split('@')[0].trim();
    const rollUpper = rollRaw.toUpperCase();
    list.push({ row: r, name, email, rollRaw, rollUpper });
  }

  console.log('Total:', list.length);
  list.forEach((item, idx) => {
    console.log(`${idx + 1}. [${item.rollUpper}] ${item.name} (${item.email})`);
  });
}

listAll().catch(console.error);

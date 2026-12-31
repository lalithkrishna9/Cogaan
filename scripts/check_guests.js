const ExcelJS = require('exceljs');
const fs = require('fs');

async function check() {
  const filePath = 'C:\\Users\\Tanuj\\Downloads\\🎮 COGAAN RETRO 2.0 - Guests - 2026-10-11-09-12-54.xlsx';
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];

  const headers = [];
  worksheet.getRow(1).eachCell((cell, col) => {
    headers[col] = cell.value ? String(cell.value).trim() : '';
  });

  const guests = [];
  const rollCounts = new Map();

  for (let r = 2; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);
    // Find column values
    let name = '';
    let email = '';
    let phone = '';
    let approval = '';

    headers.forEach((h, col) => {
      const val = row.getCell(col).value;
      const strVal = val ? (typeof val === 'object' && val.text ? val.text : String(val)).trim() : '';
      if (h === 'name') name = strVal;
      if (h === 'email') email = strVal;
      if (h === 'phone_number') phone = strVal;
      if (h === 'approval_status') approval = strVal;
    });

    if (!name && !email) continue;

    // Roll number is string before '@' of email
    let rollNo = '';
    if (email && email.includes('@')) {
      rollNo = email.split('@')[0].trim().toUpperCase();
    } else if (email) {
      rollNo = email.trim().toUpperCase();
    }

    const item = {
      row: r,
      name,
      email,
      phone,
      approval,
      rollNo,
    };
    guests.push(item);

    if (rollNo) {
      rollCounts.set(rollNo, (rollCounts.get(rollNo) || 0) + 1);
    }
  }

  console.log(`Total parsed valid guests: ${guests.length}`);
  
  const duplicates = [];
  for (const [roll, count] of rollCounts.entries()) {
    if (count > 1) {
      duplicates.push({ roll, count });
    }
  }
  console.log('Duplicate roll numbers:', duplicates);

  const missingEmail = guests.filter(g => !g.email);
  console.log('Missing email:', missingEmail.length);

  const missingName = guests.filter(g => !g.name);
  console.log('Missing name:', missingName.length);

  const missingPhone = guests.filter(g => !g.phone);
  console.log('Missing phone:', missingPhone.length);

  console.log('\nFirst 5:');
  console.log(guests.slice(0, 5));
  console.log('\nLast 5:');
  console.log(guests.slice(-5));
}

check().catch(console.error);

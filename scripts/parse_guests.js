const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');

async function main() {
  const filePath = 'C:\\Users\\Tanuj\\Downloads\\🎮 COGAAN RETRO 2.0 - Guests - 2026-10-11-09-12-54.xlsx';
  
  if (!fs.existsSync(filePath)) {
    console.error('File not found:', filePath);
    process.exit(1);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  
  console.log('Worksheets found:', workbook.worksheets.map(w => w.name));
  
  const worksheet = workbook.worksheets[0];
  console.log(`Sheet "${worksheet.name}" has ${worksheet.rowCount} rows and ${worksheet.columnCount} columns.`);
  
  const headers = [];
  const headerRow = worksheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    headers[colNumber] = cell.value ? String(cell.value).trim() : '';
  });
  console.log('Headers:', JSON.stringify(headers));

  const sampleRows = [];
  for (let r = 2; r <= Math.min(10, worksheet.rowCount); r++) {
    const row = worksheet.getRow(r);
    const rowData = {};
    row.eachCell((cell, colNumber) => {
      const header = headers[colNumber] || `Col_${colNumber}`;
      rowData[header] = cell.value;
    });
    sampleRows.push(rowData);
  }
  console.log('Sample rows:', JSON.stringify(sampleRows, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

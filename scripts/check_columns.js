const ExcelJS = require('exceljs');

async function checkOtherCols() {
  const filePath = 'C:\\Users\\Tanuj\\Downloads\\🎮 COGAAN RETRO 2.0 - Guests - 2026-10-11-09-12-54.xlsx';
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];

  const headers = [];
  worksheet.getRow(1).eachCell((cell, col) => {
    headers[col] = cell.value ? String(cell.value).trim() : '';
  });

  console.log('Columns with any non-empty value:');
  for (let c = 1; c <= worksheet.columnCount; c++) {
    let count = 0;
    for (let r = 2; r <= worksheet.rowCount; r++) {
      const val = worksheet.getRow(r).getCell(c).value;
      if (val !== null && val !== undefined && val !== '') count++;
    }
    if (count > 0) {
      console.log(`Col ${c} [${headers[c]}]: ${count} rows`);
    }
  }
}

checkOtherCols().catch(console.error);

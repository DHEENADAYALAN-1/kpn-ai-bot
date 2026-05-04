const ExcelJS = require('exceljs');

async function generateExcel(data, fileName, res) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Report');

  if (data.length > 0) {
    worksheet.columns = Object.keys(data[0]).map(key => ({
      header: key,
      key: key,
      width: Math.max(key.length + 5, 18)
    }));

    worksheet.getRow(1).font = { bold: true };

    data.forEach(row => {
      worksheet.addRow(row);
    });
  }

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename=${fileName}`
  );

  await workbook.xlsx.write(res);
  res.end();
}

module.exports = generateExcel;
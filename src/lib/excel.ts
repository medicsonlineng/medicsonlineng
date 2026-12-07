import ExcelJS from "exceljs";

export async function buildExportBuffer(opts: {
  sheetName: string;
  columns: Array<{ key: string; header: string }>;
  rows: Array<Record<string, unknown>>;
  format: "xlsx" | "csv";
}): Promise<{ buffer: Buffer; contentType: string; extension: string }> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(opts.sheetName || "Export");
  ws.columns = opts.columns.map((c) => ({ header: c.header, key: c.key, width: 22 }));
  for (const row of opts.rows) {
    ws.addRow(row);
  }
  ws.getRow(1).font = { bold: true };

  if (opts.format === "csv") {
    const csvBuf = await wb.csv.writeBuffer();
    return {
      buffer: Buffer.from(csvBuf),
      contentType: "text/csv; charset=utf-8",
      extension: "csv",
    };
  }
  const xlsxBuf = await wb.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(xlsxBuf),
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: "xlsx",
  };
}

import assert from "node:assert/strict";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { movementWorkbook, movementFilename } from "../src/movement-xlsx.mjs";

const generatedAt = Date.parse("2026-12-17T03:15:00Z");
const context = {
  schoolName: "Escola São José",
  author: "Coordenação",
  generatedAt,
  demo: true,
  filters: {
    from: "16/12/2026", to: "17/12/2026", className: "6º ano",
    search: "Ana", kind: "all", order: "antigos",
  },
};

async function readExport(records) {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await movementWorkbook({ ...context, records }));
  return book;
}

test("arquivo Excel preserva ordem, horários, ID do registro e texto original", async () => {
  const enteredAt = Date.parse("2026-12-17T02:40:19.250Z");
  const arrival = {
    id: "0001", kind: "arrival", date: "2026-12-16", enteredAt,
    studentId: "0012", studentName: "Ana", classId: "0006", className: "6º ano",
    reason: '=HYPERLINK("https://example.com")', recordedBy: "operador-1", recordedAt: generatedAt,
  };
  const book = await readExport([
    arrival,
    { ...arrival, id: "0002", kind: "departure", enteredAt: generatedAt, recordedAt: null },
  ]);
  const sheet = book.getWorksheet("Movimentações");
  assert.ok(sheet.getTable("Movimentacoes"));
  assert.equal(sheet.views[0].ySplit, 1);
  assert.equal(sheet.getCell("A2").value, "0001");
  assert.equal(sheet.getCell("B2").value, "Chegada");
  assert.equal(sheet.getCell("B3").value, "Saída");
  assert.equal(sheet.getCell("C2").value.toISOString(), "2026-12-16T23:40:19.250Z");
  assert.equal(sheet.getCell("F2").value, arrival.reason);
  assert.equal(sheet.columnCount, 8);
  assert.equal(sheet.sheetProtection.sheet, true);
  assert.equal(sheet.sheetProtection.autoFilter, true);
  assert.equal(sheet.getCell("G2").value.toISOString(), "2026-12-16T23:40:19.250Z");
  assert.equal(sheet.getCell("H2").value.toISOString(), "2026-12-17T00:15:00.000Z");
  assert.equal(sheet.getCell("H3").value, null);
  const metadata = book.getWorksheet("Emissão");
  assert.equal(metadata.sheetProtection.sheet, true);
  assert.equal(metadata.rowCount, 12);
  for (const tab of [sheet, metadata]) {
    tab.eachRow(row => row.eachCell(cell => {
      assert.notEqual(cell.protection?.locked, false);
      assert.ok(!["0012", "0006", "operador-1"].includes(cell.value));
    }));
  }
  assert.equal(movementFilename(enteredAt), "movimentacoes-16-12-2026_23-40-19.xlsx");
  assert.equal(metadata.getCell("B4").value.toISOString(), "2026-12-17T00:15:00.000Z");
  for (const cell of ["C2", "G2", "H2"].map(key => sheet.getCell(key)).concat(metadata.getCell("B4"))) {
    assert.equal(cell.numFmt, "dd/mm/yyyy hh:mm:ss");
  }
  assert.equal(metadata.getCell("B6").value, "16/12/2026");
  assert.equal(metadata.getCell("B11").value, "Mais antigos");
  assert.equal(metadata.getCell("B12").value, "Demonstração — dados fictícios");
});

test("arquivo Excel sem resultados mantém a tabela com seus cabeçalhos", async () => {
  const book = await readExport([]);
  const sheet = book.getWorksheet("Movimentações");
  assert.ok(sheet.getTable("Movimentacoes"));
  assert.equal(sheet.actualRowCount, 1);
  assert.equal(sheet.getCell("A1").value, "ID do registro");
});

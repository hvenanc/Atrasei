import ExcelJS from "exceljs";
import { dateKey, formatTime, TIME_ZONE } from "./date-time.mjs";

const columns = [
  ["ID do registro", 29], ["Tipo", 14], ["Data e hora", 24],
  ["Aluno", 32], ["Turma", 23], ["Motivo", 46],
  ["ID do aluno", 29], ["ID da turma", 29], ["ID do operador", 29],
  ["Movimentação (UTC)", 28], ["Registrado em (UTC)", 28],
];
const movementLabels = { arrival: "Chegada", departure: "Saída" };
const utc = value => Number.isFinite(value) ? new Date(value).toISOString() : null;

// Excel stores local dates without a timezone. The UTC column preserves the original instant.
function localDateTime(value) {
  const date = new Date(`${dateKey(value)}T${formatTime(value)}:00Z`);
  return new Date(date.getTime() + ((value % 60_000) + 60_000) % 60_000);
}

function styleSheet(sheet, widths) {
  widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
  sheet.eachRow((row, index) => {
    row.font = index === 1
      ? { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } }
      : { name: "Arial" };
    if (index === 1) {
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF17436B" } };
      row.height = 22;
    }
  });
}

export async function movementWorkbook({ records, schoolName, schoolId, author, generatedAt, demo, filters }) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Movimentações", { views: [{ state: "frozen", ySplit: 1 }] });
  const rows = records.map(record => [
    record.id, movementLabels[record.kind], localDateTime(record.enteredAt),
    record.studentName, record.className, record.reason,
    record.studentId, record.classId, record.recordedBy,
    utc(record.enteredAt), utc(record.recordedAt),
  ]);
  sheet.addTable({
    name: "Movimentacoes",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: columns.map(([name]) => ({ name, filterButton: true })),
    rows,
  });
  sheet.getColumn(3).numFmt = "dd/mm/yyyy hh:mm:ss";
  styleSheet(sheet, columns.map(([, width]) => width));

  const metadata = book.addWorksheet("Emissão");
  metadata.addRows([
    ["Campo", "Valor"],
    ["Escola", schoolName],
    ["ID da escola", schoolId],
    ["Emitido por", author],
    ["Emitido em (UTC)", utc(generatedAt)],
    ["Fuso da movimentação", TIME_ZONE],
    ["Data inicial (inclusive)", filters.from || "Sem limite inicial"],
    ["Data final (inclusive)", filters.to || "Sem limite final"],
    ["Turma", filters.className || "Todas as turmas"],
    ["ID da turma filtrada", filters.classId],
    ["Busca por aluno", filters.search || "Todos os alunos"],
    ["Tipo de registro", movementLabels[filters.kind] || "Chegadas e saídas"],
    ["Ordenação", filters.order === "antigos" ? "Mais antigos" : "Mais recentes"],
    ["Origem", demo ? "Demonstração — dados fictícios" : "Registros da escola"],
  ]);
  styleSheet(metadata, [30, 50]);
  return book.xlsx.writeBuffer();
}

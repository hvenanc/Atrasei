import ExcelJS from "exceljs";
const dateFormat = "dd/mm/yyyy hh:mm:ss";
const brasilia = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

const columns = [
  ["ID do registro", 29], ["Tipo", 14], ["Data e hora", 24],
  ["Aluno", 32], ["Turma", 23], ["Motivo", 46],
  ["Movimentação (Brasília)", 32], ["Registrado em (Brasília)", 32],
];
const movementLabels = { arrival: "Chegada", departure: "Saída" };

function brasiliaParts(value) {
  return Object.fromEntries(brasilia.formatToParts(value).map(part => [part.type, part.value]));
}

export function movementFilename(value) {
  const { day, month, year, hour, minute, second } = brasiliaParts(value);
  return `movimentacoes-${day}-${month}-${year}_${hour}-${minute}-${second}.xlsx`;
}

// Excel stores wall time without a zone. ExcelJS derives its serial number from UTC fields.
function localDateTime(value) {
  if (!Number.isFinite(value)) return null;
  const { day, month, year, hour, minute, second } = brasiliaParts(value);
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second, new Date(value).getUTCMilliseconds()));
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

export async function movementWorkbook({ records, schoolName, author, generatedAt, demo, filters }) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Movimentações", { views: [{ state: "frozen", ySplit: 1 }] });
  const rows = records.map(record => [
    record.id, movementLabels[record.kind], localDateTime(record.enteredAt),
    record.studentName, record.className, record.reason,
    localDateTime(record.enteredAt), localDateTime(record.recordedAt),
  ]);
  sheet.addTable({
    name: "Movimentacoes",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium2", showRowStripes: true },
    columns: columns.map(([name]) => ({ name, filterButton: true })),
    rows,
  });
  for (const index of [3, 7, 8]) sheet.getColumn(index).numFmt = dateFormat;
  styleSheet(sheet, columns.map(([, width]) => width));

  const metadata = book.addWorksheet("Emissão");
  metadata.addRows([
    ["Campo", "Valor"],
    ["Escola", schoolName],
    ["Emitido por", author],
    ["Emitido em (Brasília)", localDateTime(generatedAt)],
    ["Fuso horário", "Brasília (America/Sao_Paulo)"],
    ["Data inicial (inclusive)", filters.from || "Sem limite inicial"],
    ["Data final (inclusive)", filters.to || "Sem limite final"],
    ["Turma", filters.className || "Todas as turmas"],
    ["Busca por aluno", filters.search || "Todos os alunos"],
    ["Tipo de registro", movementLabels[filters.kind] || "Chegadas e saídas"],
    ["Ordenação", filters.order === "antigos" ? "Mais antigos" : "Mais recentes"],
    ["Origem", demo ? "Demonstração — dados fictícios" : "Registros da escola"],
  ]);
  metadata.getCell("B4").numFmt = dateFormat;
  styleSheet(metadata, [30, 50]);
  await sheet.protect("", { autoFilter: true });
  await metadata.protect("", {});
  return book.xlsx.writeBuffer();
}

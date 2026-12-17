import type { Data, AttendanceStatus } from "./types";

const headers = ["Aluno", "Turma", "Presenças", "Faltas", "Faltas justificadas", "Frequência"];
const criterion = "A frequência é a proporção de presenças entre as aulas com chamada registrada, incluindo as faltas justificadas no total.";
const percentage = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
type Summary = Record<AttendanceStatus, number> & { name: string; classroom: string };
type Props = {
  data: Data; school: string; from: string; to: string; group: string; search: string;
  invalid: boolean; loading: boolean; more: boolean; busy: boolean;
  load: () => void; run: (job: () => Promise<unknown>) => Promise<void>;
};

export default function AttendanceReport({ data, school, from, to, group, search, invalid, loading, more, busy, load, run }: Props) {
  const students = new Map<string, Summary>();
  const classes = new Map(data.classes.map(c => [c.id, c.name]));
  for (const record of data.attendanceRecords) {
    if ((from && record.date < from) || (to && record.date > to) || (group && record.classId !== group)
      || !record.studentName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())) continue;
    const key = JSON.stringify([record.classId, record.studentId]);
    const row = students.get(key) ?? { name: record.studentName, classroom: classes.get(record.classId) ?? record.classId, present: 0, absent: 0, justified: 0 };
    row[record.status]++;
    students.set(key, row);
  }
  const rows = [...students.values()].sort((a, b) => a.classroom.localeCompare(b.classroom, "pt-BR") || a.name.localeCompare(b.name, "pt-BR"));
  const values = (r: Summary) => [r.name, r.classroom, r.present, r.absent, r.justified];
  const ratio = (r: Summary) => r.present / (r.present + r.absent + r.justified);
  const period = [from, to].map((v,i) => v ? v.split("-").reverse().join("/") : i ? "Sem limite final" : "Início").join(" a ");
  function download(blob: Blob, extension: string) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "frequencia." + extension;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function excel() {
    const { default: ExcelJS } = await import("exceljs");
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Frequência", { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.addRow(headers);
    for (const r of rows) {
      const n = sheet.rowCount + 1;
      sheet.addRow([...values(r), { formula: `IFERROR(C${n}/SUM(C${n}:E${n}),0)`, result: ratio(r) }]);
    }
    sheet.getColumn(6).numFmt = "0.0%";
    sheet.autoFilter = 'A1:F1';
    [36, 26, 14, 14, 23, 16].forEach((w,i) => { sheet.getColumn(i+1).width = w; });
    const info = book.addWorksheet("Emissão");
    info.addRows([["Escola", school], ["Período", period], ["Cálculo", criterion]]);
    info.getColumn(1).width = 16;
    info.getColumn(2).width = 75;
    info.getCell("B3").alignment = { wrapText: true };
    for (const tab of book.worksheets) tab.eachRow((row, i) => { row.font = { name: "Arial", bold: tab === sheet && i === 1 }; });
    download(new Blob([await book.xlsx.writeBuffer()], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), "xlsx");
  }
  const grid = rows.map(r => [...values(r), percentage.format(ratio(r))]);
  return <section className="results"><h2>Relatório de frequência</h2><p>{school} · {period}</p>
    {invalid ? null : loading ? <p>Carregando frequência…</p> : more ? <><p>Carregue os registros restantes para calcular a frequência do período.</p><button onClick={load}>Carregar mais registros</button></> : !rows.length ? <p>Nenhuma chamada encontrada para os filtros selecionados.</p> : <>
      <p>{criterion}</p><div className="actions"><button onClick={() => window.print()}>Imprimir</button>
      <button className="quiet" onClick={() => download(new Blob([[school, period, criterion, headers.join(" | "), ...grid.map(r => r.join(" | "))].join("\n")], {type:"text/plain;charset=utf-8"}), "txt")}>Baixar texto</button>
      <button className="quiet" disabled={busy} onClick={() => void run(excel)}>Baixar Excel</button></div>
      <div className="scroll"><table><thead><tr>{headers.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{grid.map((row,i) => <tr key={i}>{row.map((v,j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}
  </section>;
}

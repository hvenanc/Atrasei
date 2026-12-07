import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseStudentCsv,
  parseStudentList,
  previewStudents,
  studentImportId,
} from "../src/student-csv.mjs";
test("CSV aceita BOM, ponto e vírgula, CRLF, colunas extras e nomes com acentos", () => {
  const rows = parseStudentCsv(
    '\uFEFFnome;matricula\r\n"Ana Souza";1\r\nJoão Silva;2\r\n',
  );
  assert.deepEqual(
    rows.map((r) => r.name),
    ["Ana Souza", "João Silva"],
  );
  assert.equal(rows[0].line, 2);
});
test("CSV aceita vírgulas, aspas escapadas e campos entre aspas", () => {
  const rows = parseStudentCsv(
    'nome,codigo\n"Souza, Ana",1\n"Maria ""Lia""",2',
  );
  assert.equal(rows[0].name, "Souza, Ana");
  assert.equal(rows[1].name, 'Maria "Lia"');
});
test("CSV detecta tabulação e reconhece cabeçalho alternativo", () => {
  assert.equal(parseStudentCsv("Nome completo\tcodigo\nAna\t1")[0].name, "Ana");
});
test("CSV rejeita cabeçalho ausente, aspas abertas, arquivo vazio e limite excedido", () => {
  for (const text of [
    "",
    "Ana\nBruno",
    'nome\n"Ana',
    "nome\n" + Array.from({ length: 201 }, (_, i) => `Aluno ${i}`).join("\n"),
  ])
    assert.throws(() => parseStudentCsv(text));
});
test("prévia distingue inválidos, repetidos e alunos novos", () => {
  const rows = parseStudentCsv(
    "nome;codigo\nANA  SOUZA;1\nBruno Lima;2\nbruno lima;3\n;4\nAna;5;extra",
  );
  const preview = previewStudents(rows, ["Ana Souza"]);
  assert.deepEqual(
    preview.map((r) => r.status),
    ["duplicate", "ready", "duplicate", "invalid", "invalid"],
  );
});
test("importação por lista separa nomes por linha, ignora linhas vazias e valida os registros", () => {
  const rows = parseStudentList(
    "\n Ana  Souza \r\n\r\nBruno Lima\n" + "A".repeat(101) + "\n",
  );
  assert.deepEqual(
    rows.map(({ line, name, error }) => ({ line, name, error: !!error })),
    [
      { line: 2, name: "Ana Souza", error: false },
      { line: 4, name: "Bruno Lima", error: false },
      { line: 5, name: "A".repeat(101), error: true },
    ],
  );
  assert.deepEqual(parseStudentList(" \n\t "), []);
  assert.throws(() =>
    parseStudentList(
      Array.from({ length: 201 }, (_, index) => `Aluno ${index}`).join("\n"),
    ),
  );
  assert.deepEqual(
    previewStudents(rows, ["ana souza"]).map((row) => row.status),
    ["duplicate", "ready", "invalid"],
  );
});
test("importação tem IDs estáveis por turma e nome, sem colisão entre turmas", async () => {
  assert.equal(
    await studentImportId("a", "Ana  Souza"),
    await studentImportId("a", "ANA SOUZA"),
  );
  assert.notEqual(
    await studentImportId("a", "Ana"),
    await studentImportId("b", "Ana"),
  );
});

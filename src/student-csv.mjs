import { userError } from "./errors.mjs";
export const MAX_STUDENTS = 200;
export const nameKey = (value) =>
  value
    .trim()
    .replace(/\s+/gu, " ")
    .normalize("NFC")
    .toLocaleLowerCase("pt-BR");
export function parseRecords(text, delimiter) {
  const records = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false,
    line = 1,
    start = 1;
  const pushField = () => {
    row.push(field);
    field = "";
    closed = false;
  };
  const pushRow = () => {
    pushField();
    if (row.some((v) => v.trim())) records.push({ line: start, values: row });
    row = [];
    start = line + 1;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        field += c;
        if (c === "\n") line++;
      }
      continue;
    }
    if (c === delimiter) {
      pushField();
      continue;
    }
    if (c === "\r" || c === "\n") {
      pushRow();
      if (c === "\r" && text[i + 1] === "\n") i++;
      line++;
      start = line;
      continue;
    }
    if (c === '"') {
      if (field.trim() || closed)
        throw userError(`Aspas inválidas na linha ${line}.`);
      field = "";
      quoted = true;
      continue;
    }
    if (closed && !/\s/u.test(c))
      throw userError(`Separador inválido após aspas na linha ${line}.`);
    if (!closed) field += c;
  }
  if (quoted)
    throw userError(`Aspas não fechadas no registro iniciado na linha ${start}.`);
  if (field || row.length || closed) pushRow();
  return records;
}
export function parseStudentCsv(input) {
  const text = input.replace(/^\uFEFF/, "");
  if (text.includes("\0"))
    throw userError("O arquivo não parece ser um CSV de texto.");
  // Cabeçalho identifica o separador, sem contar vírgulas dentro de campos entre aspas.
  const header = text.split(/\r?\n/u).find((line) => line.trim()) || "";
  const delimiter = [";", ",", "\t"]
    .map((d) => ({
      d,
      count: (header.match(new RegExp(d === "\t" ? "\\t" : d, "g")) || [])
        .length,
    }))
    .sort((a, b) => b.count - a.count)[0].d;
  const records = parseRecords(text, delimiter);
  if (!records.length) throw userError("O arquivo está vazio.");
  const columns = records[0].values.map((v) =>
    nameKey(v)
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, ""),
  );
  const nameColumns = columns
    .map((v, i) =>
      ["nome", "nome completo", "aluno", "nome do aluno"].includes(v) ? i : -1,
    )
    .filter((i) => i >= 0);
  if (nameColumns.length !== 1)
    throw userError(
      "O CSV deve ter uma única coluna de nomes com o cabeçalho “nome”. Baixe o modelo para conferir.",
    );
  const data = records.slice(1);
  if (!data.length) throw userError("O arquivo contém somente o cabeçalho.");
  if (data.length > MAX_STUDENTS)
    throw userError(
      `Importe até ${MAX_STUDENTS} alunos por arquivo. Divida a lista em arquivos menores.`,
    );
  return data.map((r) => {
    const name = (r.values[nameColumns[0]] || "")
      .trim()
      .replace(/\s+/gu, " ")
      .normalize("NFC");
    const error =
      r.values.length !== columns.length
        ? "Quantidade de colunas diferente do cabeçalho."
        : !name
          ? "Nome vazio."
          : name.length > 100
            ? "Nome deve ter no máximo 100 caracteres."
            : /[\u0000-\u001f\u007f]/u.test(name)
              ? "Nome contém caracteres inválidos."
              : "";
    return { line: r.line, name, error };
  });
}
export function parseStudentList(input) {
  const lines = input.split(/\r\n?|\n/u);
  const entries = lines
    .map((value, index) => ({ value, line: index + 1 }))
    .filter(({ value }) => value.trim());
  if (entries.length > MAX_STUDENTS)
    throw userError(
      `Importe até ${MAX_STUDENTS} alunos por lote. Divida a lista em lotes menores.`,
    );
  return entries.map(({ value, line }) => {
    const name = value.trim().replace(/\s+/gu, " ").normalize("NFC");
    const error =
      name.length > 100
        ? "Nome deve ter no máximo 100 caracteres."
        : /[\u0000-\u001f\u007f]/u.test(name)
          ? "Nome contém caracteres inválidos."
          : "";
    return { line, name, error };
  });
}
export function previewStudents(rows, existingNames) {
  const seen = new Set(existingNames.map(nameKey));
  return rows.map((row) => {
    if (row.error) return { ...row, status: "invalid", message: row.error };
    const key = nameKey(row.name);
    if (seen.has(key))
      return {
        ...row,
        status: "duplicate",
        message: "Nome repetido no arquivo ou já cadastrado na turma.",
      };
    seen.add(key);
    return { ...row, status: "ready", message: "Pronto para importar" };
  });
}
export async function studentImportId(classId, name) {
  const bytes = new TextEncoder().encode(
    JSON.stringify([classId, nameKey(name)]),
  );
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return (
    "csv-" +
    [...new Uint8Array(hash)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

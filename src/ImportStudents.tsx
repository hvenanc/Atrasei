import { friendly } from "./errors.mjs";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { Download, Upload, LoaderCircle } from "lucide-react";
import {
  parseStudentCsv,
  parseStudentList,
  previewStudents,
  MAX_STUDENTS,
  type CsvStudent,
} from "./student-csv.mjs";
export default function ImportStudents({
  className,
  existingNames,
  busy,
  onImport,
  close,
}: {
  className: string;
  existingNames: string[];
  busy: boolean;
  onImport: (names: string[]) => Promise<void>;
  close: () => void;
}) {
  const [mode, setMode] = useState<"paste" | "csv">("paste");
  const [pastedNames, setPastedNames] = useState("");
  const [rows, setRows] = useState<CsvStudent[]>([]),
    [error, setError] = useState(""),
    [filename, setFilename] = useState(""),
    [reading, setReading] = useState(false),
    [encoding, setEncoding] = useState("");
  const sequence = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = useMemo(
    () => previewStudents(rows, existingNames),
    [rows, existingNames],
  );
  const ready = preview.filter((r) => r.status === "ready"),
    invalid = preview.filter((r) => r.status === "invalid"),
    duplicates = preview.filter((r) => r.status === "duplicate");
  const load = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const token = ++sequence.current;
    setRows([]);
    setError("");
    setFilename(file?.name || "");
    setEncoding("");
    if (!file) {
      setReading(false);
      return;
    }
    if (file.size > 256 * 1024) {
      setError("O arquivo deve ter até 256 KB.");
      return;
    }
    setReading(true);
    try {
      const bytes = await file.arrayBuffer();
      let text: string,
        label = "UTF-8";
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        text = new TextDecoder("windows-1252").decode(bytes);
        label = "Windows-1252";
      }
      const parsed = parseStudentCsv(text);
      if (token === sequence.current) {
        setRows(parsed);
        setEncoding(label);
      }
    } catch (e) {
      if (token === sequence.current) setError(friendly(e));
    } finally {
      if (token === sequence.current) setReading(false);
    }
  };
  const changeMode = (nextMode: "paste" | "csv") => {
    setMode(nextMode);
    if (fileInput.current) fileInput.current.value = "";
    setError("");
    setFilename("");
    setEncoding("");
    if (nextMode === "paste") {
      try {
        setRows(parseStudentList(pastedNames));
      } catch (e) {
        setRows([]);
        setError(friendly(e));
      }
    } else setRows([]);
  };
  const updatePastedNames = (value: string) => {
    setPastedNames(value);
    setFilename("");
    setEncoding("");
    setError("");
    try {
      setRows(parseStudentList(value));
    } catch (e) {
      setRows([]);
      setError(friendly(e));
    }
  };
  const model = () => {
    const url = URL.createObjectURL(
      new Blob(["\uFEFFnome\r\nAna Souza\r\nBruno Lima\r\n"], {
        type: "text/csv;charset=utf-8",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "modelo-alunos.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="csv-import">
      <p className="form-intro">
        Os alunos serão adicionados à turma <strong>{className}</strong>. Insira
        os nomes um abaixo do outro ou importe uma planilha CSV.
      </p>
      <div className="import-modes" role="group" aria-label="Forma de importação">
        <button
          type="button"
          className={mode === "paste" ? "active" : ""}
          aria-pressed={mode === "paste"}
          disabled={busy || reading}
          onClick={() => changeMode("paste")}
        >
          Colar lista
        </button>
        <button
          type="button"
          className={mode === "csv" ? "active" : ""}
          aria-pressed={mode === "csv"}
          disabled={busy || reading}
          onClick={() => changeMode("csv")}
        >
          Arquivo CSV
        </button>
      </div>
      {mode === "paste" ? (
        <label className="csv-paste-label import-fields">
          Nomes dos alunos
          <textarea
            rows={7}
            value={pastedNames}
            disabled={busy || reading}
            placeholder={"Ana Souza\nBruno Lima\nCarla Santos"}
            aria-describedby="csv-paste-help"
            onChange={(event) => updatePastedNames(event.target.value)}
          />
          <span id="csv-paste-help" className="form-help">
            Um nome por linha. Linhas em branco serão ignoradas; até{" "}
            {MAX_STUDENTS} alunos por lote.
          </span>
        </label>
      ) : (
        <>
          <button
            className="quiet"
            type="button"
            disabled={busy || reading}
            onClick={model}
          >
            <Download size={15} /> Baixar modelo CSV
          </button>
          <label className="csv-file-label">
            Arquivo CSV
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv,text/tab-separated-values"
              disabled={busy || reading}
              onChange={load}
            />
          </label>
        </>
      )}
      {error && (
        <div role="alert" className="import-error">
          {error}
        </div>
      )}
      {reading && (
        <p role="status">
          <LoaderCircle size={16} className="spin" aria-hidden="true" /> Lendo arquivo…
        </p>
      )}
      {!!preview.length && (
        <>
          <p className="form-help">
            {mode === "csv" ? `${filename} · ${encoding} · ` : ""}
            {ready.length} novos · {duplicates.length} repetidos ·{" "}
            {invalid.length} inválidos
          </p>
          <div className="import-preview scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Linha</th>
                  <th scope="col">Nome</th>
                  <th scope="col">Situação</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((r) => (
                  <tr key={r.line}>
                    <td>{r.line}</td>
                    <td>{r.name || "—"}</td>
                    <td>
                      <span
                        className={`import-status ${r.status}`}
                      >
                        {r.status === "ready"
                          ? "Pronto"
                          : r.status === "duplicate"
                            ? "Repetido"
                            : "Inválido"}
                      </span>
                      {r.status !== "ready" && (
                        <small className="csv-row-message">{r.message}</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {invalid.length > 0 && (
            <div role="alert" className="import-error">
              Corrija as linhas inválidas {mode === "csv" ? "e selecione o arquivo novamente " : "na lista "}antes de importar.
            </div>
          )}
          <p className="form-help">
            Nomes repetidos nesta turma (incluindo alunos arquivados) serão
            ignorados. Para cadastrar alunos homônimos, use o cadastro
            individual.
          </p>
        </>
      )}
      <div className="actions">
        <button
          className="quiet"
          type="button"
          disabled={busy || reading}
          onClick={close}
        >
          Cancelar
        </button>
        <button
          className="primary"
          type="button"
          disabled={
            busy || reading || !!error || invalid.length > 0 || !ready.length
          }
          onClick={() => onImport(ready.map((r) => r.name))}
        >
          {busy ? (
            <LoaderCircle size={16} className="spin" />
          ) : (
            <Upload size={16} />
          )}{" "}
          {busy
            ? "Importando…"
            : `Importar${ready.length ? ` ${ready.length} alunos` : ""}`}
        </button>
      </div>
    </div>
  );
}

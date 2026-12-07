import { userError } from "./errors.mjs";
import { formatDateTime } from "./date-time.mjs";
const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function receiptHtml(record, school, operator, width = "58") {
  const departure = record.kind === "departure";
  const title = departure ? "Comprovante de saída" : "Comprovante de chegada";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title><style>@page{size:auto;margin:2mm}*{box-sizing:border-box}body{width:${width === "80" ? "72" : "50"}mm;margin:0;color:#000;background:#fff;font:12px/1.4 monospace;overflow-wrap:anywhere}h1{font-size:15px}h1,header,footer{text-align:center}p{margin:8px 0}hr{border:0;border-top:1px dashed #000}article{break-inside:avoid}</style></head><body><article><header><strong>${escape(school)}</strong><h1>${title}</h1></header><hr><p><b>Aluno:</b> ${escape(record.studentName)}</p><p><b>Turma:</b> ${escape(record.className)}</p><p><b>Data/hora:</b> ${escape(formatDateTime(record.enteredAt))}</p>${record.reason ? `<p><b>${departure ? "Motivo" : "Motivo do Atraso"}:</b> ${escape(record.reason)}</p>` : ""}<p><b>Registrado por:</b> ${escape(operator)}</p><p><b>Registro:</b> ${escape(record.id)}</p><hr><footer>Atrasei · Coordenação escolar</footer></article></body></html>`;
}
export function printReceipt(record, school, operator, width) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.title = "Impressão do comprovante";
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;";
    frame.onload = () => {
      try {
        const target = frame.contentWindow;
        if (!target) throw userError("Impressão indisponível.");
        target.addEventListener("afterprint", () => frame.remove(), { once: true });
        target.focus();
        target.print();
        resolve();
      } catch (error) { frame.remove(); reject(error); }
    };
    frame.onerror = () => { frame.remove(); reject(Error("Impressão indisponível.")); };
    frame.srcdoc = receiptHtml(record, school, operator, width);
    document.body.append(frame);
  });
}

import { formatDate, formatTime } from "./date-time.mjs";
import { formatDuration } from './domain.mjs';
export function reportText({school,author,generatedAt,period,className,studentName,reason,sort,rows,arrivals=[],demo=false}) {
  const total=rows.reduce((n,r)=>n+r.total,0);
  const open=rows.reduce((n,r)=>n+r.open,0);
  const time=rows.reduce((n,r)=>n+r.time,0);
  return [
    'PRESENÇA · RELATÓRIO DE SAÍDAS',
    school,
    ...(demo?['DEMONSTRAÇÃO — DADOS FICTÍCIOS']:[]),
    `Gerado em: ${generatedAt}`,
    `Responsável: ${author}`,
    `Período de início das saídas: ${period}`,
    `Turma: ${className}`,
    `Aluno: ${studentName}`,
    `Motivo: ${reason}`,
    `Ordenação: ${sort}`,
    '',
    `Total de saídas: ${total}`,
    `Tempo consolidado: ${formatDuration(time)}`,
    `Saídas em andamento: ${open} (tempo não incluído no consolidado)`,
    '',
    ...rows.flatMap(r=>[
      r.name,
      `Banheiro: ${r.bathroom} | Água: ${r.water} | Coordenação: ${r.office} | Lanche: ${r.snack}`,
      `Total: ${r.total} | Tempo consolidado: ${formatDuration(r.time)} | Em andamento: ${r.open}`,
      ''
    ]),
    `ALUNOS QUE CHEGARAM ATRASADOS (${arrivals.length})`,
    'Filtrados por período, turma e aluno; o motivo se aplica somente às saídas.',
    '',
    ...(arrivals.length
      ? arrivals.map(a =>
        `${a.studentName} | ${a.className} | ${formatDate(a.date)} | ${a.reason || 'Motivo não informado'} | ${formatTime(a.enteredAt)}`
      )
      : ['Nenhum atraso no período.']),
    '',
    'Tempos exibidos em minutos:segundos; acima de uma hora, em horas e minutos.',
    'O período seleciona a data de início da saída, no fuso indicado na emissão.',
    'Saídas canceladas excluídas. Saídas abertas entram na contagem, sem somar tempo.',
  ].join('\n');
}

import type { ReceiptRecord } from "./receipt.mjs";

export function movementWorkbook(input: {
  records: Pick<ReceiptRecord, "id" | "kind" | "enteredAt" | "studentName" | "className" | "reason" | "recordedAt">[];
  schoolName: string;
  author: string;
  generatedAt: number;
  demo: boolean;
  filters: {
    from: string;
    to: string;
    className: string;
    search: string;
    kind: string;
    order: string;
  };
}): Promise<ArrayBuffer>;

export function movementFilename(value: number): string;

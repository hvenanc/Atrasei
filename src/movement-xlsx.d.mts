import type { ReceiptRecord } from "./receipt.mjs";

export function movementWorkbook(input: {
  records: ReceiptRecord[];
  schoolName: string;
  schoolId: string;
  author: string;
  generatedAt: number;
  demo: boolean;
  filters: {
    from: string;
    to: string;
    className: string;
    classId: string;
    search: string;
    kind: string;
    order: string;
  };
}): Promise<ArrayBuffer>;

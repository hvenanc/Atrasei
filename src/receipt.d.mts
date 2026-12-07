import type { Arrival } from './types';
export type ReceiptRecord = Arrival & { kind: 'arrival' | 'departure' };
export function receiptHtml(record: ReceiptRecord, school: string, operator: string, width?: string): string;
export function printReceipt(record: ReceiptRecord, school: string, operator: string, width?: string): Promise<void>;

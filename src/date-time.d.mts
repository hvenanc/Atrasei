export const TIME_ZONE: string;
export function dateKey(value?: number | string | Date): string;
export function formatDate(value: number | string | Date): string;
export function formatTime(value: number | string | Date): string;
export function formatDateTime(value?: number | string | Date): string;
export function parseDate(value: string): string;
export function parseDateTime(value: string): number;
export function maskDateInput(value: string, withTime?: boolean): string;

import type { Arrival, Exit } from "./types";
export function duration(start: number, end: number): number;
export function formatDuration(ms: number): string;
export function filterExits(
  exits: Exit[],
  filters?: {
    from?: string;
    to?: string;
    classId?: string;
    studentId?: string;
    reason?: string;
  },
): Exit[];
export function filterArrivals(
  arrivals: Arrival[],
  filters?: {
    from?: string;
    to?: string;
    classId?: string;
    studentId?: string;
  },
): Arrival[];
export type ReportRow = {
  studentId: string;
  name: string;
  bathroom: number;
  water: number;
  office: number;
  snack: number;
  total: number;
  time: number;
  open: number;
};
export function report(exits: Exit[], sort?: string): ReportRow[];
export function validateTimes(
  startedAt: number,
  endedAt: number | null,
  now?: number,
): void;

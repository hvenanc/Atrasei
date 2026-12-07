import type { ReportRow } from './domain.mjs';
import type { Arrival } from './types';
export type ReportExport = {school:string;author:string;generatedAt:string;period:string;className:string;studentName:string;reason:string;sort:string;rows:ReportRow[];arrivals?:Arrival[];demo?:boolean};
export function reportText(report:ReportExport):string;

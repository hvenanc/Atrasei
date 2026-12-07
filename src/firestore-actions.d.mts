import type { Firestore } from "firebase/firestore";
export function firestoreAction(
  db: Firestore,
  uid: string,
  action: string,
  payload?: Record<string, unknown>,
  additionalSchool?: string,
): Promise<{ id?: string; ok?: boolean; imported?: number; skipped?: number }>;
export function normalize(value: any): any;

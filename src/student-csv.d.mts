export const MAX_STUDENTS: number;
export type CsvStudent = { line: number; name: string; error: string };
export type StudentPreview = CsvStudent & { status: string; message: string };
export function nameKey(value: string): string;
export function parseStudentCsv(input: string): CsvStudent[];
export function parseStudentList(input: string): CsvStudent[];
export function previewStudents(
  rows: CsvStudent[],
  existingNames: string[],
): StudentPreview[];
export function studentImportId(classId: string, name: string): Promise<string>;

export function parseRecords(text: string, delimiter: string): {line: number; values: string[]}[];

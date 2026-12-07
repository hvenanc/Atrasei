export type Role = "admin" | "teacher";
export type Reason = "bathroom" | "water" | "office" | "snack";
export type Profile = {
  additional?: boolean;
  schoolName?: string;
  id: string;
  name: string;
  schoolId: string;
  role: Role;
  active: boolean;
};
export type Classroom = {
  id: string;
  name: string;
  shift: string;
  year: number;
  teacherIds: string[];
  archived: boolean;
  deleted?: boolean;
};
export type Student = {
  id: string;
  name: string;
  classId: string;
  active: boolean;
  activeExitId: string | null;
};
export type Exit = {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  reason: Reason;
  startedAt: number;
  endedAt: number | null;
  cancelled: boolean;
  createdBy: string;
  updatedBy?: string;
};
export type Audit = {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  at: number;
  note: string;
  before: unknown;
  after: unknown;
};
export type Arrival = {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  enteredAt: number;
  date: string;
  reason: string;
  recordedBy: string;
  recordedAt: number;
};
export type Departure = Omit<Arrival, "enteredAt"> & { departedAt: number; reason: string };
export type AttendanceStatus = "present" | "absent" | "justified";
export type AttendanceSession = {
  id: string;
  classId: string;
  className: string;
  date: string;
  lessonCount: number;
  createdBy: string;
  createdAt: number;
};
export type AttendanceRecord = {
  id: string;
  sessionId: string;
  classId: string;
  date: string;
  lesson: number;
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
  recordedBy: string;
  recordedAt: number;
};
export type Data = {
  classes: Classroom[];
  students: Student[];
  exits: Exit[];
  arrivals: Arrival[];
  departures: Departure[];
  attendanceSessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
};
export const reasons: Record<Reason, string> = {
  bathroom: "Banheiro",
  water: "Água",
  office: "Coordenação",
  snack: "Lanche",
};

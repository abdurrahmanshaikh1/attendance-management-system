export interface SessionRecord {
  _id: string;
  student: { _id: string; firstName: string; lastName: string; email: string };
  status: "present" | "absent" | "late" | "unmarked";
  markedBy?: string;
}

export interface SessionResponse {
  _id: string;
  qrToken?: string;
  qrExpiresAt?: string;
}

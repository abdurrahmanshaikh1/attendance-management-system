import api from "@/config/axios";

type AttendanceReport = {
  total: number;
  present: number;
  percentage: number;
  isDefaulter: boolean;
  history: { _id: string; date: string; topic?: string; startTime: string; status: "present" | "absent" | "late" }[];
};

export async function getMyAttendance(courseId: string) {
  const response = await api.get<{ data: AttendanceReport }>(`/api/attendance/getmyattendance/${courseId}`);
  return response.data.data;
}

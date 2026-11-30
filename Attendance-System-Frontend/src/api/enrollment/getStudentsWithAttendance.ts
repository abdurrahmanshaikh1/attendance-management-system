import api from "@/config/axios";

export interface StudentWithAttendance {
  enrollmentId: string;
  student: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  class?: {
    _id: string;
    name?: string;
    section?: string;
  };
  status: "active" | "dropped" | "completed";
  present: number;
  totalLectures: number;
  /** null when no lectures have been held yet */
  attendancePercentage: number | null;
  isDefaulter: boolean;
}

/**
 * GET /api/enrollment/course/:courseId/attendance
 * Returns all students enrolled in a course with their overall attendance %.
 */
export const getStudentsWithAttendance = async (
  courseId: string
): Promise<StudentWithAttendance[]> => {
  const response = await api.get(`/api/enrollment/course/${courseId}/attendance`);
  const raw = response.data;
  if (Array.isArray(raw)) return raw;
  if (raw?.data && Array.isArray(raw.data)) return raw.data;
  return [];
};

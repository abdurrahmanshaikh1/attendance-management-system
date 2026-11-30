import api from "@/config/axios";

export type TodayLecture = {
  _id: string;
  status: "scheduled" | "ongoing" | "completed" | "cancelled";
  course?: { _id: string; name: string; code: string };
  class?: { _id: string; name: string; section?: string };
  startTime: string;
  endTime: string;
  topic?: string;
};

export async function getTodaySchedule() {
  const { data } = await api.get<{ data: TodayLecture[] }>("/api/lecture/teacher/today");
  return data.data;
}

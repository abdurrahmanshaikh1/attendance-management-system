import api from "@/config/axios";

export const createTimetableSlot = async (data: { semester: string; course: string; class: string; teacher: string; dayOfWeek: number; startTime: string; endTime: string; room: string }) => {
    const response = await api.post("/api/timetable/create", data)
    return response.data;
};

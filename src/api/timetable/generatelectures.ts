import api from "@/config/axios";

export const generateLectures = async (semesterId: string) => {
    const response = await api.post(`/api/timetable/generatelectures`, { semesterId });
    return response.data;
};
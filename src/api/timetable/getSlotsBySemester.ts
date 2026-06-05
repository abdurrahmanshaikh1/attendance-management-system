import api from "@/config/axios";

export const getSlotsBySemester = async (semesterId: string) => {
    const response = await api.get(`/api/timetable/${semesterId}`);
    return response.data;

};


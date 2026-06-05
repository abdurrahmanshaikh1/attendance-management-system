import api from "@/config/axios";

export const deleteSlot = async (id: string) => {
    const response = await api.delete(`/api/timetable/${id}`);
    return response.data;
};
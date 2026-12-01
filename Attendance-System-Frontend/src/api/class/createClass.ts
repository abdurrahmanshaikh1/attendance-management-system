import api from "@/config/axios";

export const createClass = async (classData: Omit<import("@/components/manager/types").ClassItem, "_id">) => {
    const response = await api.post("/api/class/create", classData);
    return response.data;
};

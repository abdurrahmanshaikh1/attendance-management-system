import api from "@/config/axios"

export const updateCourse = async(id: string, body: Partial<Omit<import("@/components/manager/types").Course, "_id">>)=>{
    const response = await api.patch(`/api/course/update/${id}`, body);
    return response.data;
}
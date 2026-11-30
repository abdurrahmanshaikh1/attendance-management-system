import api from "@/config/axios";

export const getCourses = async () => {
    const response = await api.get("/api/course/teacher");
    console.log("courses------>", response);
    return response.data;
};

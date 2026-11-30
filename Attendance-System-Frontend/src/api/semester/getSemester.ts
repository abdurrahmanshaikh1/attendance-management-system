import api from "@/config/axios";
import type { Semester } from "@/features/semester/types";

export async function getAllSemester() {
    const response = await api.get<{ data: Semester[] }>("/api/semester/getallsemester");
    return response.data.data;
}

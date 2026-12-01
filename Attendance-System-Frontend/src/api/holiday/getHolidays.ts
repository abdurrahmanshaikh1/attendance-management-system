import api from "@/config/axios";
import type { Holiday } from "@/features/holiday/hooks/useHolidayApi";

export async function getHolidays(semesterId: string): Promise<Holiday[]> {
  const { data } = await api.get<Holiday[] | { data: Holiday[] }>(`/api/holiday/semester/${semesterId}`);
  return Array.isArray(data) ? data : data.data;
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createHoliday, getHolidays, deleteHoliday } from "@/api";

export interface Holiday {
  _id: string;
  name: string;
  date: string;
  semester: string | { _id: string; name: string };
  type: "national" | "regional" | "college";
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateHolidayPayload {
  name: string;
  date: string;
  semester: string;
  type: "national" | "regional" | "college";
}

export const useGetHolidays = (semesterId: string) => {
  return useQuery<Holiday[]>({
    queryKey: ["holidays", semesterId],
    queryFn: () => getHolidays(semesterId),
    enabled: !!semesterId,
  });
};

export const useCreateHoliday = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateHolidayPayload) => {
      const formData = new FormData();
      formData.append("name", data.name);
      formData.append("date", data.date);
      formData.append("semester", data.semester);
      formData.append("type", data.type);
      return createHoliday(formData);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["holidays", variables.semester] });
      queryClient.invalidateQueries({ queryKey: ["holidays"] });
    },
  });
};

export const useDeleteHoliday = (semesterId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteHoliday(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["holidays", semesterId] });
    },
  });
};

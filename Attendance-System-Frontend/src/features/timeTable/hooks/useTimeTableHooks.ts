import * as api from "@/api/index";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";

export const useTimetableSlots = (semesterId:string) => {
  return useQuery({
    queryKey: ["timetable", semesterId],
    queryFn: async () => {
      const res = await api.getSlotsBySemester(semesterId);
      return res.data
    },
    enabled: !!semesterId
  });
};

export const useCreateSlot = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createTimetableSlot,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["timetable", variables.semester]
      });
      toast.success("Slot added!");
    },
    onError: (err:any) => toast.error(err.response?.data?.message)
  });
};

export const useDeleteSlot = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id:string)=>api.deleteSlot(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["timetable"] });
      toast.success("Slot deleted!");
    },
    onError: (err:any) => toast.error(err.response?.data?.message)
  });
};

export const useGenerateLectures = () => {
  return useMutation({
    mutationFn: (semesterId: string) => api.generateLectures(semesterId),
    onSuccess: (res: any) => toast.success(res?.data?.message ?? 'Lectures generated!'),
    onError: (err: any) => toast.error(err.response?.data?.message)
  });
};

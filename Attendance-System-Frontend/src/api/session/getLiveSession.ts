import api from "@/config/axios";
import type { SessionRecord } from "@/features/session/types";

export async function getLiveSession(sessionId: string): Promise<SessionRecord[]> {
  const { data } = await api.get<{ data: SessionRecord[] }>(`/api/attendance/roster/${sessionId}`);
  return data.data;
}

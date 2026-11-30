import CreatePerson from "@/components/manager/CreatePerson";
export const dynamic = "force-dynamic";
import UsersPage from '@/components/manager/users';

export default function ManagerUserRoute() {
  return <><CreatePerson/><UsersPage /></>;
}

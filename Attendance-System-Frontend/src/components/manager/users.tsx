"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/config/axios";
import { useGetClasses } from "@/features/class/hooks/useClassApi";
import { useGetCourses } from "@/features/course/hooks/useCourseApi";
import { useEnrollStudent } from "@/features/enrollment/hooks/useEnrollmentApi";
import type { User, UserRole } from "./users/types";
import UsersTable from "./users/UsersTable";
import AssignRoleModal from "./users/AssignRoleModal";
import EnrollStudentModal from "./users/EnrollStudentModal";
import Pagination from "./users/Pagination";

type Named = { _id: string; name: string };
type Section = Named & { semester?: string; section: string };
type PeoplePage = { data: User[]; pagination: { totalRecords: number; totalPages: number; limit: number } };
const tabs = [
  { role: "", label: "All People" },
  { role: "student", label: "Students" },
  { role: "teacher", label: "Teachers" },
  { role: "manager", label: "Managers" },
];
const input = "block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[var(--foreground)]";

export default function UsersPage({ viewer = "manager" }: { viewer?: "manager" | "teacher" }) {
  const manager = viewer === "manager";
  const cache = useQueryClient();
  const [role, setRole] = useState(manager ? "" : "student");
  const [search, setSearch] = useState("");
  const [semesterId, setSemester] = useState("");
  const [classId, setClass] = useState("");
  const [page, setPage] = useState(1);
  const [assignTarget, setAssignTarget] = useState<User | null>(null);
  const [enrollTarget, setEnrollTarget] = useState<User | null>(null);

  const people = useQuery({
    queryKey: ["people", viewer, role, search, semesterId, classId, page],
    queryFn: async ({ signal }) => (await api.get<PeoplePage>("/api/people", {
      params: { role, search, semesterId, classId, page }, signal,
    })).data,
    retry: false,
  });
  const roles = useQuery({
    queryKey: ["assignable-roles", viewer], enabled: manager,
    queryFn: async () => (await api.get<{ data: UserRole[] }>("/api/role")).data.data,
  });
  const classes = useGetClasses(manager);
  const courses = useGetCourses(manager);
  const semesters = useQuery({
    queryKey: ["academic", "semesters"], enabled: manager,
    queryFn: async () => (await api.get<{ data: Named[] }>("/api/semester/getallsemester")).data.data,
  });
  const { mutate: enroll, isPending: enrolling } = useEnrollStudent();
  const sections: Section[] = Array.isArray(classes.data) ? classes.data : classes.data?.data ?? [];
  const refresh = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["people"] }),
      cache.invalidateQueries({ queryKey: ["allUsers"] }),
      cache.invalidateQueries({ queryKey: ["students"] }),
      cache.invalidateQueries({ queryKey: ["teachers"] }),
    ]);
  };
  const assignment = useMutation({
    mutationFn: ({ userId, roleId }: { userId: string; roleId: string }) => api.put(`/api/auth/${userId}/role`, { roleId }),
    onSuccess: async () => { setAssignTarget(null); await refresh(); },
  });
  const removal = useMutation({
    mutationFn: (user: User) => api.delete(`/api/auth/${user._id}/role`),
    onSuccess: refresh,
  });
  const assignStudent = useMutation({
    mutationFn: (email: string) => api.post("/api/people/assign-student", { email }),
    onSuccess: refresh,
  });
  const pagination = people.data?.pagination;

  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">People</h1>
        {manager && (
          <nav className="flex flex-wrap gap-2" aria-label="Authorizations">
            <Link className="secondary-link" href="/manager/authorized-members#authorized-list">Authorized Members</Link>
            <Link className="primary-link" href="/manager/authorized-members#bulk-authorize">Bulk Authorize Emails</Link>
          </nav>
        )}
      </div>
      {manager ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="People filters by role">
          {tabs.map((tab) => (
            <button key={tab.role} className={role === tab.role ? "primary-link" : "secondary-link"}
              aria-pressed={role === tab.role} onClick={() => { setRole(tab.role); setPage(1); }}>
              {tab.label}
            </button>
          ))}
        </div>
      ) : (
        <form className="experience-panel space-y-3" onSubmit={(event) => {
          event.preventDefault();
          assignStudent.mutate(String(new FormData(event.currentTarget).get("email")));
        }}>
          <h2 className="font-semibold">Assign Student Role</h2>
          <label className="block text-sm">Verified account email
            <input name="email" type="email" maxLength={254} className={`${input} mt-2 max-w-sm`} required />
          </label>
          <button className="primary-link" disabled={assignStudent.isPending}>Assign Student</button>
          {assignStudent.error && <p role="alert">{assignStudent.error.message}</p>}
          {assignStudent.isSuccess && <p role="status">Student access granted.</p>}
        </form>
      )}
      <form className="grid items-end gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap"
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(String(new FormData(event.currentTarget).get("search")).trim());
          setPage(1);
        }}>
        <label className="space-y-1 text-sm">Name or email
          <input className={input} name="search" type="search" maxLength={254} />
        </label>
        {manager && (
          <>
            <label className="space-y-1 text-sm">Semester
              <select className={input} value={semesterId} onChange={(event) => {
                setSemester(event.target.value); setClass(""); setPage(1);
              }}>
                <option value="">All semesters</option>
                {semesters.data?.map(({ _id, name }) => <option key={_id} value={_id}>{name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Class
              <select className={input} value={classId} onChange={(event) => { setClass(event.target.value); setPage(1); }}>
                <option value="">All classes</option>
                {sections.filter((section) => !semesterId || section.semester === semesterId).map((section) => (
                  <option key={section._id} value={section._id}>{section.name}{section.section && ` / ${section.section}`}</option>
                ))}
              </select>
            </label>
          </>
        )}
        <button className="secondary-link justify-self-start" type="submit">Search</button>
      </form>
      {people.isPending && <p role="status">Loading people…</p>}
      {people.error && <p role="alert">{people.error.message}</p>}
      {roles.error && <p role="alert">{roles.error.message}</p>}
      {(classes.error || semesters.error) && <p role="alert">Academic filters could not be loaded.</p>}
      {removal.error && <p role="alert">{removal.error.message}</p>}
      {removal.isSuccess && <p role="status">Role access removed.</p>}
      {people.data && <UsersTable users={people.data.data}
        onAssignRole={manager && roles.data?.length ? (user) => { assignment.reset(); setAssignTarget(user); } : undefined}
        onEnroll={manager ? setEnrollTarget : undefined}
        onRemove={manager && !removal.isPending ? (user) => {
          if (window.confirm(`Remove role access for ${user.firstName} ${user.lastName}?`)) removal.mutate(user);
        } : undefined} />}
      {!!pagination?.totalRecords && (
        <Pagination page={page} totalPages={pagination.totalPages} total={pagination.totalRecords}
          limit={pagination.limit} onPageChange={setPage} />
      )}
      {assignTarget && <AssignRoleModal userName={`${assignTarget.firstName} ${assignTarget.lastName}`}
        userId={assignTarget._id} currentRoleId={assignTarget.role?._id ?? ""}
        roles={roles.data ?? []} isLoading={assignment.isPending} error={assignment.error?.message}
        onClose={() => setAssignTarget(null)} onSave={(userId, roleId) => assignment.mutate({ userId, roleId })} />}
      {enrollTarget && <EnrollStudentModal student={enrollTarget} classes={sections}
        courses={Array.isArray(courses.data) ? courses.data : courses.data?.courses ?? courses.data?.data ?? []}
        isLoading={enrolling} onClose={() => setEnrollTarget(null)}
        onEnroll={(payload) => enroll(payload, { onSuccess: () => { setEnrollTarget(null); void refresh(); } })} />}
    </section>
  );
}

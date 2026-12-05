"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/config/axios";

type Role = "student" | "teacher";
type Named = { _id: string; name: string };
type Semester = Named & { course: string };
type ClassSection = Semester & { semester: string; section: string };
type Target = { course: string; semester: string; classId: string };
type Member = {
  _id: string;
  normalizedEmail: string;
  classId?: ClassSection;
  state: "active" | "inactive";
  claimedAt?: string;
  revokedAt?: string;
  claimStartedAt?: string;
  approvedUserId?: string;
};
const outcomeLabels = {
  valid: "Valid new", invalid: "Invalid", duplicate: "Duplicate in paste",
  already_authorized: "Already authorized", already_registered: "Already registered",
  conflict: "Conflicting assignment", saved: "Saved", failed: "Could not save",
};
type Outcome = keyof typeof outcomeLabels;
type Batch = {
  role: Role;
  emails: string;
  classId?: string;
  approvedAccounts?: { email: string; userId: string }[];
  newEmails?: string[];
};
type Result = {
  rows: { email: string; status: Outcome; alreadyRegistered?: boolean; account?: { id: string; role: string | null; faceBlocked: boolean } }[];
  counts: Record<Outcome, number>;
};
type Page = { data: Member[]; totalPages: number; total: number };

const blankTarget: Target = { course: "", semester: "", classId: "" };
const field = "mt-2 block w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3";
const endpoint = "/api/authorized-members";

function ClassSelectors({ target, change, courses, semesters, classes }: {
  target: Target; change: (value: Target) => void;
  courses: Named[]; semesters: Semester[]; classes: ClassSection[];
}) {
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <label className="text-sm">Academic Course
        <select className={field} required value={target.course} onChange={(event) => change({ ...blankTarget, course: event.target.value })}>
          <option value="">Select a course</option>
          {courses.map((course) => <option key={course._id} value={course._id}>{course.name}</option>)}
        </select>
      </label>
      <label className="text-sm">Semester
        <select className={field} required disabled={!target.course} value={target.semester} onChange={(event) => change({ ...target, semester: event.target.value, classId: "" })}>
          <option value="">Select a semester</option>
          {semesters.filter((semester) => semester.course === target.course).map((semester) => <option key={semester._id} value={semester._id}>{semester.name}</option>)}
        </select>
      </label>
      <label className="text-sm">Class / Section
        <select className={field} required disabled={!target.semester} value={target.classId} onChange={(event) => change({ ...target, classId: event.target.value })}>
          <option value="">Select a class</option>
          {classes.filter((item) => item.course === target.course && item.semester === target.semester).map((item) => (
            <option key={item._id} value={item._id}>{item.name} · Section {item.section}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

export default function AuthorizedMembers() {
  const cache = useQueryClient();
  const [role, setRole] = useState<Role>("student");
  const [emails, setEmails] = useState("");
  const [target, setTarget] = useState(blankTarget);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState(blankTarget);
  const [approvedUserIds, setApprovedUserIds] = useState<string[]>([]);
  const courses = useQuery({ queryKey: ["academic", "courses"], enabled: role === "student",
    queryFn: async () => (await api.get<{ data: Named[] }>("/api/academic/courses")).data.data });
  const semesters = useQuery({ queryKey: ["academic", "semesters"], enabled: role === "student",
    queryFn: async () => (await api.get<{ data: Semester[] }>("/api/semester/getallsemester")).data.data });
  const classes = useQuery({ queryKey: ["academic", "classes"], enabled: role === "student",
    queryFn: async () => (await api.get<{ data: ClassSection[] }>("/api/class/getallclass")).data.data });
  const list = useQuery({ queryKey: ["authorized-members", role, search, page],
    queryFn: async () => (await api.get<Page>(endpoint, { params: { role, search, page } })).data });

  const refresh = () => cache.invalidateQueries({ queryKey: ["authorized-members"] });
  const preview = useMutation({ mutationFn: async (batch: Batch) => (await api.post<Result>(`${endpoint}/preview`, batch)).data });
  const confirm = useMutation({ mutationFn: async (batch: Batch) => (await api.post<Result>(`${endpoint}/confirm`, batch)).data, onSuccess: refresh });
  const update = useMutation({
    mutationFn: ({ id, revoke, ...fields }: { id: string; revoke?: boolean; classId?: string; state?: Member["state"] }) =>
      revoke ? api.delete(`${endpoint}/${id}`) : api.patch(`${endpoint}/${id}`, fields),
    onSuccess: () => { setEditing(null); return refresh(); },
  });
  const resetBatch = () => { preview.reset(); confirm.reset(); setApprovedUserIds([]); };
  const blocked = preview.isPending || confirm.isPending;
  const result = confirm.data ?? preview.data;
  const canReview = Boolean(!confirm.data && result?.rows.some((row) => row.account));
  const selectorData = { courses: courses.data ?? [], semesters: semesters.data ?? [], classes: classes.data ?? [] };
  const academicsError = role === "student" && (courses.error || semesters.error || classes.error);

  return (
    <section className="mx-auto min-w-0 max-w-6xl space-y-6">
      <h1>Authorized Members</h1>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Membership lists">
        {(["student", "teacher"] as const).map((item) => (
          <button key={item} type="button" disabled={blocked || update.isPending} aria-pressed={role === item}
            className={role === item ? "primary-link" : "secondary-link"} onClick={() => {
              setRole(item); setEmails(""); setPage(1); setSearch(""); setDraftSearch("");
              setEditing(null); update.reset(); resetBatch();
            }}>
            {item === "student" ? "Students" : "Teachers"}
          </button>
        ))}
      </div>

      <form id="bulk-authorize" className="experience-panel space-y-4" onSubmit={(event) => {
        event.preventDefault();
        confirm.reset();
        setApprovedUserIds([]);
        preview.mutate({ role, emails, ...(role === "student" && { classId: target.classId }) });
      }}>
        <h2 className="text-lg font-semibold">Authorize {role === "student" ? "students" : "teachers"}</h2>
        {academicsError && <p role="alert">{academicsError.message}</p>}
        <fieldset disabled={blocked} className="min-w-0 space-y-4">
          {role === "student" && <ClassSelectors {...selectorData} target={target} change={(value) => { setTarget(value); resetBatch(); }} />}
          <label className="block text-sm">Email addresses
            <textarea className={field} rows={5} maxLength={30000} required value={emails}
              onChange={(event) => { setEmails(event.target.value); resetBatch(); }} />
          </label>
          <p className="text-sm text-[var(--muted)]">Paste up to 100 addresses separated by new lines, commas, or semicolons.</p>
          <button className="secondary-link" type="submit">{preview.isPending ? "Checking…" : "Preview emails"}</button>
        </fieldset>
        {(preview.error || confirm.error) && <p role="alert">{(preview.error ?? confirm.error)?.message}</p>}
        {result && (
          <section className="min-w-0 space-y-3" aria-label="Authorization results">
            <h3 className="font-semibold">{confirm.data ? "Authorization results" : "Preview"}</h3>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-4" aria-live="polite">
              {(Object.keys(outcomeLabels) as Outcome[]).filter((key) => confirm.data || (key !== "saved" && key !== "failed")).map((key) => (
                <div key={key} className="rounded-lg border border-[var(--border)] p-2">
                  <dt>{outcomeLabels[key]}</dt><dd className="font-semibold">{result.counts[key]}</dd>
                </div>
              ))}
            </dl>
            <div className="max-h-64 space-y-3 overflow-y-auto rounded-lg border border-[var(--border)] p-3 text-sm" role="region" aria-label="Email results" tabIndex={0}>
              {(Object.keys(outcomeLabels) as Outcome[]).filter((status) => result.counts[status]).map((status) => (
                <section key={status}>
                  <h4 className="font-semibold">{outcomeLabels[status]}</h4>
                  <ul className="space-y-2">
                    {result.rows.filter((row) => row.status === status).map((row, index) => (
                      <li key={index} className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <span className="break-all">{row.email}</span>
                  <span>{outcomeLabels[row.status]}{row.alreadyRegistered && " · Already registered"}</span>
                  {!confirm.data && row.account && (
                    <label className="sm:col-span-2">
                      <input type="checkbox" className="mr-2" name="reviewed-account" value={row.account.id} disabled={blocked}
                        checked={approvedUserIds.includes(row.account.id)}
                        onChange={({ currentTarget: { checked, value } }) => setApprovedUserIds((ids) => (
                          checked ? [...ids, value] : ids.filter((id) => id !== value)
                        ))} />
                      Approve this existing account ({row.account.role ?? "unassigned"})
                      {row.account.faceBlocked && " · Claim blocked pending verification of face enrollment ownership"}
                    </label>
                  )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            {canReview && (
              <p className="text-sm text-[var(--muted)]">
                Approved account owners can use Resend verification email on the sign-in page to request a claim link.
              </p>
            )}
            {!confirm.data && preview.variables && (
              <button type="button" className="primary-link disabled:opacity-50"
                disabled={blocked || result.counts.valid + approvedUserIds.length === 0}
                onClick={() => {
                  if (!preview.variables) return;
                  const approvedAccounts = result.rows.flatMap(({ email, account }) => (
                    account && approvedUserIds.includes(account.id) ? [{ email, userId: account.id }] : []
                  ));
                  const newEmails = result.rows.filter(({ status }) => status === "valid").map(({ email }) => email);
                  confirm.mutate({ ...preview.variables, approvedAccounts, newEmails });
                }}>
                {confirm.isPending ? "Saving…" : `Authorize ${result.counts.valid + approvedUserIds.length} selected addresses`}
              </button>
            )}
          </section>
        )}
      </form>

      <section id="authorized-list" className="experience-panel min-w-0 space-y-4">
        <h2 className="text-lg font-semibold">Authorized {role === "student" ? "students" : "teachers"}</h2>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(draftSearch.trim()); }}>
          <label className="min-w-0 text-sm">Search by email prefix
            <input className={field} type="search" value={draftSearch} maxLength={254} onChange={(event) => setDraftSearch(event.target.value)} />
          </label>
          <button className="secondary-link" type="submit">Search</button>
        </form>
        {list.isPending && <p role="status">Loading authorizations…</p>}
        {list.error && <p role="alert">{list.error.message}</p>}
        {update.error && <p role="alert">{update.error.message}</p>}
        {editing && (
          <form className="space-y-3 rounded-lg border border-[var(--border)] p-4" aria-label="Edit class section" onSubmit={(event) => {
            event.preventDefault(); update.mutate({ id: editing, classId: editTarget.classId });
          }}>
            <h3 className="font-semibold">Change class section</h3>
            <ClassSelectors {...selectorData} target={editTarget} change={setEditTarget} />
            <div className="flex flex-wrap gap-2">
              <button className="primary-link" disabled={update.isPending}>Save class</button>
              <button className="secondary-link" type="button" disabled={update.isPending} onClick={() => { setEditing(null); update.reset(); }}>Cancel</button>
            </div>
          </form>
        )}
        {list.data?.data.length === 0 && <p>No authorizations found.</p>}
        {!!list.data?.data.length && (
          <div className="max-w-full overflow-x-auto" role="region" aria-label="Authorized members table" tabIndex={0}>
            <table className="w-full text-left text-sm">
              <thead><tr><th scope="col" className="p-2">Email</th>{role === "student" && <th scope="col" className="p-2">Class</th>}<th scope="col" className="p-2">Status</th><th scope="col" className="p-2">Actions</th></tr></thead>
              <tbody>{list.data.data.map((member) => {
                const classroom = member.classId;
                const editable = !member.revokedAt && !member.claimedAt && !member.claimStartedAt;
                const mayRevoke = member.state === "active" && (editable || Boolean(member.claimedAt));
                return (
                  <tr key={member._id} className="border-t border-[var(--border)]">
                    <td className="break-all p-2">{member.normalizedEmail}</td>
                    {role === "student" && <td className="p-2">{classroom ? `${classroom.name} · ${classroom.section}` : "Unavailable"}</td>}
                    <td className="p-2">{member.revokedAt ? "Revoked" : member.state === "inactive" ? "Inactive" : member.claimedAt ? "Registered" : member.claimStartedAt ? "Claim in progress" : member.approvedUserId ? "Approved · Awaiting claim" : "Pending"}</td>
                    <td className="p-2">{(editable || mayRevoke) && (
                      <div className="flex flex-wrap gap-2">
                        {editable && role === "student" && <button type="button" className="secondary-link" disabled={update.isPending} onClick={() => {
                          setEditing(member._id);
                          setEditTarget(classroom ? { course: classroom.course, semester: classroom.semester, classId: classroom._id } : blankTarget);
                          update.reset();
                        }}>Edit class</button>}
                        {mayRevoke && <button type="button" className="secondary-link" disabled={update.isPending}
                          onClick={() => {
                            const effect = member.claimedAt ? " Manage the current account role in People." : "";
                            if (window.confirm(`Revoke authorization for ${member.normalizedEmail}?${effect}`)) {
                              update.mutate({ id: member._id, revoke: true });
                            }
                          }}>Revoke authorization</button>}
                        {editable && member.state === "inactive" && <button type="button" className="secondary-link"
                          disabled={update.isPending} onClick={() => update.mutate({ id: member._id, state: "active" })}>Reactivate</button>}
                      </div>
                    )}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        {list.data && list.data.totalPages > 1 && (
          <nav className="flex flex-wrap items-center gap-3" aria-label="Authorized members pages">
            <button className="secondary-link disabled:opacity-50" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page} of {list.data.totalPages}</span>
            <button className="secondary-link disabled:opacity-50" disabled={page >= list.data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        )}
      </section>
    </section>
  );
}

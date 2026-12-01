'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { Search, Plus, Pencil, Trash2, UserCheck, X, Check } from 'lucide-react';
import type { Course } from './types';
import { useGetTeachers } from '@/features/user/hooks/useUserApi';
import { useGetCourses, useCreateCourse, useUpdateCourse, useDeleteCourse } from '@/features/course/hooks/useCourseApi';
import { useGetClasses } from '@/features/class/hooks/useClassApi';
import { useSemesters } from '@/features/semester/hooks/useSemesterApi';

/* ─── helpers ─────────────────────────────────────────────────────── */
const Avatar = ({ initials, color = 'from-[#279d98] to-[#56ebcf]' }: { initials: string; color?: string }) => (
  <div className={`w-7 h-7 rounded-full bg-gradient-to-br ${color} flex items-center justify-center text-[10px] font-bold text-white shrink-0`}>
    {initials}
  </div>
);

/* ─── empty course form ────────────────────────────────────────────── */

/* ─── modal ────────────────────────────────────────────────────────── */
interface ModalProps {
  mode: 'add' | 'edit' | 'assign';
  course: Course | null;
  backendClasses: { _id: string; id?: string; name?: string; section?: string; semester?: string | { _id: string } }[];
  backendTeachers: { _id: string; id?: string; name?: string; firstName?: string; lastName?: string; email?: string }[];
  backendSemesters: { _id: string; id?: string; name: string }[];
  onClose: () => void;
  onSave: (data: Omit<Course, '_id' | 'createdAt' | 'updatedAt'>) => void;
  onAssign: (courseId: string, teacherId: string | null) => void;
}

function CourseModal({ mode, course, backendClasses, backendTeachers, backendSemesters, onClose, onSave, onAssign }: ModalProps) {
  // Helpers to resolve names to backend IDs for the select inputs
  const getTeacherId = (val: string | null | undefined) => {
    if (!val) return null;
    const found = backendTeachers.find(t => t.name === val || t._id === val || t.id === val);
    return found?._id || found?.id || val;
  };

  const getClassId = (val: string | null | undefined) => {
    if (!val) return '';
    const found = backendClasses.find(c => c.section === val || c.name === val || c._id === val || c.id === val || `${c.section} ${c.name ? `(${c.name})` : ''}`.trim() === val);
    return found?._id || found?.id || val;
  };

  const getSemesterId = (val: string | null | undefined) => {
    if (!val) return '';
    const found = backendSemesters.find(s => s.name === val || s._id === val || s.id === val);
    return found?._id || found?.id || val;
  };

  const [form, setForm] = useState<Omit<Course, '_id' | 'createdAt' | 'updatedAt' | 'type'>>(
    course
      ? { code: course.code, name: course.name, class: getClassId(course.class), semester: getSemesterId(course.semester), teacher: getTeacherId(course.teacher) }
      : { code: '', name: '', class: '', semester: '', teacher: null }
  );
  // Separate state for type to avoid any closure / shadowing issues
  const [courseType, setCourseType] = useState<'compulsory' | 'elective'>(course?.type ?? 'compulsory');
  const [assignTeacher, setAssignTeacher] = useState<string | null>(getTeacherId(course?.teacher) ?? null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const trigger = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  const classSemester = (classId: string) => {
    const semester = backendClasses.find((item) => item._id === classId)?.semester;
    return typeof semester === "string" ? semester : semester?._id ?? "";
  };
  const selectedClassSemester = classSemester(form.class);

  const inputCls = 'w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.3)] rounded-lg px-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[rgba(112,225,204,0.4)] focus:bg-[var(--background)] transition-all';
  const labelCls = 'block text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] mb-1.5';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl" role="dialog" aria-modal="true" aria-labelledby="subject-editor-title" onKeyDown={(event) => { if (event.key === "Escape") onClose(); }}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[rgba(91,125,144,0.3)]">
          <div>
            <h2 id="subject-editor-title" className="text-base font-bold text-[var(--foreground)]">
              {mode === 'add' ? 'Add New Subject' : mode === 'edit' ? 'Edit Subject' : 'Assign Teacher'}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {mode === 'add' ? 'Fill in the details below' : mode === 'edit' ? `Editing ${course?.code}` : `Course: ${course?.code} – ${course?.name}`}
            </p>
          </div>
          <button ref={closeButton} aria-label="Close subject editor" onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface-secondary)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="px-6 py-5">
          {mode !== 'assign' ? (
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Subject Code</label>
                  <input className={inputCls} placeholder="e.g. CS301" value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} />
                </div>
                <div>
                  <label className={labelCls}>Class</label>
                  <select className={inputCls} value={form.class} onChange={e => setForm(f => ({ ...f, class: e.target.value, semester: classSemester(e.target.value) }))}>
                    <option value="">— Select Class —</option>
                    {backendClasses.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.section} {c.name ? `(${c.name})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelCls}>Subject Name</label>
                  <input className={inputCls} placeholder="e.g. Algorithm Design" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
                </div>
                <div>
                  <label className={labelCls}>Semester</label>
                  <select className={inputCls} value={form.semester} onChange={e => setForm(f => ({ ...f, semester: e.target.value }))}>
                    <option value="">— Select Semester —</option>
                    {backendSemesters.filter((semester) => !selectedClassSemester || semester._id === selectedClassSemester).map(s => (
                      <option key={s._id || s.id} value={s._id || s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {/* Course type toggle */}
              <div>
                <label className={labelCls}>Course Type</label>
                <div className="flex gap-2">
                  {(['compulsory', 'elective'] as const).map(typeOption => (
                    <button
                      key={typeOption}
                      type="button"
                      onClick={() => setCourseType(typeOption)}
                      className="flex-1 py-2 rounded-full text-xs font-semibold border transition-all"
                      style={{
                        color: courseType === typeOption ? (typeOption === 'compulsory' ? '#68fadd' : '#ffd966') : '#a3b5c2',
                        background: courseType === typeOption ? (typeOption === 'compulsory' ? 'rgba(104,250,221,0.15)' : 'rgba(255,217,102,0.15)') : 'rgba(91,125,144,0.1)',
                        borderColor: courseType === typeOption ? (typeOption === 'compulsory' ? '#68fadd' : '#ffd966') : 'rgba(91,125,144,0.3)',
                        boxShadow: courseType === typeOption ? `0 0 12px ${typeOption === 'compulsory' ? '#68fadd' : '#ffd966'}30` : 'none',
                      }}
                    >
                      {typeOption.charAt(0).toUpperCase() + typeOption.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelCls}>Assign Teacher</label>
                <select className={inputCls} value={form.teacher ?? ''} onChange={e => setForm(f => ({ ...f, teacher: e.target.value || null }))}>
                  <option value="">— Unassigned —</option>
                  {backendTeachers.map(teacher => (
                    <option key={teacher._id || teacher.id} value={teacher._id}>
                      {teacher.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            /* Assign Teacher mode */
            <div className="flex flex-col gap-3">
              <p className="text-xs text-[var(--muted)]">Select a teacher to assign to this course:</p>
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                <button
                  onClick={() => setAssignTeacher(null)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left ${
                    assignTeacher === null ? 'bg-[rgba(255,113,108,0.12)] text-[#ff716c]' : 'bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-secondary)]'}`}
                >
                  <div className="w-7 h-7 rounded-full bg-[#242434] flex items-center justify-center text-[10px] font-bold">—</div>
                  <div>
                    <div className="text-sm font-medium">Unassigned</div>
                    <div className="text-[11px] text-[var(--muted)]">Remove teacher from course</div>
                  </div>
                  {assignTeacher === null && <Check size={14} className="ml-auto" />}
                </button>
                {backendTeachers.map(t => (
                  <button
                    key={t._id || t.id}
                    onClick={() => setAssignTeacher(t._id || t.id || null)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all text-left ${
                      assignTeacher === (t._id || t.id) ? 'bg-[rgba(112,225,204,0.12)] text-[var(--primary)]' : 'bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-secondary)]'}`}
                  >
                    <Avatar initials={t.name ? t.name.charAt(0).toUpperCase() : '?'} />
                    <div>
                      <div className="text-sm font-medium">{t.name}</div>
                    </div>
                    {assignTeacher === (t._id || t.id) && <Check size={14} className="ml-auto" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all">
            Cancel
          </button>
          <button
            onClick={() => {
              if (mode === 'assign' && course) {
                onAssign(course._id, assignTeacher);
              } else {
                onSave({ ...form, type: courseType });
              }
            }}
            disabled={mode !== 'assign' && (!form.code.trim() || !form.name.trim() || !form.class)}
            className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none"
          >
            {mode === 'assign' ? 'Confirm Assign' : mode === 'add' ? 'Create Course' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── main page ────────────────────────────────────────────────────── */
export default function CoursesPage() {


  const { data: fetchedCourses, isPending } = useGetCourses();  
  const { mutate: createCourseMutate } = useCreateCourse();
  const { mutate: updateCourseMutate } = useUpdateCourse();
  const { mutate: deleteCourseMutate } = useDeleteCourse();
  const { data: fetchedClassesData } = useGetClasses();
  const { data: fetchedTeachersData } = useGetTeachers();
  const { data: fetchedSemestersData } = useSemesters();

  const backendClasses = useMemo(() => {
    if (!fetchedClassesData) return [];
    return Array.isArray(fetchedClassesData) ? fetchedClassesData : (fetchedClassesData.data || []);
  }, [fetchedClassesData]);

  const backendTeachers = useMemo(() => {
    if (!fetchedTeachersData) return [];
    return Array.isArray(fetchedTeachersData) ? fetchedTeachersData : (fetchedTeachersData.data || []);
  }, [fetchedTeachersData]);

  const backendSemesters = useMemo(() => {
    if (!fetchedSemestersData) return [];
    return fetchedSemestersData;
  }, [fetchedSemestersData]);
  
  const courses: Course[] = useMemo(() => {
    if (!fetchedCourses) return [];
    if (Array.isArray(fetchedCourses)) return fetchedCourses;
    if (fetchedCourses.courses && Array.isArray(fetchedCourses.courses)) return fetchedCourses.courses;
    if (fetchedCourses.data && Array.isArray(fetchedCourses.data)) return fetchedCourses.data;
    return [];
  }, [fetchedCourses]);

  const [search, setSearch]       = useState('');
  const [modal, setModal]         = useState<{ mode: 'add' | 'edit' | 'assign'; course: Course | null } | null>(null);
  const [deleteId, setDeleteId]   = useState<string | null>(null);

  const filtered = courses.filter(c => {
    return c.code.toLowerCase().includes(search.toLowerCase()) || c.name.toLowerCase().includes(search.toLowerCase());
  });


  /* CRUD handlers */
  const handleSave = (data: Omit<Course, '_id'>) => {
    if (modal?.mode === 'add') {
      createCourseMutate(data, {
        onSuccess: () => {
          setModal(null);
        }
      });
    } else if (modal?.mode === 'edit' && modal.course) {
      updateCourseMutate({ id: modal.course._id, body: data }, {
        onSuccess: () => {
          setModal(null);
        }
      });
    }
  };

  const handleAssign = (courseId: string, teacherId: string | null) => {
    updateCourseMutate({ id: courseId, body: { teacher: teacherId } }, {
      onSuccess: () => {
        setModal(null);
      }
    });
  };

  const handleDelete = (id: string) => {
    deleteCourseMutate(id, {
      onSuccess: () => {
        setDeleteId(null);
      }
    });
  };

  if (isPending) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[rgba(112,225,204,1)]"></div>
        <span className="ml-3 text-[var(--muted)] text-sm font-medium tracking-wide">Loading courses data...</span>
      </div>
    );
  }  

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">Subjects</h1>
          <p className="text-sm text-[var(--muted)] mt-1">Manage all courses and their assigned teachers</p>
        </div>
        <button
          onClick={() => setModal({ mode: 'add', course: null })}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all"
        >
          <Plus size={15} /> Add Subject
        </button>
      </div>

      {/* Stats chips */}
      <div className="flex gap-3 mb-5">
        <div className="bg-[var(--surface)] rounded-lg px-5 py-2.5 flex items-center gap-2.5">
          <span className="text-xl font-bold text-[var(--foreground)]">{courses.length}</span>
          <span className="text-xs text-[var(--muted)]">Total Courses</span>
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3 mb-5">
        <div className="relative max-w-xs w-full">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
          <input
            className="w-full bg-[var(--surface)] border border-transparent rounded-lg pl-9 pr-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:bg-[var(--surface-secondary)] focus:border-[rgba(112,225,204,0.25)] transition-all"
            placeholder="Search by code or name…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl bg-[var(--surface)] p-3 sm:p-6" tabIndex={0} role="region" aria-label="Subjects table">
        <table className="w-full border-separate border-spacing-y-1">
          <thead>
            <tr>
              {['Code', 'Subject Name', 'Type', 'Class', 'Assigned Teacher', 'Actions'].map(h => (
                <th key={h} className="text-left text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)] px-3 py-2.5">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(course => {
              return (
                <tr key={course._id} className="bg-[var(--surface)] hover:bg-[var(--surface-secondary)] transition-colors group">
                  <td className="px-3 py-3 rounded-l-lg">
                    <span className="font-semibold text-[var(--primary)] text-sm font-mono">{course.code}</span>
                  </td>
                  <td className="px-3 py-3 text-[13px] font-medium text-[var(--foreground)]">{course.name}</td>
                  <td className="px-3 py-3">
                    {course.type === 'elective' ? (
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[rgba(255,217,102,0.12)] text-[var(--success)] border border-[rgba(255,217,102,0.25)] uppercase tracking-wider">Elective</span>
                    ) : (
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[rgba(104,250,221,0.1)] text-[var(--success)] border border-[rgba(104,250,221,0.2)] uppercase tracking-wider">Compulsory</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {course.class ? (
                      <span className="text-xs font-medium px-2 py-1 rounded bg-[#242434] text-[var(--muted)]">
                        {course.class}
                      </span>
                    ) : (
                      <span className="text-xs font-medium px-2 py-1 rounded bg-[#242434] text-[var(--muted)]">Unassigned Class</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {course.teacher ? (
                      <div className="flex items-center gap-2">
                        <Avatar initials={course.teacher.charAt(0).toUpperCase()} />
                        <span className="text-[13px] text-[var(--foreground)]">{course.teacher}</span>
                      </div>
                    ) : (
                      <span className="text-[13px] text-[#ff716c] italic">Unassigned</span>
                    )}
                  </td>
                  <td className="px-3 py-3 rounded-r-lg">
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setModal({ mode: 'assign', course })}
                        title="Assign Teacher"
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[rgba(104,250,221,0.08)] text-[var(--success)] hover:bg-[rgba(104,250,221,0.15)] hover:scale-105 transition-all"
                      >
                        <UserCheck size={14} />
                      </button>
                      <button
                        onClick={() => setModal({ mode: 'edit', course })}
                        title="Edit"
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[rgba(112,225,204,0.08)] text-[var(--primary)] hover:bg-[rgba(112,225,204,0.15)] hover:scale-105 transition-all"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setDeleteId(course._id)}
                        title="Delete"
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[rgba(255,113,108,0.08)] text-[#ff716c] hover:bg-[rgba(255,113,108,0.15)] hover:scale-105 transition-all"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center py-12 text-[var(--muted)] text-sm">
                  No courses match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Course Modal */}
      {modal && (
        <CourseModal
          mode={modal.mode}
          course={modal.course}
          backendClasses={backendClasses}
          backendTeachers={backendTeachers}
          backendSemesters={backendSemesters}
          onClose={() => setModal(null)}
          onSave={handleSave}
          onAssign={handleAssign}
        />
      )}

      {/* Delete Confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setDeleteId(null)} />
          <div className="relative w-full max-w-sm bg-[var(--surface)] rounded-2xl p-6 border border-[rgba(255,113,108,0.15)] shadow-[0_24px_80px_rgba(0,0,0,0.6)]">
            <div className="w-12 h-12 rounded-full bg-[rgba(255,113,108,0.12)] flex items-center justify-center mx-auto mb-4">
              <Trash2 size={22} className="text-[#ff716c]" />
            </div>
            <h3 className="text-base font-bold text-[var(--foreground)] text-center">Delete Course?</h3>
            <p className="text-sm text-[var(--muted)] text-center mt-1 mb-5">
              This will permanently remove <span className="text-[var(--foreground)] font-semibold">{courses.find(c => c._id === deleteId)?.code}</span> and all related data.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] transition-all">
                Cancel
              </button>
              <button onClick={() => handleDelete(deleteId)} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[#ff716c] to-[#ff928c] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(255,113,108,0.3)] transition-all">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

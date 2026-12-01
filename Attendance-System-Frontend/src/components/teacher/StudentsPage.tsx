'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Search, Users, BookOpen, Loader2, AlertCircle,
  BarChart3, ChevronDown, GraduationCap, ShieldAlert,
} from 'lucide-react';
import { getCourses } from '@/api/course/getTeacherCourses';
import {
  getStudentsWithAttendance,
  StudentWithAttendance,
} from '@/api/enrollment/getStudentsWithAttendance';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Course {
  _id: string;
  name: string;
  code: string;
  class?: { name?: string; section?: string };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const pctColor = (p: number | null) =>
  p === null ? '#a3b5c2' : p >= 75 ? '#68fadd' : p >= 50 ? '#ff9800' : '#ff716c';

const pctGrad = (p: number | null) =>
  p === null
    ? 'linear-gradient(90deg,#3a3a50,#3a3a50)'
    : p >= 75
    ? 'linear-gradient(90deg,#56ebcf,#68fadd)'
    : p >= 50
    ? 'linear-gradient(90deg,#ff9800,#ffb74d)'
    : 'linear-gradient(90deg,#ff716c,#ff928c)';

const initials = (s: StudentWithAttendance['student']) =>
  `${s.firstName?.[0] ?? ''}${s.lastName?.[0] ?? ''}`.toUpperCase();

// ─── Sub-components ───────────────────────────────────────────────────────────
const AttendancePill = ({ pct }: { pct: number | null }) => (
  <span
    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold"
    style={{
      color: pctColor(pct),
      backgroundColor: pct === null ? 'rgba(171,169,185,0.1)' : pct >= 75 ? 'rgba(104,250,221,0.12)' : pct >= 50 ? 'rgba(255,152,0,0.12)' : 'rgba(255,113,108,0.12)',
    }}
  >
    <BarChart3 size={10} /> {pct !== null ? `${pct}%` : 'N/A'}
  </span>
);

const SkeletonRow = () => (
  <tr className="bg-[var(--surface)] animate-pulse">
    {Array.from({ length: 6 }).map((_, i) => (
      <td key={i} className={`px-3 py-3 ${i === 0 ? 'rounded-l-lg' : i === 5 ? 'rounded-r-lg' : ''}`}>
        <div className="h-4 bg-[#242434] rounded w-full" />
      </td>
    ))}
  </tr>
);

// ─── Course Selector ──────────────────────────────────────────────────────────
interface CourseSelectorProps {
  courses: Course[];
  selected: Course | null;
  onSelect: (c: Course) => void;
  loading: boolean;
}
const CourseSelector = ({ courses, selected, onSelect, loading }: CourseSelectorProps) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        disabled={loading}
        className="flex items-center gap-2.5 bg-[var(--surface)] border border-[rgba(91,125,144,0.4)] rounded-xl px-4 py-2.5 text-sm text-[var(--foreground)] hover:border-[rgba(112,225,204,0.3)] hover:bg-[var(--surface-secondary)] transition-all min-w-[260px]"
      >
        <BookOpen size={15} className="text-[var(--primary)] shrink-0" />
        <span className="flex-1 text-left truncate">
          {loading
            ? 'Loading courses…'
            : selected
            ? `${selected.code} — ${selected.name}`
            : 'Select a course'}
        </span>
        <ChevronDown size={14} className={`text-[var(--muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && courses.length > 0 && (
        <div className="absolute top-full mt-1.5 left-0 w-full bg-[var(--surface-secondary)] border border-[rgba(91,125,144,0.4)] rounded-xl shadow-[0_8px_32px_rgba(0,0,0,0.4)] z-50 overflow-hidden">
          {courses.map(c => (
            <button
              key={c._id}
              onClick={() => { onSelect(c); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-4 py-3 text-sm hover:bg-[#242434] transition-colors text-left ${
                selected?._id === c._id ? 'bg-[rgba(112,225,204,0.1)] text-[var(--primary)]' : 'text-[var(--foreground)]'
              }`}
            >
              <span className="font-mono text-[11px] text-[var(--primary)] shrink-0 w-14">{c.code}</span>
              <span className="flex-1 truncate">{c.name}</span>
              {c.class && (
                <span className="text-[11px] text-[var(--muted)] shrink-0">
                  {[c.class.name, c.class.section].filter(Boolean).join(' · ')}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function StudentsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);

  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [students, setStudents] = useState<StudentWithAttendance[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'All' | 'Good' | 'Defaulter'>('All');

  // Fetch teacher's courses on mount
  useEffect(() => {
    const load = async () => {
      try {
        setCoursesLoading(true);
        const res = await getCourses();
        const data: Course[] = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setCourses(data);
      } catch (e) {
        setCoursesError(e instanceof Error ? e.message : 'Failed to load courses');
      } finally {
        setCoursesLoading(false);
      }
    };
    load();
  }, []);

  // Fetch students when a course is selected
  const loadStudents = useCallback(async (course: Course) => {
    setStudentsLoading(true);
    setStudentsError(null);
    setStudents([]);
    try {
      const data = await getStudentsWithAttendance(course._id);
      setStudents(data);
    } catch (e) {
      setStudentsError(e instanceof Error ? e.message : 'Failed to load students');
    } finally {
      setStudentsLoading(false);
    }
  }, []);

  const handleCourseSelect = (course: Course) => {
    setSelectedCourse(course);
    setSearch('');
    setFilter('All');
    loadStudents(course);
  };

  // Filtered students
  const filtered = students.filter(s => {
    const name = `${s.student.firstName} ${s.student.lastName}`.toLowerCase();
    const matchSearch = name.includes(search.toLowerCase()) || s.student.email.toLowerCase().includes(search.toLowerCase());
    const matchFilter =
      filter === 'All' ? true :
      filter === 'Defaulter' ? s.isDefaulter :
      !s.isDefaulter;
    return matchSearch && matchFilter;
  });

  // Summary stats
  const totalStudents = students.length;
  const defaulterCount = students.filter(s => s.isDefaulter).length;
  const goodCount = students.filter(s => !s.isDefaulter && s.attendancePercentage !== null).length;
  const avgPct = students.length > 0
    ? Math.round(students.filter(s => s.attendancePercentage !== null).reduce((a, s) => a + (s.attendancePercentage ?? 0), 0) / (students.filter(s => s.attendancePercentage !== null).length || 1))
    : null;

  return (
    <div>
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">Students</h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            {selectedCourse
              ? `${selectedCourse.code} · ${selectedCourse.name}`
              : 'Select a course to view enrolled students'}
          </p>
        </div>

        {/* Course selector */}
        <CourseSelector
          courses={courses}
          selected={selectedCourse}
          onSelect={handleCourseSelect}
          loading={coursesLoading}
        />
      </div>

      {/* ── Course error ─────────────────────────────────────────────────── */}
      {coursesError && (
        <div className="flex items-center gap-2 text-[#ff716c] text-sm bg-[rgba(255,113,108,0.08)] border border-[rgba(255,113,108,0.2)] rounded-xl px-4 py-3 mb-6">
          <AlertCircle size={16} /> {coursesError}
        </div>
      )}

      {/* ── Empty state: no course selected ─────────────────────────────── */}
      {!selectedCourse && !coursesLoading && (
        <div className="flex flex-col items-center justify-center h-64 text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[rgba(112,225,204,0.1)] flex items-center justify-center">
            <BookOpen size={28} className="text-[var(--primary)]" />
          </div>
          <div>
            <div className="text-[var(--foreground)] font-semibold text-lg">Select a Course</div>
            <div className="text-sm text-[var(--muted)] mt-1">Choose a course from the dropdown above to see enrolled students and their attendance.</div>
          </div>
        </div>
      )}

      {/* ── Stats row ────────────────────────────────────────────────────── */}
      {selectedCourse && !studentsLoading && students.length > 0 && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: 'Enrolled',    value: totalStudents,         color: '#70e1cc', icon: <Users size={18} /> },
            { label: 'Good Standing', value: goodCount,           color: '#68fadd', icon: <GraduationCap size={18} /> },
            { label: 'Defaulters',  value: defaulterCount,        color: '#ff716c', icon: <ShieldAlert size={18} /> },
            { label: 'Avg Attendance', value: avgPct !== null ? `${avgPct}%` : '—', color: '#818cf8', icon: <BarChart3 size={18} /> },
          ].map(s => (
            <div key={s.label} className="relative overflow-hidden bg-[var(--surface)] rounded-xl p-4 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="absolute inset-0 opacity-[0.06] rounded-xl" style={{ background: `radial-gradient(ellipse at top left, ${s.color}, transparent)` }} />
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${s.color}18`, color: s.color }}>
                  {s.icon}
                </div>
                <span className="text-xs text-[var(--muted)] font-medium">{s.label}</span>
              </div>
              <div className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Search + filter ───────────────────────────────────────────────── */}
      {selectedCourse && (
        <div className="flex items-center gap-3 mb-5">
          <div className="relative max-w-xs w-full">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
            <input
              className="w-full bg-[var(--surface)] border border-transparent rounded-lg pl-9 pr-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:bg-[var(--surface-secondary)] focus:border-[rgba(112,225,204,0.25)] transition-all"
              placeholder="Search by name or email…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="flex bg-[var(--surface)] rounded-[10px] p-1 gap-1">
            {(['All', 'Good', 'Defaulter'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-all ${
                  filter === f ? 'bg-[#242434] text-[var(--foreground)]' : 'text-[var(--muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Students loading ─────────────────────────────────────────────── */}
      {studentsLoading && (
        <div className="bg-[var(--surface)] rounded-xl p-6">
          <div className="flex items-center gap-2 text-[var(--muted)] text-sm mb-4">
            <Loader2 size={15} className="animate-spin" /> Loading students…
          </div>
          <table className="w-full border-separate border-spacing-y-1">
            <tbody>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}</tbody>
          </table>
        </div>
      )}

      {/* ── Students error ───────────────────────────────────────────────── */}
      {!studentsLoading && studentsError && (
        <div className="flex flex-col items-center justify-center h-48 gap-3 text-center">
          <AlertCircle size={22} className="text-[#ff716c]" />
          <div className="text-[var(--foreground)] font-semibold">Failed to load students</div>
          <div className="text-sm text-[var(--muted)]">{studentsError}</div>
          <button
            onClick={() => selectedCourse && loadStudents(selectedCourse)}
            className="mt-1 px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--surface)] border border-[rgba(91,125,144,0.4)] text-[var(--foreground)] hover:bg-[var(--surface-secondary)] transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Table ────────────────────────────────────────────────────────── */}
      {!studentsLoading && !studentsError && selectedCourse && (
        <div className="bg-[var(--surface)] rounded-xl p-6">
          {students.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-center gap-3">
              <Users size={24} className="text-[var(--muted)]" />
              <div className="text-[var(--foreground)] font-semibold">No students enrolled</div>
              <div className="text-sm text-[var(--muted)]">No active enrollments found for this course.</div>
            </div>
          ) : (
            <>
              <table className="w-full border-separate border-spacing-y-1">
                <thead>
                  <tr>
                    {['#', 'Student', 'Email', 'Lectures Attended', 'Attendance %', 'Status'].map(h => (
                      <th key={h} className="text-left text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)] px-3 py-2.5">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s, i) => (
                    <tr key={s.enrollmentId} className="bg-[var(--surface)] hover:bg-[var(--surface-secondary)] transition-colors">
                      <td className="px-3 py-3 text-xs text-[var(--muted)] rounded-l-lg">{i + 1}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#279d98] to-[#56ebcf] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                            {initials(s.student)}
                          </div>
                          <span className="text-sm font-medium text-[var(--foreground)]">
                            {s.student.firstName} {s.student.lastName}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-[13px] text-[var(--muted)]">{s.student.email}</td>
                      <td className="px-3 py-3 text-[13px] text-[var(--muted)]">
                        {s.totalLectures > 0
                          ? <><span className="font-semibold text-[var(--foreground)]">{s.present}</span> / {s.totalLectures}</>
                          : <span className="text-[var(--muted)]">No lectures yet</span>}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-[#242434] rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${s.attendancePercentage ?? 0}%`,
                                background: pctGrad(s.attendancePercentage),
                              }}
                            />
                          </div>
                          <AttendancePill pct={s.attendancePercentage} />
                        </div>
                      </td>
                      <td className="px-3 py-3 rounded-r-lg">
                        {s.attendancePercentage === null ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[rgba(171,169,185,0.12)] text-[var(--muted)]">
                            No Data
                          </span>
                        ) : s.isDefaulter ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[rgba(255,113,108,0.12)] text-[#ff716c]">
                            <ShieldAlert size={10} /> Defaulter
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[rgba(104,250,221,0.12)] text-[var(--success)]">
                            ✓ Good Standing
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}

                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-10 text-[var(--muted)] text-sm">
                        No students match your search / filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="flex items-center justify-between mt-4 pt-4 border-t border-[rgba(91,125,144,0.3)]">
                <div className="text-xs text-[var(--muted)]">
                  Showing {filtered.length} of {students.length} students
                </div>
                {selectedCourse?.class && (
                  <div className="text-xs text-[var(--muted)]">
                    Class: {[selectedCourse.class.name, selectedCourse.class.section].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

"use client";
export const dynamic = "force-dynamic";
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen, Search, ChevronRight, Users, Layers,
  BarChart3, Star, Loader2, AlertCircle, GraduationCap,
} from 'lucide-react';
import { getCourses } from '@/api/course/getTeacherCourses';

// ─── API shape returned by /api/course/mycourses ──────────────────────────────
interface ApiCourse {
  _id: string;
  name: string;
  code: string;
  type: 'compulsory' | 'elective';
  class?: {
    name?: string;
    section?: string;
  };
  semester?: {
    name?: string;
    status?: string;
  };
  createdAt?: string;
}

// ─── Sub-components ───────────────────────────────────────────────────────────
const TypeBadge = ({ type }: { type: string }) => {
  const isElective = type === 'elective';
  return (
    <span
      className="px-2 py-0.5 rounded-md text-[10px] font-semibold border"
      style={{
        color: isElective ? '#ff9800' : '#70e1cc',
        backgroundColor: isElective ? 'rgba(255,152,0,0.1)' : 'rgba(112,225,204,0.1)',
        borderColor: isElective ? 'rgba(255,152,0,0.2)' : 'rgba(112,225,204,0.15)',
      }}
    >
      {isElective ? 'Elective' : 'Compulsory'}
    </span>
  );
};

const SemesterBadge = ({ status }: { status?: string }) => {
  if (!status) return null;
  const isActive = status === 'active';
  return (
    <span
      className="px-2 py-0.5 rounded-md text-[10px] font-semibold border"
      style={{
        color: isActive ? '#68fadd' : '#a3b5c2',
        backgroundColor: isActive ? 'rgba(104,250,221,0.1)' : 'rgba(171,169,185,0.1)',
        borderColor: isActive ? 'rgba(104,250,221,0.15)' : 'rgba(171,169,185,0.15)',
      }}
    >
      {isActive ? '● Active' : '○ Inactive'}
    </span>
  );
};

// ─── Loading skeleton ─────────────────────────────────────────────────────────
const CourseCardSkeleton = () => (
  <div className="bg-[var(--surface)] rounded-2xl p-6 border border-[rgba(91,125,144,0.2)] animate-pulse">
    <div className="flex items-start justify-between mb-4">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#242434]" />
        <div>
          <div className="h-3 w-16 bg-[#242434] rounded mb-2" />
          <div className="h-4 w-32 bg-[#242434] rounded" />
        </div>
      </div>
    </div>
    <div className="h-3 w-40 bg-[#242434] rounded mb-4" />
    <div className="flex gap-2 mb-4">
      <div className="h-5 w-20 bg-[#242434] rounded" />
      <div className="h-5 w-16 bg-[#242434] rounded" />
    </div>
    <div className="pt-3 border-t border-[rgba(91,125,144,0.3)]">
      <div className="h-3 w-24 bg-[#242434] rounded" />
    </div>
  </div>
);

export default function MyCoursesPage() {
  const [courses, setCourses] = useState<ApiCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const fetchCourses = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await getCourses();
        // API returns { success: true, data: [...] }
        const data: ApiCourse[] = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setCourses(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load courses.');
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, []);

  const filtered = courses.filter(
    c =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.code.toLowerCase().includes(search.toLowerCase()),
  );

  const compulsoryCount = courses.filter(c => c.type === 'compulsory').length;
  const electiveCount = courses.filter(c => c.type === 'elective').length;

  return (
    <div>
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight leading-tight">
            My Courses
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Browse your assigned courses, drill into classes &amp; rosters.
          </p>
        </div>
        {!loading && !error && (
          <div className="flex items-center gap-2 text-[13px] text-[var(--muted)] bg-[var(--surface)] px-4 py-2 rounded-full border border-[rgba(91,125,144,0.3)]">
            <BookOpen size={14} /> {courses.length} course{courses.length !== 1 ? 's' : ''} assigned
          </div>
        )}
      </div>

      {/* ── Summary stats ──────────────────────────────────────────────────── */}
      {!loading && !error && courses.length > 0 && (
        <div className="grid grid-cols-3 gap-4 mb-7">
          {[
            { label: 'Total Courses', value: courses.length, color: '#70e1cc', icon: <BookOpen size={18} /> },
            { label: 'Compulsory', value: compulsoryCount, color: '#818cf8', icon: <GraduationCap size={18} /> },
            { label: 'Elective', value: electiveCount, color: '#ff9800', icon: <BarChart3 size={18} /> },
          ].map(s => (
            <div key={s.label} className="relative overflow-hidden bg-[var(--surface)] rounded-xl p-5 hover:-translate-y-0.5 transition-transform duration-200">
              <div className="absolute inset-0 opacity-[0.06] rounded-xl" style={{ background: `radial-gradient(ellipse at top left, ${s.color}, transparent)` }} />
              <div className="flex items-center gap-3 mb-3">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: `${s.color}18`, color: s.color }}>
                  {s.icon}
                </div>
                <span className="text-xs text-[var(--muted)] font-medium">{s.label}</span>
              </div>
              <div className="text-[32px] font-bold text-[var(--foreground)] tracking-tight">{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Search ─────────────────────────────────────────────────────────── */}
      {!loading && !error && courses.length > 0 && (
        <div className="relative max-w-sm mb-6">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search courses by name or code…"
            className="w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.35)] rounded-xl pl-9 pr-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[rgba(112,225,204,0.3)] focus:bg-[var(--surface-secondary)] transition-all"
          />
        </div>
      )}

      {/* ── Loading ─────────────────────────────────────────────────────────── */}
      {loading && (
        <div>
          <div className="flex items-center gap-2 text-[var(--muted)] text-sm mb-6">
            <Loader2 size={16} className="animate-spin" /> Loading your courses…
          </div>
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
            {Array.from({ length: 4 }).map((_, i) => <CourseCardSkeleton key={i} />)}
          </div>
        </div>
      )}

      {/* ── Error ───────────────────────────────────────────────────────────── */}
      {!loading && error && (
        <div className="flex flex-col items-center justify-center h-52 text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[rgba(255,113,108,0.12)] flex items-center justify-center">
            <AlertCircle size={22} className="text-[#ff716c]" />
          </div>
          <div className="text-[var(--foreground)] font-semibold">Failed to load courses</div>
          <div className="text-sm text-[var(--muted)]">{error}</div>
          <button
            onClick={() => window.location.reload()}
            className="mt-1 px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--surface)] border border-[rgba(91,125,144,0.4)] text-[var(--foreground)] hover:bg-[var(--surface-secondary)] transition-colors"
          >
            Try again
          </button>
        </div>
      )}

      {/* ── Course grid ────────────────────────────────────────────────────── */}
      {!loading && !error && (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
          {filtered.map(course => (
            <Link
              key={course._id}
              href={`/teacher/courses/${course._id}`}
              className="group relative overflow-hidden bg-[var(--surface)] rounded-2xl p-6 border border-[rgba(91,125,144,0.2)] hover:border-[rgba(112,225,204,0.25)] hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(39,157,152,0.15)] transition-all duration-200 block"
            >
              {/* glow */}
              <div
                className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-2xl"
                style={{ background: 'radial-gradient(ellipse at top left, rgba(112,225,204,0.06), transparent 70%)' }}
              />

              {/* top row */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-gradient-to-br from-[rgba(112,225,204,0.2)] to-[rgba(39,157,152,0.15)] text-[var(--primary)] border border-[rgba(112,225,204,0.15)] shrink-0">
                    <BookOpen size={20} />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold tracking-widest uppercase text-[var(--primary)] mb-0.5">
                      {course.code}
                    </div>
                    <div className="text-[15px] font-semibold text-[var(--foreground)] leading-tight group-hover:text-white transition-colors">
                      {course.name}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[var(--muted)] group-hover:text-[var(--primary)] transition-colors mt-1 shrink-0">
                  <ChevronRight size={18} />
                </div>
              </div>

              {/* class & section */}
              {course.class && (
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--muted)] mb-4">
                  <Layers size={12} />
                  {[course.class.name, course.class.section].filter(Boolean).join(' – ')}
                </div>
              )}

              {/* badges row */}
              <div className="flex gap-1.5 flex-wrap mb-4">
                <TypeBadge type={course.type} />
                {course.semester && (
                  <>
                    {course.semester.name && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[rgba(129,140,248,0.1)] text-[#818cf8] border border-[rgba(129,140,248,0.15)]">
                        {course.semester.name}
                      </span>
                    )}
                    <SemesterBadge status={course.semester.status} />
                  </>
                )}
              </div>

              {/* footer */}
              <div className="flex items-center justify-between pt-3 border-t border-[rgba(91,125,144,0.3)]">
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
                  <Users size={12} className="text-[var(--success)]" />
                  View details
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  {course.createdAt
                    ? `Added ${new Date(course.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`
                    : ''}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* ── Empty states ────────────────────────────────────────────────────── */}
      {!loading && !error && courses.length === 0 && (
        <div className="flex flex-col items-center justify-center h-52 text-center gap-3">
          <div className="w-12 h-12 rounded-full bg-[rgba(112,225,204,0.1)] flex items-center justify-center">
            <BookOpen size={22} className="text-[var(--primary)]" />
          </div>
          <div className="text-[var(--foreground)] font-semibold">No courses assigned yet</div>
          <div className="text-sm text-[var(--muted)]">Courses assigned to you will appear here.</div>
        </div>
      )}

      {!loading && !error && courses.length > 0 && filtered.length === 0 && (
        <div className="flex flex-col items-center justify-center h-48 text-center">
          <Star size={28} className="text-[var(--muted)] mb-3" />
          <div className="text-[var(--foreground)] font-semibold">No courses found</div>
          <div className="text-sm text-[var(--muted)] mt-1">Try a different search term.</div>
        </div>
      )}
    </div>
  );
}

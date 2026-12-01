'use client';

import React, { useState, useMemo } from 'react';
import {
  Search, Plus, Pencil, Trash2, Eye, MapPin, X,
  Check, Users,
} from 'lucide-react';
import type { ClassItem, Course, Student } from './types';
// import { STUDENTS } from './mockData'; // Keeping dummy students as there wasn't an API provided for them
import { useGetClasses, useCreateClass, useUpdateClass, useDeleteClass } from '@/features/class/hooks/useClassApi';
import { useGetStudents } from '@/features/user/hooks/useUserApi';
import { useGetCourses } from '@/features/course/hooks/useCourseApi';

/* ─── helpers ──────────────────────────────────────────────────────── */

const getCourse = (courses: Course[], courseRef: ClassItem["courses"][number] | undefined) => {
  if (!courseRef) return undefined;
  const idValue = typeof courseRef === 'string' ? courseRef : (courseRef._id || courseRef.id);
  return courses.find(c => c._id === idValue);
};

const Avatar = ({ initials }: { initials: string }) => (
  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#279d98] to-[#56ebcf] flex items-center justify-center text-[10px] font-bold text-white shrink-0">
    {initials}
  </div>
);

const inputCls = 'w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.3)] rounded-lg px-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[rgba(112,225,204,0.4)] focus:bg-[var(--background)] transition-all';
const labelCls = 'block text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] mb-1.5';
const sectionHdrCls = 'text-[10px] font-semibold tracking-widest uppercase text-[var(--muted)] mb-3 pt-1';

/* ─── empty form ───────────────────────────────────────────────────── */
const emptyClass = (): Omit<ClassItem, 'id'> => ({
  _id: '',
  name: '',
  latitude: 28.6139,
  longitude: 77.2090,
  radius: 50,
  students: [],
  courses:[],
  section:''
});

/* ─── Class Modal ──────────────────────────────────────────────────── */
interface ModalProps {
  mode: 'add' | 'edit' | 'view';
  cls: ClassItem | null;
  courses: Course[];
  students: Student[];
  isPending?: boolean;
  onClose: () => void;
  onSave: (data: Omit<ClassItem, 'id'>) => void
}
function ClassModal({ mode, cls, courses, students, isPending, onClose, onSave }: ModalProps) {
  const [form, setForm] = useState<Omit<ClassItem, 'id'>>(
    cls
      ? { section: cls.section, _id: cls._id, name: cls.name, latitude: cls.latitude, longitude: cls.longitude, radius: cls.radius, students: [...cls.students],courses: [...cls.courses] }
      : emptyClass()
  );
  const [studentSearch, setStudentSearch] = useState('');

  const readOnly = mode === 'view';

  const toggleStudent = (id: string) => {
    if (readOnly) return;
    setForm((f) => ({
      ...f,      
      students: f.students.includes(id)
        ? f.students.filter((s: string) => s !== id)
        : [...f.students, id],
    }));
  };

  const filteredStudents = students.filter(s => {
    const matchesSearch = s.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
                          s.email?.toLowerCase().includes(studentSearch.toLowerCase());
    if (readOnly) {
      return matchesSearch && form.students.includes(s._id);
    }
    return matchesSearch;
  });

  console.log(filteredStudents);
  
  const isValid = form.section.trim() && form.courses.length > 0 && form.name.trim();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-2xl bg-[var(--surface)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.6)] border border-[rgba(112,225,204,0.08)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-[rgba(91,125,144,0.3)] shrink-0">
          <div>
            <h2 className="text-base font-bold text-[var(--foreground)]">
              {mode === 'add' ? 'Create New Class' : mode === 'edit' ? 'Edit Class' : 'Class Details'}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {mode === 'view' ? `${cls?.name} — ${cls?.section}` : 'Configure all class settings below'}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface-secondary)] text-[var(--muted)] hover:text-[var(--foreground)] transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Body — scrollable */}
        <div className="overflow-y-auto px-6 py-5 flex-1">
          <div className="grid grid-cols-2 gap-x-5 gap-y-4">

            {/* Section */}
            <div>
              <label className={labelCls}>Section / Class Name</label>
              <input className={inputCls} placeholder="e.g. A or Morning Batch" value={form.section}
                onChange={e => !readOnly && setForm(f => ({ ...f, section: e.target.value }))} readOnly={readOnly} />
            </div>

            {/* Course */}
            <div>
              <label className={labelCls}>Course</label>
              {readOnly ? (
                <div className={inputCls + ' cursor-default'}>
                  {getCourse(courses, form.courses?.[0])
                    ? `${getCourse(courses, form.courses[0])!.code} — ${getCourse(courses, form.courses[0])!.name}`
                    : '—'}
                </div>
              ) : (
                <select className={inputCls} 
                  value={getCourse(courses, form.courses[0])?._id ?? ""}
                  onChange={e => {
                    const selectedCourse = courses.find(c => c._id === e.target.value);
                    setForm(f => ({ ...f, courses: selectedCourse ? [selectedCourse] : [] }));
                  }}>
                  <option value="">— Select Course —</option>
                  {courses.map(c => <option key={c._id} value={c._id}>{c.code} — {c.name}</option>)}
                </select>
              )}
            </div>

            {/* Classroom */}
            <div className="col-span-2">
              <label className={labelCls}>Classroom / Room Name</label>
              <input className={inputCls} placeholder="e.g. Room 201 or Lab 404" value={form.name}
                onChange={e => !readOnly && setForm(f => ({ ...f, name: e.target.value }))} readOnly={readOnly} />
            </div>

            {/* GPS */}
            <div className="col-span-2">
              <p className={sectionHdrCls}>📍 GPS Coordinates</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Latitude</label>
                  <input type="number" step="0.0001" className={inputCls} value={form.latitude}
                    onChange={e => !readOnly && setForm(f => ({ ...f, lat: parseFloat(e.target.value) || 0 }))} readOnly={readOnly} />
                </div>
                <div>
                  <label className={labelCls}>Longitude</label>
                  <input type="number" step="0.0001" className={inputCls} value={form.longitude}
                    onChange={e => !readOnly && setForm(f => ({ ...f, lng: parseFloat(e.target.value) || 0 }))} readOnly={readOnly} />
                </div>
                <div>
                  <label className={labelCls}>Radius (m)</label>
                  <input type="number" min={10} max={500} className={inputCls} value={form.radius}
                    onChange={e => !readOnly && setForm(f => ({ ...f, radius: parseInt(e.target.value) || 50 }))} readOnly={readOnly} />
                </div>
              </div>

              {/* GPS Preview card */}
              <div className="mt-3 bg-[var(--surface)] rounded-xl p-4 flex items-center gap-4 border border-[rgba(91,125,144,0.2)]">
                <div className="w-12 h-12 rounded-xl bg-[rgba(104,250,221,0.08)] flex items-center justify-center shrink-0">
                  <MapPin size={22} className="text-[var(--success)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[var(--foreground)] mb-1">{form.name || 'Classroom Location'}</div>
                  <div className="text-[11px] text-[var(--muted)] font-mono truncate">
                    {form.latitude.toFixed(4)}°N, {form.longitude.toFixed(4)}°E &nbsp;·&nbsp; radius: <span className="text-[var(--success)]">{form.radius}m</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[10px] text-[var(--muted)] uppercase tracking-widest">Coverage</div>
                  <div className="text-sm font-bold text-[var(--success)]">~{Math.round(Math.PI * form.radius * form.radius)} m²</div>
                </div>
              </div>
            </div>

            {/* Students */}
            <div className="col-span-2">
              <p className={sectionHdrCls}>👥 Assign Students <span className="text-[var(--primary)] normal-case tracking-normal font-bold">{form.students.length}</span> selected</p>
              {!readOnly && (
                <div className="relative mb-2">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
                  <input
                    className="w-full bg-[var(--surface)] border border-[rgba(91,125,144,0.3)] rounded-lg pl-8 pr-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[rgba(112,225,204,0.3)] transition-all"
                    placeholder="Search students…"
                    value={studentSearch}
                    onChange={e => setStudentSearch(e.target.value)}
                  />
                </div>
              )}


              <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                {filteredStudents.map(s => {
                  const selected = form.students.includes(s._id);
                  return (
                    <button
                      key={s._id}
                      onClick={() => toggleStudent(s._id)}
                      disabled={readOnly}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all text-left ${
                        selected
                          ? 'bg-[rgba(112,225,204,0.1)] text-[var(--primary)]'
                          : 'bg-[var(--surface)] text-[var(--muted)] hover:bg-[var(--surface-secondary)] disabled:hover:bg-[var(--surface)]'
                      }`}
                    >
                      <Avatar initials={s.name.charAt(0)} />
                      <div className="flex-1">
                        <div className="text-[13px] font-medium">{s.name}</div>
                      </div>
                      {selected && <Check size={14} className="shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

          </div>
        </div>

        {/* Footer */}
        {!readOnly && (
          <div className="px-6 pb-6 pt-4 border-t border-[rgba(91,125,144,0.2)] shrink-0 flex gap-3">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all">
              Cancel
            </button>
            <button
              onClick={() => isValid && !isPending && onSave(form)}
              disabled={!isValid || isPending}
              className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none flex items-center justify-center gap-2"
            >
              {isPending && <div className="w-4 h-4 rounded-full border-2 border-[var(--border)] border-t-white animate-spin" />}
              {mode === 'add' ? 'Create Class' : 'Save Changes'}
            </button>
          </div>
        )}
        {readOnly && (
          <div className="px-6 pb-6 pt-4 border-t border-[rgba(91,125,144,0.2)] shrink-0">
            <button onClick={onClose} className="w-full py-2.5 rounded-lg text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all">
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── main page ────────────────────────────────────────────────────── */
export default function ClassesPage() {
  const { data: classesData, isPending } = useGetClasses(); 
  const { data: studentsData, isPending: isStudentsPending } = useGetStudents();
  const { data: coursesData, isPending: isCoursesPending } = useGetCourses();

  // Parse students from the API hook
  const students = useMemo(() => {
    const rawStudents = Array.isArray(studentsData) ? studentsData : (studentsData?.data || []);
    if (!Array.isArray(rawStudents)) return [];
    
    return rawStudents.map((s: { _id: string; firstName?: string; lastName?: string; name?: string; email?: string }) => ({
      _id: s._id,
      name: s.firstName ? `${s.firstName} ${s.lastName || ''}`.trim() : (s.name || s.email?.split('@')[0] || 'Unknown'),
      email: s.email || ''
    })) as Student[];
  }, [studentsData]);

  const [search, setSearch]     = useState('');
  const [modal, setModal]       = useState<{ mode: 'add' | 'edit' | 'view'; cls: ClassItem | null } | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const classes = useMemo(() => {
    if (!Array.isArray(classesData)) return [];
    type ApiClass = Omit<ClassItem, "students"> & { students?: (string | { _id: string })[] };
    return classesData.map((item: ApiClass): ClassItem => ({
      ...item,
      section: item.section ?? "",
      name: item.name ?? "",
      latitude: item.latitude ?? 0,
      longitude: item.longitude ?? 0,
      radius: item.radius ?? 50,
      students: (item.students ?? []).map((student) => typeof student === "string" ? student : student._id),
      courses: item.courses ?? [],
    }));
  }, [classesData]);

  const courses = useMemo(() => {
    if (!coursesData) return [];
    let rawCourses = [];
    if (Array.isArray(coursesData)) rawCourses = coursesData;
    else if (coursesData.courses && Array.isArray(coursesData.courses)) rawCourses = coursesData.courses;
    else if (coursesData.data && Array.isArray(coursesData.data)) rawCourses = coursesData.data;
    
    if (!Array.isArray(rawCourses)) return [];
    
    return rawCourses.map((c: Course) => ({
      _id: c._id,
      code: c.code,
      name: c.name,
      teacher: c.teacher,
      class: c.class
    })) as Course[];
  }, [coursesData]);



  const filtered = classes.filter(cls => {
    const course = getCourse(courses, cls.courses?.[0]);
    return (
      cls.section.toLowerCase().includes(search.toLowerCase()) ||
      cls.name.toLowerCase().includes(search.toLowerCase()) ||
      course?.code.toLowerCase().includes(search.toLowerCase()) ||
      course?.name.toLowerCase().includes(search.toLowerCase())
    );
  });
  



  

  const createClassMutation = useCreateClass();
  const updateClassMutation = useUpdateClass();
  const deleteClassMutation = useDeleteClass();

  const handleSave = (data: Omit<ClassItem, 'id'>) => {
    if (modal?.mode === 'add') {
      const createData = { section: data.section, name: data.name, latitude: data.latitude, longitude: data.longitude, radius: data.radius, students: data.students, courses: data.courses };
      createClassMutation.mutate(createData, {
        onSuccess: () => {
          setModal(null);
        },
        onError: (error) => {
          console.error("Failed to create class:", error);
        }
      });
    } else if (modal?.mode === 'edit' && modal.cls) {
      const updateData = { section: data.section, name: data.name, latitude: data.latitude, longitude: data.longitude, radius: data.radius, students: data.students, courses: data.courses };
      updateClassMutation.mutate({ id: modal.cls._id, data: updateData }, {
        onSuccess: () => {
          setModal(null);
        },
        onError: (error) => {
          console.error("Failed to update class:", error);
        }
      });
    }
  };

  const handleDelete = (id: string) => {
    deleteClassMutation.mutate(id, {
      onSuccess: () => {
        setDeleteId(null);
      },
      onError: (error) => {
        console.error("Failed to delete class:", error);
        setDeleteId(null);
      }
    });
  };

  if (isPending || isStudentsPending || isCoursesPending) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[rgba(112,225,204,1)]"></div>
        <span className="ml-3 text-[var(--muted)] text-sm font-medium tracking-wide">Loading classes data...</span>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[28px] font-bold text-[var(--foreground)] tracking-tight">Classes</h1>
          <p className="text-sm text-[var(--muted)] mt-1">Create and manage class sections with GPS and student assignments</p>
        </div>
        <button
          onClick={() => setModal({ mode: 'add', cls: null })}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all"
        >
          <Plus size={15} /> Create Class
        </button>
      </div>
m
      {/* Stats */}
      <div className="flex gap-3 mb-5">
        {[
          { label: 'Total Classes',    value: classes.length,                                    color: 'text-[var(--foreground)]' },
          { label: 'Unique Courses',   value: new Set(classes.map(c => typeof c.courses?.[0] === 'string' ? c.courses[0] : c.courses?.[0]?._id).filter(Boolean)).size,          color: 'text-[var(--primary)]' },
          { label: 'Students Assigned',value: new Set(classes.flatMap(c => c.students)).size,     color: 'text-[var(--success)]' },
          { label: 'GPS Configured',   value: classes.filter(c => c.latitude && c.longitude).length,          color: 'text-[#ff9800]' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-[var(--surface)] rounded-lg px-5 py-2.5 flex items-center gap-2.5">
            <span className={`text-xl font-bold ${color}`}>{value}</span>
            <span className="text-xs text-[var(--muted)]">{label}</span>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="mb-5">
        <div className="relative max-w-xs w-full">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
          <input
            className="w-full bg-[var(--surface)] border border-transparent rounded-lg pl-9 pr-3 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:bg-[var(--surface-secondary)] focus:border-[rgba(112,225,204,0.25)] transition-all"
            placeholder="Search by section, course, room…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-[var(--surface)] rounded-xl p-6">
        <table className="w-full border-separate border-spacing-y-1">
          <thead>
            <tr>
              {['Section', 'Course', 'Classroom', 'Students', 'GPS', 'Actions'].map(h => (
                <th key={h} className="text-left text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)] px-3 py-2.5">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map(cls => {
              const course = getCourse(courses, cls.courses?.[0]);              
              return (
                <tr key={cls._id} className="bg-[var(--surface)] hover:bg-[var(--surface-secondary)] transition-colors">
                  {/* Section */}
                  <td className="px-3 py-3 rounded-l-lg">
                    <span className="font-semibold text-[var(--primary)] text-sm">Section {cls.section}</span>
                  </td>

                  {/* Course */}
                  <td className="px-3 py-3">
                    {course ? (
                      <div>
                        <div className="text-[13px] font-medium text-[var(--foreground)]">{course.code}</div>
                        <div className="text-[11px] text-[var(--muted)] mt-0.5">{course.name}</div>
                      </div>
                    ) : <span className="text-[var(--muted)] text-sm">—</span>}
                  </td>

                  {/* Schedule */}
                  {/* <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      <CalendarDays size={12} className="text-[var(--muted)] shrink-0" />
                      <span className="text-[12px] text-[var(--foreground)]">{cls.schedule.days.join(', ')}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Clock size={12} className="text-[var(--muted)] shrink-0" />
                      <span className="text-[12px] text-[var(--muted)]">{cls.schedule.from} – {cls.schedule.to}</span>
                    </div>
                  </td> */}

                  {/* Classroom */}
                  <td className="px-3 py-3">
                    <span className="text-[13px] text-[var(--foreground)]">{cls.name}</span>
                  </td>

                  {/* Students */}
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
                      <Users size={13} className="text-[var(--success)]" />
                      <span className="font-semibold text-[var(--foreground)]">{cls.students.length}</span>
                    </div>
                  </td>

                  {/* GPS */}
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1.5">
                      <MapPin size={13} className="text-[var(--success)] shrink-0" />
                      <div>
                        <div className="text-[11px] font-mono text-[var(--muted)]">{cls.latitude.toFixed(3)}°, {cls.longitude.toFixed(3)}°</div>
                        <div className="text-[11px] text-[var(--success)]">{cls.radius}m radius</div>
                      </div>
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="px-3 py-3 rounded-r-lg">
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => setModal({ mode: 'view', cls })}
                        title="View"
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[var(--surface-secondary)] text-[var(--muted)] hover:text-[var(--foreground)] hover:scale-105 transition-all"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        onClick={() => setModal({ mode: 'edit', cls })}
                        title="Edit"
                        className="w-8 h-8 flex items-center justify-center rounded-lg bg-[rgba(112,225,204,0.08)] text-[var(--primary)] hover:bg-[rgba(112,225,204,0.15)] hover:scale-105 transition-all"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        onClick={() => setDeleteId(cls._id)}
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
                <td colSpan={7} className="text-center py-12 text-[var(--muted)] text-sm">
                  No classes match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Class Modal */}
      {modal && (
        <ClassModal
          mode={modal.mode}
          cls={modal.cls}
          courses={courses}
          students={students}
          isPending={createClassMutation.isPending || updateClassMutation.isPending}
          onClose={() => setModal(null)}
          onSave={handleSave}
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
            <h3 className="text-base font-bold text-[var(--foreground)] text-center">Delete Class?</h3>
            <p className="text-sm text-[var(--muted)] text-center mt-1 mb-5">
              This will permanently remove <span className="text-[var(--foreground)] font-semibold">Section {classes.find(c => c._id === deleteId)?.section}</span> and its student assignments.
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
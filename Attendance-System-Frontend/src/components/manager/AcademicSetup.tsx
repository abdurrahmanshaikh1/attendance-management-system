"use client";
import {useState,type FormEvent} from "react";
import {useQuery,useMutation,useQueryClient} from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import api from "@/config/axios";
type Item={_id:string;name:string;code?:string;course?:string;semester?:string;teacher?:string;startDate?:string;endDate?:string;status?:string;courses?: { _id:string;name:string }[];section?:string;latitude?:number;longitude?:number;radius?:number};
type Person={_id:string;name:string};
const input="mt-2 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3";
const config={courses:{title:"Academic courses",url:"/api/academic/courses",create:"/api/academic/courses"},semesters:{title:"Semesters",url:"/api/semester/getallsemester",create:"/api/semester/create"},classes:{title:"Classes",url:"/api/class/getallclass",create:"/api/class/create"}};
export default function AcademicSetup({kind}:{kind:keyof typeof config}){
 const [review, setReview] = useState<Record<string, unknown> | null>(null);
 const params=useSearchParams();
 const cache=useQueryClient();const [editing,setEditing]=useState<Item|null>(null);const [open,setOpen]=useState(params.get("action")==="create");const [course,setCourse]=useState("");const [semester,setSemester]=useState("");const [confirm,setConfirm]=useState<Item|null>(null);const [search,setSearch]=useState("");const c=config[kind];
 const list=useQuery({queryKey:["academic",kind],queryFn:async()=>(await api.get<{data:Item[]}>(c.url)).data.data});
 const courses=useQuery({queryKey:["academic","courses"],queryFn:async()=>(await api.get<{data:Item[]}>(config.courses.url)).data.data});
 const semesters=useQuery({queryKey:["academic","semesters"],queryFn:async()=>(await api.get<{data:Item[]}>(config.semesters.url)).data.data,enabled:kind==="classes"});
 const teachers=useQuery({queryKey:["academic","teachers"],queryFn:async()=>(await api.get<{data:Person[]}>("/api/auth/allteachers")).data.data,enabled:kind==="classes"});
 const refresh=()=>{cache.invalidateQueries({queryKey:["academic"]});cache.invalidateQueries({queryKey:["manager-summary"]});cache.invalidateQueries({queryKey:["semesters"]});cache.invalidateQueries({queryKey:["classes"]});};
 const save=useMutation({mutationFn:async(data:Record<string,unknown>)=>{const url=editing?._id?kind==="courses"?`/api/academic/courses/${editing._id}`:kind==="semesters"?`/api/academic/semesters/${editing._id}`:`/api/class/update/${editing._id}`:c.create;return editing?._id?api.patch(url,data):api.post(url,data);},onSuccess:()=>{setOpen(false);setEditing(null);refresh();}});
 const remove=useMutation({mutationFn:(row:Item)=>api.delete(kind==="courses"?`/api/academic/courses/${row._id}`:kind==="semesters"?`/api/academic/semesters/${row._id}`:`/api/class/delete/${row._id}`),onSuccess:()=>{setConfirm(null);refresh();}});
 const status=useMutation({mutationFn:({id,status}:{id:string;status:string})=>api.patch(`/api/semester/update/${id}`,{status}),onSuccess:refresh});
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const data:Record<string,unknown>=Object.fromEntries(new FormData(e.currentTarget));if(kind!=="courses")data.course=course;if(kind==="classes"){data.semester=semester;for(const field of ["latitude","longitude","radius"])data[field]=Number(data[field]);if(!data.teacher)data.teacher=null;}if(kind === "classes") setReview(data); else save.mutate(data);}
 function form(row:Item|null){setReview(null);setEditing(row);setCourse(row?.course||"");setSemester(row?.semester||"");save.reset();setOpen(true);}
 const error=list.error||courses.error||semesters.error||teachers.error||save.error||remove.error||status.error;
 return <section className="mx-auto max-w-6xl space-y-6"><header className="flex flex-wrap items-center justify-between gap-4"><div><p className="eyebrow">ACADEMIC FOUNDATION</p><h1>{c.title}</h1><p className="mt-3 text-sm text-[var(--muted)]">Course → Semester → Class → Subjects & teachers → Timetable → Enrollments</p></div><button className="primary-link" onClick={()=>form(null)}>Create {kind==="courses"?"course":kind==="semesters"?"semester":"class"}</button></header>{error&&<p role="alert">{error.message}</p>}
 {open&&<form hidden={!!review} onSubmit={submit} className="experience-panel space-y-4" key={editing?._id||"new"}><h2 className="text-xl">{editing?"Edit":"Create"} {kind==="classes"?"class":kind.slice(0,-1)}</h2><div className="grid gap-4 md:grid-cols-2"><label>Name<input name="name" required defaultValue={editing?.name} className={input}/></label>{kind==="courses"&&<label>Course code<input name="code" required defaultValue={editing?.code} placeholder="BTECH" className={input}/></label>}
 {kind!=="courses"&&<label>Academic course<select required value={course} onChange={e=>{setCourse(e.target.value);setSemester("");}} className={input}><option value="">Select a course</option>{courses.data?.map(r=><option key={r._id} value={r._id}>{r.name}</option>)}</select></label>}
 {kind==="semesters"&&<><label>Start date<input required name="startDate" type="date" defaultValue={editing?.startDate?.slice(0,10)} className={input}/></label><label>End date<input required name="endDate" type="date" defaultValue={editing?.endDate?.slice(0,10)} className={input}/></label></>}
 {kind==="classes"&&<><label>Semester<select required value={semester} onChange={e=>setSemester(e.target.value)} className={input}><option value="">Select a semester</option>{semesters.data?.filter(r=>r.course===course).map(r=><option key={r._id} value={r._id}>{r.name}</option>)}</select></label><label>Class teacher<select name="teacher" defaultValue={editing?.teacher||""} className={input}><option value="">Assign later</option>{teachers.data?.map(r=><option key={r._id} value={r._id}>{r.name}</option>)}</select></label><label>Section<input name="section" required defaultValue={editing?.section||"A"} className={input}/></label><label>Default radius (metres)<input name="radius" type="number" min="10" max="500" required defaultValue={editing?.radius||50} className={input}/></label><label>Campus latitude<input name="latitude" type="number" step="any" min="-90" max="90" required defaultValue={editing?.latitude} className={input}/></label><label>Campus longitude<input name="longitude" type="number" step="any" min="-180" max="180" required defaultValue={editing?.longitude} className={input}/></label></>}
 </div><p className="text-sm text-[var(--muted)]">{kind==="classes"?"Teachers capture the actual classroom GPS location when starting QR attendance. Assign subjects after creating this class.":kind==="courses"?"Create this course independently. No class or semester is required.":"Only classes within this course can use this semester."}</p><div className="flex gap-3"><button disabled={save.isPending} className="primary-link">{save.isPending?"Saving...":kind==="classes"?"Review class":"Save"}</button><button type="button" className="secondary-link" onClick={()=>setOpen(false)}>Cancel</button></div></form>}

 {open && review && <section className="experience-panel space-y-4" aria-label="Review class">
   <h2 className="text-xl font-semibold">Review class</h2>
   <p className="text-[var(--muted)]">Check the academic assignment and classroom location before saving.</p>
   <dl className="grid gap-4 sm:grid-cols-2">
     {[
       ["Class name", review.name],
       ["Academic course", courses.data?.find(row => row._id === review.course)?.name],
       ["Semester", semesters.data?.find(row => row._id === review.semester)?.name],
       ["Section", review.section],
       ["Teacher", teachers.data?.find(row => row._id === review.teacher)?.name || "Assign later"],
       ["Attendance radius", String(review.radius) + " metres"],
       ["Latitude", review.latitude],
       ["Longitude", review.longitude],
     ].map(([label, value]) => <div key={String(label)}><dt className="text-sm text-[var(--muted)]">{String(label)}</dt><dd className="mt-1 font-medium">{String(value ?? "")}</dd></div>)}
   </dl>
   <div className="flex gap-3">
     <button className="primary-link" disabled={save.isPending} onClick={() => save.mutate(review)}>{save.isPending ? "Saving class..." : editing ? "Save changes" : "Create class"}</button>
     <button className="secondary-link" disabled={save.isPending} onClick={() => {
       setReview(null);
     }}>Edit details</button>
     <button className="secondary-link" disabled={save.isPending} onClick={() => { setOpen(false); setReview(null); }}>Cancel</button>
   </div>
 </section>}
 <label className="block text-sm">Search {kind}<input value={search} onChange={e=>setSearch(e.target.value)} className={input}/></label>{list.isPending&&<p role="status">Loading academic records...</p>}
 <div className="grid gap-4 lg:grid-cols-2">{list.data?.filter(r=>r.name.toLowerCase().includes(search.toLowerCase())).map(row=><article key={row._id} className="experience-panel"><h2 className="text-xl font-semibold">{row.name}</h2><p className="mt-2 text-sm text-[var(--muted)]">{row.code||courses.data?.find(c=>c._id===row.course)?.name||"Legacy record: select its academic course to link it."}</p>{row.startDate&&<p className="mt-2 text-sm">{row.startDate.slice(0,10)} to {row.endDate?.slice(0,10)} · {row.status}</p>}{kind==="classes" && <details className="mt-4"><summary>Class details and assignments</summary><dl className="grid gap-2 py-3"><dt>Semester</dt><dd>{semesters.data?.find(s=>s._id===row.semester)?.name || "Unassigned"}</dd><dt>Class teacher</dt><dd>{teachers.data?.find(t=>t._id===row.teacher)?.name || "Unassigned"}</dd><dt>Section</dt><dd>{row.section}</dd><dt>Subjects</dt><dd>{row.courses?.map(s=>s.name).join(", ") || "No subjects assigned"}</dd><dt>Attendance location</dt><dd>{row.latitude}, {row.longitude} ? {row.radius} m</dd></dl><Link className="secondary-link" href={`/manager/enrollments?classId=${row._id}`}>Manage enrollments</Link></details>}<div className="mt-4 flex flex-wrap gap-3"><button className="secondary-link" onClick={()=>form(row)}>Edit</button><button className="secondary-link" onClick={()=>setConfirm(row)}>Delete</button>{kind==="semesters"&&<select aria-label={`Status of ${row.name}`} disabled={status.isPending} value={row.status} onChange={e=>status.mutate({id:row._id,status:e.target.value})} className="rounded-lg bg-[var(--surface)] p-2">{["upcoming","active","completed"].map(s=><option key={s}>{s}</option>)}</select>}</div></article>)}</div>{list.data?.length===0&&<p className="experience-panel">No {kind} yet. Create your first record above.</p>}
 {confirm&&<div className="experience-panel" role="alertdialog" aria-label="Confirm deletion"><p>Delete {confirm.name}? Records with dependencies are protected.</p><div className="mt-4 flex gap-3"><button disabled={remove.isPending} className="primary-link" onClick={()=>remove.mutate(confirm)}>Confirm deletion</button><button className="secondary-link" onClick={()=>setConfirm(null)}>Cancel</button></div></div>}
 </section>;
}

"use client";
import React, {useState,useId} from "react";
import {Eye,EyeOff} from "lucide-react";
interface LabelInputProps extends React.InputHTMLAttributes<HTMLInputElement>{label?:string;type:string;placeholder:string;error?:string}
const LabelInput=React.forwardRef<HTMLInputElement,LabelInputProps>(({label,type,id,placeholder,error,className="",...rest},ref)=>{
 const generated=useId();const inputId=id||generated;const [visible,setVisible]=useState(false);
 return <div className="auth-field flex w-full flex-col gap-2"><label htmlFor={inputId} className="text-sm font-medium text-[var(--muted)]">{label}</label><div className="relative"><input {...rest} id={inputId} ref={ref} type={type==="password"&&visible?"text":type} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error?inputId+"-error":undefined} className={"w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-base text-[var(--foreground)] "+(type==="password"?"pr-14 ":"")+className}/>{type==="password"&&<button type="button" className="icon-button absolute right-2 top-2" aria-label={visible?"Hide password":"Show password"} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>}</div>{error&&<span id={inputId+"-error"} className="text-sm text-[#ffaaa5]">{error}</span>}</div>;
});
LabelInput.displayName="LabelInput";
export default LabelInput;

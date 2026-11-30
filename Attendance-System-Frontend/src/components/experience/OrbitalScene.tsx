"use client";
import { useRef } from "react";
import { ScanFace, ShieldCheck } from "lucide-react";
export default function OrbitalScene({ compact = false }: { compact?: boolean }) {
  const scene = useRef<HTMLDivElement>(null);
  return <div ref={scene} className={`orbital-scene ${compact ? "compact" : ""}`} aria-hidden="true"
    onPointerMove={(event) => {
      if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const rect = event.currentTarget.getBoundingClientRect();
      scene.current?.style.setProperty("--rx", `${(event.clientY - rect.top - rect.height / 2) / 45}deg`);
      scene.current?.style.setProperty("--ry", `${(event.clientX - rect.left - rect.width / 2) / 45}deg`);
    }} onPointerLeave={() => { scene.current?.style.setProperty("--rx", "0deg"); scene.current?.style.setProperty("--ry", "0deg"); }}>
    <div className="orbital-grid"/><div className="orbital-object"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/><div className="orbital-core"><ScanFace size={76} strokeWidth={1}/></div><div className="satellite satellite-one"/><div className="satellite satellite-two"/></div>
    {!compact && <><div className="scene-caption"><ShieldCheck size={17}/><span>Presence, verified.</span></div><span className="scene-coordinate">CONNECTED CAMPUS / HUMAN FIRST</span></>}
  </div>;
}

"use client";

import { useEffect, useRef, useState } from "react";

type FaceApi = typeof import("face-api.js");
let models: Promise<FaceApi> | undefined;
function loadModels() {
  models ??= import("face-api.js").then(async (faceapi) => {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return faceapi;
  }).catch((error) => { models = undefined; throw error; });
  return models;
}

export default function FaceCapture({ onCapture }: { onCapture: (descriptor: number[]) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(false);
  const [camera, setCamera] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stream.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function start() {
    setBusy(true);
    setError("");
    try {
      await loadModels();
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (!mounted.current || !video.current) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      video.current.srcObject = next;
      setCamera(true);
    } catch {
      setError("Unable to start the camera. Check your camera permissions and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function capture() {
    if (!video.current) return;
    setBusy(true);
    setError("");
    try {
      const faceapi = await loadModels();
      const faces = await faceapi.detectAllFaces(video.current, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks().withFaceDescriptors();
      if (faces.length !== 1) {
        setError("Keep exactly one face in frame and try again.");
        return;
      }
      onCapture(Array.from(faces[0].descriptor));
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      setCamera(false);
      setCaptured(true);
    } catch {
      setError("The face photo could not be captured. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <video ref={video} autoPlay muted playsInline aria-label="Face capture preview" className={camera ? "aspect-video w-full rounded-xl bg-black object-cover" : "hidden"} />
      <button type="button" disabled={busy} onClick={camera ? capture : start}
        className="rounded-lg border border-current px-3 py-2 text-sm font-semibold disabled:opacity-50">
        {busy ? "Working…" : camera ? "Capture face" : captured ? "Capture again" : "Start camera"}
      </button>
      {captured && <p role="status" className="text-sm">Face captured.</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}

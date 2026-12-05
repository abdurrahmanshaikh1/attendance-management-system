"use client";

import { useRef, useState } from "react";
import { captureCameraFrame, useCamera } from "@/hooks/useCamera";

type FaceApi = typeof import("face-api.js");
let models: Promise<FaceApi> | undefined;
function loadModels() {
  models ??= import("face-api.js").then(async (faceapi) => {
    faceapi.env.monkeyPatch({
      createCanvasElement: () => document.createElement("canvas"),
      fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(12000) }),
    });
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri("/models"),
      faceapi.nets.faceLandmark68Net.loadFromUri("/models"),
      faceapi.nets.faceRecognitionNet.loadFromUri("/models"),
    ]);
    return faceapi;
  }).catch((error) => { models = undefined; throw error; });
  return models;
}

export default function FaceCapture({ onCapture }: { onCapture: (descriptor: number[] | null) => void }) {
  const { video, status, error: cameraError, start, stop } = useCamera("user");
  const capturePending = useRef(false);
  const [captured, setCaptured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function openCamera() {
    setError("");
    setCaptured(false);
    onCapture(null);
    void start();
  }

  async function capture() {
    const source = video.current?.srcObject;
    if (status !== "ready" || !source || capturePending.current) return;
    capturePending.current = true;
    setBusy(true);
    setError("");
    try {
      const frame = captureCameraFrame(video.current);
      let faceapi;
      try {
        faceapi = await loadModels();
      } catch {
        if (video.current?.srcObject === source) {
          setError("Face verification could not load. Check your connection and capture again.");
        }
        return;
      }
      if (video.current?.srcObject !== source) return;
      const faces = await faceapi.detectAllFaces(frame, new faceapi.TinyFaceDetectorOptions())
        .withFaceLandmarks().withFaceDescriptors();
      if (video.current?.srcObject !== source) return;
      if (faces.length !== 1) {
        setError(faces.length ? "Keep only your face in the frame." : "No face was detected. Face the camera in a well-lit area and try again.");
        return;
      }
      const descriptor = Array.from(faces[0].descriptor);
      if (descriptor.length !== 128 || !descriptor.every(Number.isFinite) || !descriptor.some((value) => value !== 0)) {
        setError("A usable face could not be captured. Improve the lighting and try again.");
        return;
      }
      onCapture(descriptor);
      stop();
      setCaptured(true);
    } catch {
      if (video.current?.srcObject === source) setError("The face photo could not be captured. Try again.");
    } finally {
      capturePending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <video ref={video} muted playsInline aria-label="Face capture preview" className={status === "idle" ? "hidden" : "aspect-video w-full rounded-xl bg-black object-contain"} />
      <button type="button" disabled={busy || status === "opening"} onClick={status === "ready" ? capture : openCamera}
        className="rounded-lg border border-current px-3 py-2 text-sm font-semibold disabled:opacity-50">
        {busy ? "Working…" : status === "opening" ? "Opening camera…" : status === "ready" ? "Capture face" : captured ? "Capture again" : "Start camera"}
      </button>
      {status !== "idle" && <button type="button" className="ml-3 text-sm" onClick={stop}>Close camera</button>}
      {captured && <p role="status" className="text-sm">Face captured.</p>}
      {(cameraError || error) && <p role="alert" className="text-sm">{cameraError || error}</p>}
    </div>
  );
}

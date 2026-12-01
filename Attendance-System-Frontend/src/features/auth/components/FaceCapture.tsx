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

function cameraErrorMessage(error: unknown) {
  switch (error instanceof DOMException ? error.name : undefined) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access was blocked. Allow Camera for this site in your browser and check your device’s camera privacy settings, then try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No usable camera was found. Check that your camera is connected and enabled, then try again.";
    case "NotReadableError":
    case "AbortError":
      return "The camera could not be opened. Close any other apps or tabs using it, then try again.";
    default:
      return "The camera could not be started. Reload this page and try again.";
  }
}

export default function FaceCapture({ onCapture }: { onCapture: (descriptor: number[] | null) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(false);
  const [camera, setCamera] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);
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
    const mediaDevices = navigator.mediaDevices;
    if (!window.isSecureContext) {
      setError("Camera access requires HTTPS or localhost. Open the app at a secure address and try again.");
      return;
    }
    if (!mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable in this browser. Open the app in a browser with camera support.");
      return;
    }

    setBusy(true);
    setError("");
    setCaptured(false);
    setPreviewReady(false);
    onCapture(null);
    try {
      try {
        await loadModels();
      } catch {
        setError("Face verification could not load. Check your connection and try again.");
        return;
      }

      const next = await mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      if (!mounted.current || !video.current) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = next;
      video.current.srcObject = next;
      setCamera(true);
    } catch (error) {
      setError(cameraErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function capture() {
    if (!video.current?.videoWidth) return;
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
      video.current.srcObject = null;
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
      <video ref={video} autoPlay muted playsInline onPlaying={() => setPreviewReady(true)} aria-label="Face capture preview" className={camera ? "aspect-video w-full rounded-xl bg-black object-cover" : "hidden"} />
      <button type="button" disabled={busy || (camera && !previewReady)} onClick={camera ? capture : start}
        className="rounded-lg border border-current px-3 py-2 text-sm font-semibold disabled:opacity-50">
        {busy ? "Working…" : camera ? "Capture face" : captured ? "Capture again" : "Start camera"}
      </button>
      {captured && <p role="status" className="text-sm">Face captured.</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}

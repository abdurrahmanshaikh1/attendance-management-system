"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Facing = "user" | "environment";
type CameraStatus = "idle" | "opening" | "ready";
type CameraRequest = {
  video: HTMLVideoElement;
  controller: AbortController;
  timer: ReturnType<typeof setTimeout>;
  stream?: MediaStream;
};

function cameraErrorMessage(error: unknown) {
  switch (error instanceof Error ? error.name : undefined) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access was blocked. Allow camera access for this site and try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No usable camera was found. Check that your camera is connected and enabled.";
    case "AbortError":
    case "NotReadableError":
      return "The camera could not be opened. Close other apps or tabs using it and try again.";
    default:
      return "The camera preview could not start. Check your camera and try again.";
  }
}

function hasFrame(video: HTMLVideoElement) {
  return video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0 && video.videoHeight > 0;
}

function waitForFrame(video: HTMLVideoElement, signal: AbortSignal) {
  if (hasFrame(video)) return Promise.resolve();
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<void>((resolve, reject) => {
    const events = ["loadeddata", "playing", "resize"];
    function cleanup() {
      for (const event of events) video.removeEventListener(event, ready);
      signal.removeEventListener("abort", abort);
    }
    function ready() {
      if (!hasFrame(video)) return;
      cleanup();
      resolve();
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    for (const event of events) video.addEventListener(event, ready);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export function captureCameraFrame(video: HTMLVideoElement | null) {
  if (!video || !hasFrame(video)) throw new Error("Wait for a clear camera preview.");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 640 / video.videoWidth, 1280 / video.videoHeight);
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The camera image could not be captured.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export function useCamera(facing: Facing) {
  const video = useRef<HTMLVideoElement>(null);
  const current = useRef<CameraRequest | null>(null);
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [error, setError] = useState("");

  const release = useCallback(() => {
    const request = current.current;
    if (!request) return;
    current.current = null;
    clearTimeout(request.timer);
    request.controller.abort();
    if (request.stream && request.video.srcObject === request.stream) request.video.srcObject = null;
    request.stream?.getTracks().forEach((track) => track.stop());
  }, []);

  const stop = useCallback(() => {
    release();
    setStatus("idle");
    setError("");
  }, [release]);

  useEffect(() => release, [release]);

  async function start() {
    const element = video.current;
    if (!element || current.current) return;
    setError("");
    if (!window.isSecureContext) {
      setError("Open the app over HTTPS to use the camera.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable in this browser. Try a browser that supports cameras.");
      return;
    }

    const controller = new AbortController();
    const request: CameraRequest = {
      video: element,
      controller,
      timer: setTimeout(() => {
        if (current.current !== request) return;
        stop();
        setError("The camera did not start in time. Check the permission prompt and try again.");
      }, 20000),
    };
    current.current = request;
    setStatus("opening");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (current.current !== request || video.current !== element) {
        stream.getTracks().forEach((track) => track.stop());
        if (current.current === request) stop();
        return;
      }
      request.stream = stream;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener("ended", () => {
          if (current.current !== request) return;
          stop();
          setError("The camera disconnected. Reconnect it or check permission, then try again.");
        }, { signal: controller.signal });
      }
      element.srcObject = stream;
      await element.play();
      await waitForFrame(element, controller.signal);
      if (current.current !== request) return;
      clearTimeout(request.timer);
      setStatus("ready");
    } catch (failure) {
      if (current.current !== request) return;
      stop();
      setError(cameraErrorMessage(failure));
    }
  }

  return { video, status, error, start, stop };
}

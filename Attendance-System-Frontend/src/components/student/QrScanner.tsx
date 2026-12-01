"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import jsQR from "jsqr";
import { Camera, X, CheckCircle2, AlertTriangle, QrCode } from "lucide-react";

interface QrScannerProps {
  onScan: (token: string) => void;
}

export default function QrScanner({ onScan }: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const mounted = useRef(false);

  const [active, setActive] = useState(false);
  const [scanned, setScanned] = useState("");
  const [error, setError] = useState("");
  const [opening, setOpening] = useState(false);

  const releaseCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const stopCamera = useCallback(() => {
    releaseCamera();
    setActive(false);
  }, [releaseCamera]);

  const tick = useCallback(function scanFrame() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: "dontInvert",
    });
    if (code?.data) {
      setScanned(code.data);
      onScan(code.data);
      stopCamera();
      return;
    }
    rafRef.current = requestAnimationFrame(scanFrame);
  }, [onScan, stopCamera]);

  const startCamera = useCallback(async () => {
    setError("");
    setScanned("");
    setOpening(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }, audio: false,
      });
      if (!mounted.current || !videoRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      if (!mounted.current) return;
      setActive(true);
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      releaseCamera();
      if (mounted.current) setError("Camera access is unavailable. Check your permissions and try again.");
    } finally {
      if (mounted.current) setOpening(false);
    }
  }, [releaseCamera, tick]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      releaseCamera();
    };
  }, [releaseCamera]);

  const reset = () => {
    setScanned("");
    stopCamera();
  };

  return (
    <div>
      {/* Preview area */}
      <div
        className={`relative w-full rounded-xl overflow-hidden bg-[var(--surface)] border mb-4 flex items-center justify-center`}
        style={{ aspectRatio: "4/3", borderColor: active ? "rgba(112,225,204,0.4)" : scanned ? "rgba(104,250,221,0.4)" : "rgba(91,125,144,0.3)" }}
      >
        {!active && !scanned && (
          <div className="flex flex-col items-center gap-3 text-center px-4">
            <div className="w-16 h-16 rounded-2xl bg-[rgba(112,225,204,0.08)] flex items-center justify-center border-2 border-dashed border-[rgba(112,225,204,0.25)]">
              <QrCode size={30} className="text-[var(--primary)] opacity-70" />
            </div>
            <p className="text-sm text-[var(--muted)]">Camera will activate for QR scanning</p>
          </div>
        )}

        <video
          ref={videoRef}
          className={`w-full h-full object-cover ${active ? "block" : "hidden"}`}
          playsInline
          muted
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Scanning overlay */}
        {active && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            {/* Corner brackets */}
            <div className="relative w-48 h-48">
              {[["top-0 left-0 border-t-2 border-l-2","rounded-tl-lg"],
                ["top-0 right-0 border-t-2 border-r-2","rounded-tr-lg"],
                ["bottom-0 left-0 border-b-2 border-l-2","rounded-bl-lg"],
                ["bottom-0 right-0 border-b-2 border-r-2","rounded-br-lg"],
              ].map(([pos, rad], i) => (
                <div key={i} className={`absolute w-8 h-8 ${pos} ${rad} border-[var(--primary)]`} />
              ))}
              {/* Scan line */}
              <div className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--primary)] to-transparent animate-bounce" style={{ top: "50%" }} />
            </div>
            <p className="mt-4 text-xs text-[var(--muted)] bg-[rgba(0,0,0,0.5)] px-3 py-1 rounded-full">
              Point camera at QR code
            </p>
          </div>
        )}

        {/* Scanned success overlay */}
        {scanned && (
          <div className="absolute inset-0 bg-[rgba(13,13,24,0.85)] flex flex-col items-center justify-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[rgba(104,250,221,0.15)] flex items-center justify-center border-2 border-[rgba(104,250,221,0.4)]">
              <CheckCircle2 size={28} className="text-[var(--success)]" />
            </div>
            <div className="text-center">
              <p className="text-sm font-bold text-[var(--success)]">QR Code Detected!</p>
              <p className="text-xs text-[var(--muted)] mt-1 max-w-[180px] truncate">{scanned}</p>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="mb-3 flex items-center gap-2 text-xs text-[var(--danger)]">
          <AlertTriangle size={13} /> {error}
        </div>
      )}

      {!scanned ? (
        !active ? (
          <button
            id="start-qr-scanner-btn"
            onClick={startCamera}
            disabled={opening}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-[var(--primary)] to-[#279d98] hover:-translate-y-px hover:shadow-[0_8px_24px_rgba(39,157,152,0.35)] transition-all"
          >
            <Camera size={16} /> {opening ? "Opening camera…" : "Start QR Scanner"}
          </button>
        ) : (
          <button
            onClick={stopCamera}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-[var(--muted)] border border-[rgba(91,125,144,0.4)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-all"
          >
            <X size={16} /> Cancel Scan
          </button>
        )
      ) : (
        <div className="flex gap-3">
          <div className="flex-1 flex items-center gap-2 px-4 py-3 rounded-xl bg-[rgba(104,250,221,0.08)] border border-[rgba(104,250,221,0.2)] text-[var(--success)] text-sm font-medium">
            <CheckCircle2 size={14} /> QR scanned — proceed to face verification
          </div>
          <button
            onClick={reset}
            className="px-4 py-3 rounded-xl text-sm text-[var(--muted)] border border-[rgba(91,125,144,0.3)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] transition-colors"
          >
            Rescan
          </button>
        </div>
      )}
    </div>
  );
}

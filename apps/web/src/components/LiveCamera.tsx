"use client";

/**
 * Live Camera™ (Sprint 11, Fases 7 e 9)
 * getUserMedia nativo (sem libs). HUD minimalista estilo visor (preparado p/ óculos).
 * Captura entrega um data URL ao pipeline de imagem existente — não substitui o upload.
 * Um canvas OCULTO é usado só para extrair o frame (nativo; a Vision Layer não usa canvas).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import { useT } from "@/i18n/context";

interface Props {
  onClose: () => void;
  onCapture: (payload: { base64: string; mime: string }) => void;
}

type Facing = "environment" | "user";

function CameraOverlay({ status }: { status: string }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {/* Cantos do visor */}
      {["left-6 top-6 border-l-2 border-t-2", "right-6 top-6 border-r-2 border-t-2", "left-6 bottom-24 border-l-2 border-b-2", "right-6 bottom-24 border-r-2 border-b-2"].map((c) => (
        <span key={c} className={`absolute h-8 w-8 rounded-[3px] border-white/60 ${c}`} />
      ))}
      {/* Mira central */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="grid h-16 w-16 place-items-center rounded-full border border-white/40 backdrop-blur-[1px]">
          <div className="h-2 w-2 rounded-full bg-accent shadow-[0_0_12px_2px_var(--glow)]" />
        </div>
      </div>
      {/* Indicador discreto */}
      <div className="absolute left-1/2 top-6 -translate-x-1/2">
        <span className="rounded-full bg-black/40 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur">
          {status}
        </span>
      </div>
    </div>
  );
}

export function LiveCamera({ onClose, onCapture }: Props) {
  const dict = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>("environment");
  const [zoom, setZoom] = useState(1);
  const [flash, setFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Foco inicial + Tab preso dentro do diálogo + Escape fecha + foco volta ao abrir (a11y).
  const closeCamera = useCallback(() => {
    stop();
    onClose();
  }, [onClose, stop]);
  const dialogRef = useDialogA11y(closeCamera);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      setReady(false);
      setError(null);
      stop();
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error(dict.camera.notSupported);
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setReady(true);
      } catch (e) {
        // UX (Objetivo 5): DOMException do navegador (NotAllowedError etc.) tem
        // texto técnico em inglês — traduz pros casos reais, nunca expõe puro.
        const name = e instanceof DOMException ? e.name : null;
        const friendly =
          name === "NotAllowedError"
            ? dict.camera.permissionDenied
            : name === "NotFoundError"
              ? dict.camera.noCamera
              : e instanceof Error && e.message === dict.camera.notSupported
                ? e.message
                : dict.camera.genericError;
        setError(friendly);
      }
    }
    void start();
    return () => {
      cancelled = true;
      stop();
    };
  }, [facing, stop, dict]);

  // Flash (torch) — preparado; ativa se o hardware suportar, senão fica silencioso.
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    // @ts-expect-error torch é experimental
    track.applyConstraints({ advanced: [{ torch: flash }] }).catch(() => {});
  }, [flash, ready]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const base64 = dataUrl.split(",")[1] ?? "";
    stop();
    onCapture({ base64, mime: "image/jpeg" });
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={dict.camera.title}
      className="fixed inset-0 z-[60] flex flex-col bg-black outline-none animate-fade-in"
    >
      {/* Preview */}
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full object-cover transition-transform duration-200"
          style={{ transform: `scale(${zoom})` }}
        />
        {ready && !error && <CameraOverlay status={dict.camera.aimAtProduct} />}

        {error && (
          <div className="absolute inset-0 grid place-items-center p-8 text-center">
            <div className="glass max-w-xs rounded-3xl p-6 text-sm text-white">
              <p className="text-3xl">📷</p>
              <p className="mt-2">{error}</p>
              <p className="mt-1 text-xs text-white/60">{dict.camera.stillUsePhoto}</p>
            </div>
          </div>
        )}

        {/* Fechar */}
        <button
          onClick={closeCamera}
          className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white backdrop-blur"
          aria-label={dict.common.close}
        >
          ✕
        </button>

        {/* Controles laterais: zoom + flash (preparados) */}
        <div className="absolute right-4 top-1/2 flex -translate-y-1/2 flex-col gap-2">
          <button onClick={() => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1)))} className="grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white backdrop-blur" aria-label={dict.camera.zoomIn}>＋</button>
          <button onClick={() => setZoom((z) => Math.max(1, +(z - 0.2).toFixed(1)))} className="grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white backdrop-blur" aria-label={dict.camera.zoomOut}>－</button>
          <button onClick={() => setFlash((f) => !f)} aria-pressed={flash} className={`grid h-11 w-11 place-items-center rounded-full backdrop-blur ${flash ? "bg-amber-400 text-black" : "bg-black/40 text-white"}`} aria-label={dict.camera.flash}>⚡</button>
        </div>
      </div>

      {/* Controles inferiores (HUD glass) */}
      <div className="relative flex items-center justify-between px-8 py-6">
        <div className="absolute inset-x-0 top-0 lumin-line h-px" />
        <button onClick={closeCamera} className="min-h-[44px] px-2 text-sm font-medium text-white/70">
          {dict.common.cancel}
        </button>
        <button
          onClick={capture}
          disabled={!ready}
          className="grid h-16 w-16 place-items-center rounded-full ring-4 ring-white/70 disabled:opacity-40"
          aria-label={dict.camera.capture}
        >
          <span className="h-12 w-12 rounded-full bg-white shadow-[0_0_24px_4px_var(--glow)]" />
        </button>
        <button
          onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
          className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white backdrop-blur"
          aria-label={dict.camera.switchCamera}
        >
          🔄
        </button>
      </div>
    </div>
  );
}

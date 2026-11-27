import React from "react";
import { AlertTriangle, Camera, CameraOff, Hand, Loader2, UserCheck } from "lucide-react";
import { CameraPermissionState } from "../hooks/useMediaPipeCamera";

interface CameraLandmarkStageProps {
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  permission: CameraPermissionState;
  cameraActive: boolean;
  modelsReady: boolean;
  modelError: string | null;
  handDetected: boolean;
  poseDetected: boolean;
  fps: number;
  mirror?: boolean;
  onStartCamera: () => void;
  onStopCamera: () => void;
  overlayBadge?: React.ReactNode;
}

export const CameraLandmarkStage: React.FC<CameraLandmarkStageProps> = ({
  videoRef,
  canvasRef,
  permission,
  cameraActive,
  modelsReady,
  modelError,
  handDetected,
  poseDetected,
  fps,
  mirror = true,
  onStartCamera,
  onStopCamera,
  overlayBadge,
}) => {
  return (
    <div className="relative rounded-2xl overflow-hidden bg-[#050b1c] border border-slate-700/70 aspect-video shadow-2xl">
      <video
        ref={videoRef}
        playsInline
        muted
        className={`w-full h-full object-cover ${mirror ? "-scale-x-100" : ""} ${
          cameraActive ? "opacity-100" : "opacity-0"
        }`}
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none object-cover"
      />

      {/* Top HUD status pills */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur-md border flex items-center gap-1.5 ${
              cameraActive
                ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                : "bg-slate-900/80 border-slate-700 text-slate-300"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                cameraActive ? "bg-emerald-400 animate-pulse" : "bg-slate-500"
              }`}
            />
            {cameraActive ? `Camera Live (${fps} FPS)` : "Camera Standby"}
          </span>

          {cameraActive && (
            <>
              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur-md border flex items-center gap-1.5 ${
                  handDetected
                    ? "bg-sky-500/25 border-sky-400/50 text-sky-100"
                    : "bg-slate-900/75 border-slate-700 text-slate-400"
                }`}
              >
                <Hand className="w-3.5 h-3.5" />
                {handDetected ? "Hand Tracked" : "Show Hand"}
              </span>

              <span
                className={`px-2.5 py-1 rounded-full text-xs font-semibold backdrop-blur-md border flex items-center gap-1.5 ${
                  poseDetected
                    ? "bg-violet-500/25 border-violet-400/50 text-violet-100"
                    : "bg-slate-900/75 border-slate-700 text-slate-400"
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                {poseDetected ? "Pose Active" : "Pose Optional"}
              </span>
            </>
          )}
        </div>

        {overlayBadge}
      </div>

      {/* Standby / Permission / Model Loading overlays */}
      {!cameraActive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-slate-950/70 to-slate-950/95">
          <div className="w-16 h-16 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mb-4">
            {permission === "denied" || permission === "unavailable" ? (
              <CameraOff className="w-8 h-8 text-rose-400" />
            ) : (
              <Camera className="w-8 h-8 text-sky-400" />
            )}
          </div>
          <h3 className="text-lg font-bold text-white">
            {permission === "denied"
              ? "Camera Permission Denied"
              : permission === "unavailable"
              ? "Camera Unavailable"
              : "Privacy-First On-Device Camera"}
          </h3>
          <p className="mt-2 text-sm text-slate-400 max-w-md">
            {permission === "denied"
              ? "Please allow camera access in your browser address bar, then click Start Camera again."
              : permission === "unavailable"
              ? "No accessible webcam was detected on this device."
              : "Landmarks are extracted locally in your browser via MediaPipe. Raw video is never stored."}
          </p>
          <button
            type="button"
            onClick={onStartCamera}
            disabled={permission === "requesting"}
            className="mt-5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 hover:brightness-110 text-white text-sm font-semibold inline-flex items-center gap-2 transition shadow-lg shadow-sky-950/50"
          >
            {permission === "requesting" ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Requesting Permission...
              </>
            ) : (
              <>
                <Camera className="w-4 h-4" /> Start Camera
              </>
            )}
          </button>
        </div>
      )}

      {cameraActive && !modelsReady && !modelError && (
        <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-slate-950/85 border border-sky-500/30 text-xs text-sky-200 flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
          Loading MediaPipe Hand & Pose Landmarkers...
        </div>
      )}

      {modelError && (
        <div className="absolute bottom-3 left-3 right-3 p-3 rounded-xl bg-amber-950/90 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{modelError}</span>
        </div>
      )}

      {cameraActive && (
        <button
          type="button"
          onClick={onStopCamera}
          className="absolute bottom-3 right-3 px-3.5 py-1.5 rounded-xl bg-slate-950/85 hover:bg-rose-950/90 border border-slate-700 hover:border-rose-500/50 text-xs font-semibold text-slate-200 transition"
        >
          Stop Camera
        </button>
      )}
    </div>
  );
};

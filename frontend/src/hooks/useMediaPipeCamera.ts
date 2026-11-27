import { useCallback, useEffect, useRef, useState } from "react";
import { FilesetResolver, HandLandmarker, PoseLandmarker } from "@mediapipe/tasks-vision";
import { LandmarkFrame, LandmarkPoint } from "../types";

export type CameraPermissionState = "idle" | "requesting" | "granted" | "denied" | "unavailable";

const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const POSE_UPPER_CONNECTIONS: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
];

interface UseMediaPipeCameraOptions {
  enablePose?: boolean;
  mirror?: boolean;
  onFrame?: (frame: LandmarkFrame) => void;
}

export function useMediaPipeCamera(options: UseMediaPipeCameraOptions = {}) {
  const { enablePose = true, mirror = true, onFrame } = options;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;

  const [permission, setPermission] = useState<CameraPermissionState>("idle");
  const [cameraActive, setCameraActive] = useState(false);
  const [modelsReady, setModelsReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [handDetected, setHandDetected] = useState(false);
  const [poseDetected, setPoseDetected] = useState(false);
  const [latestFrame, setLatestFrame] = useState<LandmarkFrame | null>(null);
  const [fps, setFps] = useState(0);

  const ensureModels = useCallback(async () => {
    if (handLandmarkerRef.current) {
      setModelsReady(true);
      return;
    }
    try {
      setModelError(null);
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
      );

      handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      if (enablePose) {
        try {
          poseLandmarkerRef.current = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
              delegate: "GPU",
            },
            runningMode: "VIDEO",
            numPoses: 1,
          });
        } catch {
          // Pose tracking is optional enrichment; hand tracking continues even if pose fails
          poseLandmarkerRef.current = null;
        }
      }
      setModelsReady(true);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Unable to initialize MediaPipe models. Check network access for WASM/model download.";
      setModelError(msg);
      setModelsReady(false);
    }
  }, [enablePose]);

  const drawLandmarks = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      hands: LandmarkPoint[][],
      pose: LandmarkPoint[] | null
    ) => {
      ctx.clearRect(0, 0, width, height);

      if (pose && pose.length >= 17) {
        ctx.strokeStyle = "rgba(167, 139, 250, 0.72)";
        ctx.lineWidth = 3;
        for (const [a, b] of POSE_UPPER_CONNECTIONS) {
          const pa = pose[a];
          const pb = pose[b];
          if ((pa.visibility ?? 1) > 0.35 && (pb.visibility ?? 1) > 0.35) {
            ctx.beginPath();
            ctx.moveTo((mirror ? 1 - pa.x : pa.x) * width, pa.y * height);
            ctx.lineTo((mirror ? 1 - pb.x : pb.x) * width, pb.y * height);
            ctx.stroke();
          }
        }
        for (const idx of [11, 12, 13, 14, 15, 16]) {
          const pt = pose[idx];
          if ((pt.visibility ?? 1) > 0.35) {
            ctx.fillStyle = "#c084fc";
            ctx.beginPath();
            ctx.arc((mirror ? 1 - pt.x : pt.x) * width, pt.y * height, 5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      for (const hand of hands) {
        ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
        ctx.lineWidth = 2.6;
        for (const [a, b] of HAND_CONNECTIONS) {
          const pa = hand[a];
          const pb = hand[b];
          if (!pa || !pb) continue;
          ctx.beginPath();
          ctx.moveTo((mirror ? 1 - pa.x : pa.x) * width, pa.y * height);
          ctx.lineTo((mirror ? 1 - pb.x : pb.x) * width, pb.y * height);
          ctx.stroke();
        }
        hand.forEach((pt, idx) => {
          const isTip = idx === 0 || idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20;
          ctx.fillStyle = isTip ? "#a78bfa" : "#e0f2fe";
          ctx.beginPath();
          ctx.arc((mirror ? 1 - pt.x : pt.x) * width, pt.y * height, isTip ? 5 : 3.2, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    },
    [mirror]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setHandDetected(false);
    setPoseDetected(false);
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setPermission("unavailable");
      return;
    }
    setPermission("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      setPermission("granted");
      setCameraActive(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      await ensureModels();
    } catch (err) {
      const isDenied =
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setPermission(isDenied ? "denied" : "unavailable");
      setCameraActive(false);
    }
  }, [ensureModels]);

  useEffect(() => {
    if (!cameraActive) return;

    let framesThisSecond = 0;
    let lastFpsTick = performance.now();

    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
        }
        const nowMs = performance.now();
        if (video.currentTime !== lastVideoTimeRef.current && handLandmarkerRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          const handRes = handLandmarkerRef.current.detectForVideo(video, nowMs);
          const poseRes =
            enablePose && poseLandmarkerRef.current
              ? poseLandmarkerRef.current.detectForVideo(video, nowMs)
              : null;

          const hands: LandmarkPoint[][] = (handRes.landmarks || []).map((hand) =>
            hand.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 }))
          );
          const pose: LandmarkPoint[] | null =
            poseRes?.landmarks?.[0]?.map((p) => ({
              x: p.x,
              y: p.y,
              z: p.z ?? 0,
              visibility: p.visibility,
            })) ?? null;

          const handedness = handRes.handednesses?.[0]?.[0]?.categoryName ?? null;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            drawLandmarks(ctx, canvas.width, canvas.height, hands, pose);
          }

          setHandDetected(hands.length > 0);
          setPoseDetected(Boolean(pose && pose.length > 0));

          const frame: LandmarkFrame = {
            timestamp_ms: Math.round(nowMs),
            hand_landmarks: hands,
            pose_landmarks: pose,
            handedness,
          };
          setLatestFrame(frame);
          onFrameRef.current?.(frame);

          framesThisSecond += 1;
          if (nowMs - lastFpsTick >= 1000) {
            setFps(framesThisSecond);
            framesThisSecond = 0;
            lastFpsTick = nowMs;
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [cameraActive, drawLandmarks, enablePose]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    canvasRef,
    permission,
    cameraActive,
    modelsReady,
    modelError,
    handDetected,
    poseDetected,
    latestFrame,
    fps,
    startCamera,
    stopCamera,
  };
}

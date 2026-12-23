import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  X,
  Zap,
  ZapOff,
  Settings,
  RefreshCw,
  Image as ImageIcon,
  Camera,
  Video,
  Check,
  Upload,
} from 'lucide-react';
import { useBackHandler } from '../utils/backNavigation';
import {
  CameraErrorDiagnosis,
  diagnoseCameraError,
  getSettingsGuidanceText,
  openSafeCameraStream,
  queryBrowserPermissionStatus,
} from '../utils/movixaPermissions';

export type ComposerMode = 'post' | 'story' | 'instant' | 'reel';

export interface CapturedMedia {
  url: string;
  type: 'image' | 'video';
  duration?: string;
}

interface ComposerCameraViewProps {
  mode: ComposerMode;
  onModeChange: (mode: ComposerMode) => void;
  galleryPreviewUrl?: string;
  onOpenGallery: () => void;
  onCapture: (media: CapturedMedia) => void;
  onClose: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const ComposerCameraView: React.FC<ComposerCameraViewProps> = ({
  mode,
  onModeChange,
  galleryPreviewUrl,
  onOpenGallery,
  onCapture,
  onClose,
}) => {
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashMode, setFlashMode] = useState<'off' | 'on' | 'auto'>('off');
  const [captureKind, setCaptureKind] = useState<'photo' | 'video'>(
    mode === 'reel' ? 'video' : 'photo'
  );
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraDiagnosis, setCameraDiagnosis] = useState<CameraErrorDiagnosis | null>(null);
  const [showSettingsHelp, setShowSettingsHelp] = useState(false);
  const [isRetryingCamera, setIsRetryingCamera] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [showSettings, setShowSettings] = useState(false);
  const [gridOverlay, setGridOverlay] = useState(false);
  const [frontMirror, setFrontMirror] = useState(true);
  const [shutterFlash, setShutterFlash] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraReadyRef = useRef(false);
  cameraReadyRef.current = cameraReady;

  useBackHandler(showSettings, () => setShowSettings(false), 30);

  const stopStream = useCallback(() => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
      recorderRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const initCameraAttempt = useCallback(
    async (isCancelled: () => boolean) => {
      stopStream();
      setIsRetryingCamera(true);
      setCameraReady(false);
      // Do NOT short-circuit on cached permissions.query('camera') === 'denied'
      // because Android WebViews/browsers frequently cache stale denied states until getUserMedia runs.
      void queryBrowserPermissionStatus('camera');

      try {
        const stream = await openSafeCameraStream(
          facingMode,
          mode === 'reel' || captureKind === 'video'
        );
        if (isCancelled()) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraDiagnosis(null);
        setShowSettingsHelp(false);
        setCameraReady(true);
      } catch (err) {
        if (isCancelled()) return;
        setCameraReady(false);
        setCameraDiagnosis(diagnoseCameraError(err));
      } finally {
        if (!isCancelled()) {
          setIsRetryingCamera(false);
        }
      }
    },
    [facingMode, captureKind, mode, stopStream]
  );

  // Open camera on mount, facing/mode change, or explicit Try again
  useEffect(() => {
    let active = true;
    void initCameraAttempt(() => !active);
    return () => {
      active = false;
      stopStream();
    };
  }, [initCameraAttempt, retryKey, stopStream]);

  // Automatically re-check and open camera when returning from Settings or when permission flips to granted
  useEffect(() => {
    const triggerRecheck = () => {
      if (!cameraReadyRef.current) {
        setRetryKey((k) => k + 1);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerRecheck();
      }
    };
    window.addEventListener('focus', triggerRecheck);
    document.addEventListener('visibilitychange', handleVisibility);

    let permStatus: PermissionStatus | null = null;
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((status) => {
          permStatus = status;
          status.onchange = () => {
            if (status.state === 'granted') {
              triggerRecheck();
            }
          };
        })
        .catch(() => {
          // Unsupported on this WebView
        });
    }

    return () => {
      window.removeEventListener('focus', triggerRecheck);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (permStatus) {
        permStatus.onchange = null;
      }
    };
  }, []);

  const handleToggleFlash = async () => {
    const next = flashMode === 'off' ? 'on' : flashMode === 'on' ? 'auto' : 'off';
    setFlashMode(next);
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (track && 'applyConstraints' in track) {
      try {
        await track.applyConstraints({
          advanced: [{ torch: next === 'on' } as any],
        });
      } catch {
        // torch unsupported on desktop/webcams
      }
    }
  };

  const handleTakePhoto = () => {
    if (!videoRef.current || !cameraReady) {
      fileInputRef.current?.click();
      return;
    }
    const video = videoRef.current;
    const w = video.videoWidth || 1080;
    const h = video.videoHeight || 1920;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (facingMode === 'user' && frontMirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 140);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopStream();
    onCapture({ url: dataUrl, type: 'image' });
  };

  const handleToggleVideoRecord = () => {
    if (isRecording) {
      setIsRecording(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      return;
    }

    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      fileInputRef.current?.click();
      return;
    }

    try {
      chunksRef.current = [];
      const startedAt = Date.now();
      const recorder = new MediaRecorder(streamRef.current);
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const dur = formatDuration((Date.now() - startedAt) / 1000);
        stopStream();
        onCapture({ url, type: 'video', duration: dur });
      };
      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      fileInputRef.current?.click();
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    if (isVideo) {
      const url = URL.createObjectURL(file);
      stopStream();
      onCapture({ url, type: 'video', duration: '0:15' });
    } else {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          stopStream();
          onCapture({ url: ev.target.result as string, type: 'image' });
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-full bg-black text-white flex flex-col overflow-hidden select-none">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        onChange={handleFilePicked}
        className="hidden"
      />
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*,video/*"
        onChange={handleFilePicked}
        className="hidden"
      />

      {/* Camera viewfinder */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-zinc-950 rounded-b-3xl">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover ${
            facingMode === 'user' && frontMirror ? 'scale-x-[-1]' : ''
          }`}
        />

        {/* Shutter flash feedback */}
        {shutterFlash && (
          <div className="absolute inset-0 bg-white/80 z-30 pointer-events-none" />
        )}

        {/* Rule of thirds grid */}
        {gridOverlay && (
          <div className="absolute inset-0 pointer-events-none z-10 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, idx) => (
              <div key={idx} className="border border-white/20" />
            ))}
          </div>
        )}

        {/* Fallback when camera is denied, embedded-blocked, or unavailable */}
        {cameraDiagnosis && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 px-8 text-center bg-gradient-to-b from-zinc-900 via-zinc-950 to-black">
            <div className="w-16 h-16 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
              <Camera size={28} />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <p className="text-sm font-semibold text-white">{cameraDiagnosis.title}</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {cameraDiagnosis.kind === 'denied' && showSettingsHelp
                  ? getSettingsGuidanceText('camera')
                  : cameraDiagnosis.message}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {cameraDiagnosis.kind === 'denied' && (
                <button
                  type="button"
                  onClick={() => setShowSettingsHelp(true)}
                  className="px-4 py-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Settings size={14} />
                  <span>Open Settings</span>
                </button>
              )}
              <button
                type="button"
                disabled={isRetryingCamera}
                onClick={() => {
                  setCameraDiagnosis(null);
                  setRetryKey((k) => k + 1);
                }}
                className="px-4 py-2.5 rounded-full bg-blue-500 hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw size={14} className={isRetryingCamera ? 'animate-spin' : ''} />
                <span>{isRetryingCamera ? 'Checking...' : 'Try again'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2.5 rounded-full bg-white text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Camera size={14} />
                <span>Use camera</span>
              </button>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="px-4 py-2.5 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Upload size={14} />
                <span>Upload media</span>
              </button>
              <button
                type="button"
                onClick={onOpenGallery}
                className="px-4 py-2.5 rounded-full bg-zinc-900 border border-zinc-700 text-white text-xs font-semibold"
              >
                Open gallery
              </button>
            </div>
          </div>
        )}

        {/* Top bar: X, Flash, Settings */}
        <div className="absolute top-0 inset-x-0 z-20 px-4 pt-[max(env(safe-area-inset-top),14px)] pb-3 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent">
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            className="p-2 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm text-white"
          >
            <X size={24} />
          </button>

          <button
            type="button"
            onClick={handleToggleFlash}
            aria-label={`Flash ${flashMode}`}
            className="px-2.5 py-1.5 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm flex items-center gap-1 text-xs font-semibold"
          >
            {flashMode === 'off' ? <ZapOff size={20} /> : <Zap size={20} className="fill-amber-300 text-amber-300" />}
            {flashMode === 'auto' && <span className="text-[10px]">A</span>}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings(true)}
            aria-label="Camera settings"
            className="p-2 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm text-white"
          >
            <Settings size={22} />
          </button>
        </div>

        {/* Recording badge */}
        {isRecording && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-rose-600/90 text-xs font-bold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span>{formatDuration(recordingSec)}</span>
          </div>
        )}

        {/* Photo / Video toggle chip */}
        <div className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 bg-black/45 backdrop-blur-md p-1 rounded-full border border-white/10">
          <button
            type="button"
            onClick={() => setCaptureKind('photo')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              captureKind === 'photo' ? 'bg-white text-black' : 'text-zinc-300'
            }`}
          >
            <Camera size={12} />
            <span>Photo</span>
          </button>
          <button
            type="button"
            onClick={() => setCaptureKind('video')}
            className={`px-3 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              captureKind === 'video' ? 'bg-white text-black' : 'text-zinc-300'
            }`}
          >
            <Video size={12} />
            <span>Video</span>
          </button>
        </div>

        {/* Shutter button row */}
        <div className="absolute bottom-5 inset-x-0 z-20 flex items-center justify-center">
          <button
            type="button"
            onClick={() =>
              captureKind === 'video' ? handleToggleVideoRecord() : handleTakePhoto()
            }
            aria-label={isRecording ? 'Stop recording' : captureKind === 'video' ? 'Start recording' : 'Take photo'}
            className="w-[76px] h-[76px] rounded-full border-[4px] border-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <div
              className={`transition-all ${
                isRecording
                  ? 'w-7 h-7 rounded-md bg-rose-500'
                  : captureKind === 'video'
                  ? 'w-[60px] h-[60px] rounded-full bg-rose-500'
                  : 'w-[62px] h-[62px] rounded-full bg-white'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Bottom bar: gallery thumbnail | Mode Switcher | camera flip */}
      <div className="px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)] bg-black flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            stopStream();
            onOpenGallery();
          }}
          aria-label="Open gallery"
          className="w-10 h-10 rounded-xl overflow-hidden border border-white/30 bg-zinc-900 flex items-center justify-center shrink-0"
        >
          {galleryPreviewUrl ? (
            <img
              src={galleryPreviewUrl}
              alt="Gallery"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon size={18} className="text-zinc-300" />
          )}
        </button>

        <div className="flex items-center gap-4 overflow-x-auto no-scrollbar py-1">
          {(['post', 'story', 'instant', 'reel'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange(m)}
              className={`text-[12px] tracking-wider uppercase whitespace-nowrap transition-colors ${
                mode === m
                  ? 'text-white font-bold'
                  : 'text-zinc-500 font-medium hover:text-zinc-300'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
          }
          aria-label="Flip camera"
          className="w-10 h-10 rounded-full bg-zinc-900 hover:bg-zinc-800 border border-white/15 flex items-center justify-center text-white shrink-0"
        >
          <RefreshCw size={18} />
        </button>
      </div>

      {/* Camera Settings Sheet */}
      {showSettings && (
        <div
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-end"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full bg-[#121212] border-t border-zinc-800 rounded-t-3xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Camera settings</span>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setGridOverlay((g) => !g)}
              className="w-full py-2.5 flex items-center justify-between text-sm text-zinc-200"
            >
              <span>Rule-of-thirds grid</span>
              <span
                className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                  gridOverlay
                    ? 'bg-[#0095f6] border-[#0095f6] text-white'
                    : 'border-zinc-600'
                }`}
              >
                {gridOverlay && <Check size={12} />}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFrontMirror((m) => !m)}
              className="w-full py-2.5 flex items-center justify-between text-sm text-zinc-200"
            >
              <span>Mirror front camera</span>
              <span
                className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                  frontMirror
                    ? 'bg-[#0095f6] border-[#0095f6] text-white'
                    : 'border-zinc-600'
                }`}
              >
                {frontMirror && <Check size={12} />}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { Camera, Mic, Image as ImageIcon, Bell, ShieldCheck, Check, Loader2 } from 'lucide-react';
import {
  markOnboardingPermissionsCompleted,
  requestCameraAndMicPermission,
  requestNotificationPermission,
  PermissionState,
} from '../utils/movixaPermissions';

interface OnboardingPermissionsModalProps {
  userId: string;
  displayName: string;
  onComplete: () => void;
}

export const OnboardingPermissionsModal: React.FC<OnboardingPermissionsModalProps> = ({
  userId,
  displayName,
  onComplete,
}) => {
  const [isRequesting, setIsRequesting] = useState(false);
  const [statusMap, setStatusMap] = useState<{
    camera: PermissionState;
    microphone: PermissionState;
    media: PermissionState;
    notifications: PermissionState;
  }>({
    camera: 'prompt',
    microphone: 'prompt',
    media: 'granted',
    notifications: 'prompt',
  });

  const handleAllow = async () => {
    if (isRequesting) return;
    setIsRequesting(true);
    try {
      const { camera, microphone } = await requestCameraAndMicPermission();
      const notifications = await requestNotificationPermission();
      const next = {
        camera,
        microphone,
        media: 'granted' as PermissionState,
        notifications,
      };
      setStatusMap(next);
      markOnboardingPermissionsCompleted(userId, next);
      onComplete();
    } catch {
      markOnboardingPermissionsCompleted(userId, {
        camera: 'skipped',
        microphone: 'skipped',
        media: 'granted',
        notifications: 'skipped',
      });
      onComplete();
    } finally {
      setIsRequesting(false);
    }
  };

  const handleSkip = () => {
    markOnboardingPermissionsCompleted(userId, {
      camera: 'skipped',
      microphone: 'skipped',
      media: 'granted',
      notifications: 'skipped',
    });
    onComplete();
  };

  const items: Array<{
    key: keyof typeof statusMap;
    icon: React.ReactNode;
    title: string;
    description: string;
  }> = [
    {
      key: 'camera',
      icon: <Camera size={18} className="text-pink-400" />,
      title: 'Camera',
      description: 'Capture photos, Stories, and Reels directly inside Movixa.',
    },
    {
      key: 'microphone',
      icon: <Mic size={18} className="text-purple-400" />,
      title: 'Microphone',
      description: 'Record sound with your videos and join voice calls in Messages.',
    },
    {
      key: 'media',
      icon: <ImageIcon size={18} className="text-amber-400" />,
      title: 'Photos & media library',
      description: 'Pick photos and videos from your device when creating posts or Stories.',
    },
    {
      key: 'notifications',
      icon: <Bell size={18} className="text-blue-400" />,
      title: 'Notifications',
      description: 'Get alerted about real likes, comments, new followers, and messages.',
    },
  ];

  return (
    <div className="fixed inset-0 z-[120] h-[100dvh] w-full bg-black text-white flex flex-col justify-between px-6 pt-[max(env(safe-area-inset-top),28px)] pb-[max(env(safe-area-inset-bottom),24px)] overflow-y-auto">
      <div className="max-w-sm w-full mx-auto space-y-6 pt-4">
        <div className="space-y-3 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-pink-500/20 via-purple-600/20 to-amber-400/20 border border-zinc-800 flex items-center justify-center">
            <ShieldCheck size={28} className="text-pink-400" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">
            Welcome to Movixa{displayName ? `, ${displayName}` : ''}
          </h1>
          <p className="text-xs text-zinc-400 leading-relaxed max-w-xs mx-auto">
            You only see this once. Movixa uses these built-in device permissions so camera, media uploads, and alerts work smoothly. You can change them anytime in Settings.
          </p>
        </div>

        <div className="space-y-2.5">
          {items.map((item) => {
            const state = statusMap[item.key];
            return (
              <div
                key={item.key}
                className="flex items-start gap-3.5 p-3.5 rounded-2xl bg-zinc-950 border border-zinc-800/90"
              >
                <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    {state === 'granted' && (
                      <Check size={14} className="text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed mt-0.5">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="max-w-sm w-full mx-auto space-y-2.5 pt-6">
        <button
          type="button"
          onClick={handleAllow}
          disabled={isRequesting}
          className="w-full py-3 rounded-xl bg-white text-black hover:bg-zinc-200 disabled:opacity-70 text-sm font-bold flex items-center justify-center gap-2 transition-colors"
        >
          {isRequesting ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>Setting up...</span>
            </>
          ) : (
            <span>Allow &amp; Continue</span>
          )}
        </button>

        <button
          type="button"
          onClick={handleSkip}
          disabled={isRequesting}
          className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-300 transition-colors"
        >
          Not now
        </button>

        <p className="text-[11px] text-zinc-500 text-center leading-relaxed pt-1">
          Movixa never requests access in the background. Permissions are only used when you open Camera, record audio, or select media.
        </p>
      </div>
    </div>
  );
};

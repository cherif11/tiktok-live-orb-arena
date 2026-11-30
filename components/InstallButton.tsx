'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

// Minimal typing for the PWA install prompt event (not in the TS DOM lib).
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  if (typeof window === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

// Download/install button, like the previous game (Chronicle Scroll Live):
// the game is a PWA — the button installs it on the phone so it opens
// fullscreen like a real app instead of a Chrome tab. Chrome only offers
// the install prompt when a manifest AND a service worker exist, so this
// component also registers /sw.js on mount.
export default function InstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    setInstalled(isInstalled());

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Install still works from the manifest alone in some browsers;
        // the button just falls back to the manual hint.
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === 'accepted') {
        setInstalled(true);
      }
      return;
    }
    // No browser prompt available (already installed, or iOS): show the
    // manual "Add to Home screen" steps instead.
    setShowHint((v) => !v);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleClick}
        title="تحميل اللعبة"
        aria-label="تحميل اللعبة"
        className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-zinc-900/80 hover:bg-zinc-800 text-white/60 hover:text-white border border-white/10 backdrop-blur-md transition-colors opacity-45 hover:opacity-100"
      >
        <Download className="h-4 w-4" />
      </button>

      {showHint && (
        <div
          dir="rtl"
          className="absolute bottom-11 left-0 w-64 rounded-xl bg-zinc-950/95 border border-white/15 shadow-2xl p-3 text-right"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-bold text-white">تحميل اللعبة على الهاتف</div>
            <button
              type="button"
              onClick={() => setShowHint(false)}
              aria-label="إغلاق"
              className="text-white/50 hover:text-white shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-white/70 mt-1.5">
            {isIOS()
              ? 'اضغط زر المشاركة في سفاري ثم اختر «إضافة إلى الشاشة الرئيسية»، وستفتح اللعبة كتطبيق بملء الشاشة.'
              : 'من قائمة المتصفح (⋮) اختر «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق»، وستفتح اللعبة كتطبيق بملء الشاشة.'}
          </p>
        </div>
      )}
    </div>
  );
}

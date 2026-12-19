import React, { useState } from 'react';
import { Check, Copy, Download, MoreVertical, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isIOSSafari, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable && !isInIframe) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
      return;
    } catch {
      // Fallback for iOS WebView / restricted iframe clipboard access
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      }
    } catch {
      setCopiedUrl(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 transition-colors hover:bg-stone-100 whitespace-nowrap shrink-0"
      >
        <Download className="h-3.5 w-3.5 text-red-800" />
        <span>Install</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 pb-safe shadow-xl border border-stone-200">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-stone-300 sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="pwa-install-title" className="font-display text-xl font-semibold text-stone-900">
                  {isIOS ? 'Install Delhi Chaat on iPhone' : 'Install Delhi Chaat App'}
                </h3>
                <p className="mt-1 text-sm text-stone-600">
                  {isInIframe
                    ? 'Apps cannot be installed from inside a preview frame. Open the published app link directly in Safari (iPhone) or Chrome (Android).'
                    : isIOS
                    ? 'iPhone never shows an automatic install popup — install manually from Safari’s Share menu.'
                    : 'Add Delhi Chaat to your home screen for one-tap ordering.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 hover:text-stone-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {(isInIframe || (isIOS && !isIOSSafari)) && (
              <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3.5 space-y-2.5">
                <p className="text-xs text-amber-900 leading-relaxed">
                  {isInIframe ? (
                    <>
                      Open the published link directly in{' '}
                      <strong>{isIOS ? 'Apple Safari' : 'Google Chrome'}</strong> (not inside the AI Studio preview).
                    </>
                  ) : (
                    <>
                      You appear to be inside another browser or in-app viewer. Copy this link and open it directly in{' '}
                      <strong>Apple Safari</strong>.
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Link Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy Current App Link</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm text-stone-700">
                {!isIOSSafari && (
                  <li className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 border border-stone-200">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-800 text-xs font-semibold text-white">
                      1
                    </span>
                    <span>
                      Open this app in <strong>Apple Safari</strong> (not WhatsApp, Instagram, Google, or Chrome).
                    </span>
                  </li>
                )}
                <li className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 border border-stone-200">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-800 text-xs font-semibold text-white">
                    {isIOSSafari ? '1' : '2'}
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Tap <Share className="inline h-4 w-4 text-red-800" /> <strong>Share</strong> in Safari&apos;s toolbar (or inside <strong>•••</strong> More on newer iOS).
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 border border-stone-200">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-800 text-xs font-semibold text-white">
                    {isIOSSafari ? '2' : '3'}
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Scroll down (tap <strong>View More</strong> if hidden), select <PlusSquare className="inline h-4 w-4 text-red-800" /> <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-3 text-sm text-stone-700">
                <li className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 border border-stone-200">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-800 text-xs font-semibold text-white">
                    1
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Open Chrome&apos;s <MoreVertical className="inline h-4 w-4 text-stone-700" /> menu in the top-right corner.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-xl bg-stone-50 p-3 border border-stone-200">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-red-800 text-xs font-semibold text-white">
                    2
                  </span>
                  <span>
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-stone-900 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

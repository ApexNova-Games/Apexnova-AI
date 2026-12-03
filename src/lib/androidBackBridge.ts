import { useEffect, useRef } from 'react';

export interface ApexNovaAndroidBridge {
  isNativeAndroid?: () => boolean;
  getPlatformInfo?: () => string;
  hapticTap?: () => void;
  shareText?: (title: string, text: string, url: string) => void;
}

declare global {
  interface Window {
    __apexHandleAndroidBack?: () => 'handled' | 'unhandled';
    ApexNovaAndroid?: ApexNovaAndroidBridge;
  }
}

export function isNativeAndroidShell(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.ApexNovaAndroid?.isNativeAndroid?.());
  } catch {
    return false;
  }
}

export function triggerAndroidHaptic(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.ApexNovaAndroid?.hapticTap) {
      window.ApexNovaAndroid.hapticTap();
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch {
    // Ignore unsupported haptic engines safely
  }
}

export async function nativeShareText(payload: {
  title: string;
  text: string;
  url: string;
}): Promise<'native' | 'webshare' | 'copied' | 'failed'> {
  if (typeof window === 'undefined') return 'failed';
  try {
    if (window.ApexNovaAndroid?.shareText) {
      window.ApexNovaAndroid.shareText(payload.title, payload.text, payload.url);
      return 'native';
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'webshare';
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${payload.text}\n${payload.url}`.trim());
      return 'copied';
    }
    return 'failed';
  } catch (err) {
    // User cancelling the OS share sheet is not an error
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'webshare';
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload.url);
        return 'copied';
      }
    } catch {
      // Fall through
    }
    return 'failed';
  }
}

/**
 * Registers the Android hardware back & predictive back handler for both:
 * 1) Native Android MainActivity (via window.__apexHandleAndroidBack)
 * 2) Installed PWA / mobile browsers (via History popstate trap when overlays are open)
 */
export function useAndroidBackHandler(
  onBack: () => boolean,
  hasActiveOverlayOrSubView: boolean
): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const pushedTrapRef = useRef(false);

  // 1. Register native MainActivity callback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__apexHandleAndroidBack = () => {
      const handled = onBackRef.current();
      return handled ? 'handled' : 'unhandled';
    };
    return () => {
      if (window.__apexHandleAndroidBack) {
        delete window.__apexHandleAndroidBack;
      }
    };
  }, []);

  // 2. Sync a single lightweight browser history guard when a modal/sub-view opens
  // so Android Chrome / TWA swipe-back closes the active sheet instead of exiting immediately.
  useEffect(() => {
    if (typeof window === 'undefined' || isNativeAndroidShell()) return;

    if (hasActiveOverlayOrSubView && !pushedTrapRef.current) {
      try {
        window.history.pushState({ apexLayer: true }, '');
        pushedTrapRef.current = true;
      } catch {
        // Ignore restricted history APIs
      }
    } else if (!hasActiveOverlayOrSubView && pushedTrapRef.current) {
      pushedTrapRef.current = false;
    }
  }, [hasActiveOverlayOrSubView]);

  useEffect(() => {
    if (typeof window === 'undefined' || isNativeAndroidShell()) return;
    const handlePopState = () => {
      pushedTrapRef.current = false;
      const handled = onBackRef.current();
      if (handled) {
        triggerAndroidHaptic();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
}

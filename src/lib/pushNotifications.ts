import { apiFetch } from './apiBase';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function getPushSupportStatus(): {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
} {
  const permission = getNotificationPermissionState();
  const supported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;
  return { supported, permission };
}

export async function syncExistingPushSubscription(idToken: string | null): Promise<boolean> {
  if (!idToken || typeof window === 'undefined') return false;
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  try {
    const res = await enablePhonePushNotifications(idToken);
    return res.ok && res.subscribed;
  } catch {
    return false;
  }
}

export async function ensurePushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) return existing;
    const reg = await navigator.serviceWorker.register('/sw-chat-cache.js', { scope: '/' });
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

export async function enablePhonePushNotifications(idToken: string | null): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  message: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribed: false,
      message: 'This browser does not support native OS/phone notifications.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribed: false,
      message: 'Please allow notifications in your browser or phone settings to receive calls & AI alerts.',
    };
  }

  const reg = await ensurePushServiceWorker();
  if (!reg || !('pushManager' in reg) || !idToken) {
    return {
      ok: true,
      permission,
      subscribed: false,
      message: idToken
        ? 'Local device notifications are active!'
        : 'Browser notifications enabled! Sign in to sync background phone push alerts across devices.',
    };
  }

  try {
    const keyRes = await apiFetch('/api/push/vapid-public-key');
    const keyJson = (await keyRes.json()) as { publicKey?: string };
    if (!keyJson.publicKey) {
      return {
        ok: true,
        permission,
        subscribed: false,
        message: 'Device alerts enabled!',
      };
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
      });
    }

    const deviceLabel = /iphone|ipad/i.test(navigator.userAgent)
      ? 'iPhone / iPad'
      : /android/i.test(navigator.userAgent)
        ? 'Android Phone'
        : /mac/i.test(navigator.userAgent)
          ? 'Mac Desktop'
          : /win/i.test(navigator.userAgent)
            ? 'Windows PC'
            : 'Web Device';

    await apiFetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        deviceLabel,
      }),
    });

    return {
      ok: true,
      permission,
      subscribed: true,
      message: `Phone & background push alerts active on ${deviceLabel}!`,
    };
  } catch {
    return {
      ok: true,
      permission,
      subscribed: false,
      message: 'Local OS notifications enabled (background push requires HTTPS / installed PWA).',
    };
  }
}

export async function showLocalDeviceNotification(params: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  vibrate?: number[];
  requireInteraction?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const reg = await ensurePushServiceWorker();
    if (reg && 'showNotification' in reg) {
      const opts: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
        body: params.body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: params.tag || 'apexnova-alert',
        renotify: true,
        requireInteraction: Boolean(params.requireInteraction),
        vibrate: params.vibrate || [140, 60, 140],
        data: { url: params.url || '/app' },
      };
      await reg.showNotification(params.title, opts);
      return;
    }
    const n = new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png',
      tag: params.tag || 'apexnova-alert',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Non-fatal
  }
}

export async function sendTestPhonePushApi(idToken: string): Promise<{ sent: number; failed: number }> {
  const res = await apiFetch('/api/push/test', {
    method: 'POST',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = (await res.json()) as { sent?: number; failed?: number; error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not send test alert.');
  return { sent: data.sent ?? 0, failed: data.failed ?? 0 };
}

export async function triggerServerAiReadyPushApi(
  idToken: string,
  title: string,
  preview: string
): Promise<void> {
  try {
    await apiFetch('/api/push/ai-ready', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ title, preview }),
    });
  } catch {
    // Non-fatal
  }
}

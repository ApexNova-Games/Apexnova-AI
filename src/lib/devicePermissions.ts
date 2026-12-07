export type DevicePermissionKey =
  | 'notifications'
  | 'microphone'
  | 'camera'
  | 'geolocation'
  | 'clipboard'
  | 'storage'
  | 'wakeLock';

export type PermissionStatusState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export type DevicePermissionSnapshot = Record<DevicePermissionKey, PermissionStatusState>;

const PERMISSION_PROMPT_SEEN_KEY = 'apexnova_permissions_prompt_seen_v1';

export function hasSeenPermissionsPrompt(): boolean {
  try {
    return localStorage.getItem(PERMISSION_PROMPT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markPermissionsPromptSeen(): void {
  try {
    localStorage.setItem(PERMISSION_PROMPT_SEEN_KEY, '1');
  } catch {
    // ignore storage limits
  }
}

async function queryBrowserPermission(name: string): Promise<PermissionStatusState | null> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) return null;
  try {
    const res = await navigator.permissions.query({ name: name as PermissionName });
    if (res.state === 'granted' || res.state === 'denied' || res.state === 'prompt') {
      return res.state;
    }
    return null;
  } catch {
    return null;
  }
}

export async function inspectDevicePermissions(): Promise<DevicePermissionSnapshot> {
  const snapshot: DevicePermissionSnapshot = {
    notifications: 'unsupported',
    microphone: 'unsupported',
    camera: 'unsupported',
    geolocation: 'unsupported',
    clipboard: 'unsupported',
    storage: 'unsupported',
    wakeLock: 'unsupported',
  };

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return snapshot;
  }

  // Notifications
  if ('Notification' in window) {
    const p = Notification.permission;
    snapshot.notifications = p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt';
  }

  // Microphone
  if (typeof navigator.mediaDevices?.getUserMedia === 'function') {
    snapshot.microphone = (await queryBrowserPermission('microphone')) ?? 'prompt';
  }

  // Camera
  if (typeof navigator.mediaDevices?.getUserMedia === 'function') {
    snapshot.camera = (await queryBrowserPermission('camera')) ?? 'prompt';
  }

  // Geolocation
  if ('geolocation' in navigator) {
    snapshot.geolocation = (await queryBrowserPermission('geolocation')) ?? 'prompt';
  }

  // Clipboard
  if (navigator.clipboard) {
    snapshot.clipboard = (await queryBrowserPermission('clipboard-read')) ?? 'prompt';
  }

  // Persistent Storage
  if (navigator.storage?.persisted) {
    try {
      const persisted = await navigator.storage.persisted();
      snapshot.storage = persisted ? 'granted' : 'prompt';
    } catch {
      snapshot.storage = 'prompt';
    }
  }

  // Screen Wake Lock
  if ('wakeLock' in navigator) {
    snapshot.wakeLock = activeWakeLockSentinel ? 'granted' : 'prompt';
  }

  return snapshot;
}

let activeWakeLockSentinel: { release: () => Promise<void>; released?: boolean } | null = null;

export async function requestDevicePermission(
  key: DevicePermissionKey
): Promise<{ status: PermissionStatusState; message: string }> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { status: 'unsupported', message: 'Not available in this environment.' };
  }

  switch (key) {
    case 'notifications': {
      if (!('Notification' in window)) {
        return { status: 'unsupported', message: 'Browser notifications are not supported on this device.' };
      }
      try {
        const result = await Notification.requestPermission();
        if (result === 'granted') {
          sendApexNotification(
            'ApexNova AI Notifications Enabled',
            'You will be notified when builds, videos, reports, or long answers finish.'
          );
          return { status: 'granted', message: 'Notifications allowed.' };
        }
        return {
          status: result === 'denied' ? 'denied' : 'prompt',
          message:
            result === 'denied'
              ? 'Notifications are blocked in browser site settings.'
              : 'Notification prompt dismissed.',
        };
      } catch {
        return { status: 'denied', message: 'Unable to request notification permission.' };
      }
    }

    case 'microphone': {
      if (!navigator.mediaDevices?.getUserMedia) {
        return { status: 'unsupported', message: 'Microphone API is unavailable on this browser.' };
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
        return { status: 'granted', message: 'Microphone access enabled for dictation and Live Voice.' };
      } catch {
        return {
          status: 'denied',
          message: 'Microphone access was blocked. Allow microphone in your browser address bar.',
        };
      }
    }

    case 'camera': {
      if (!navigator.mediaDevices?.getUserMedia) {
        return { status: 'unsupported', message: 'Camera API is unavailable on this browser.' };
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
        return { status: 'granted', message: 'Camera access enabled for instant visual capture.' };
      } catch {
        return {
          status: 'denied',
          message: 'Camera access was declined or no camera was detected.',
        };
      }
    }

    case 'geolocation': {
      if (!('geolocation' in navigator)) {
        return { status: 'unsupported', message: 'Location services are unavailable on this browser.' };
      }
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          () =>
            resolve({
              status: 'granted',
              message: 'Location enabled for Google Maps Explorer and local regional pricing.',
            }),
          (err) =>
            resolve({
              status: err.code === err.PERMISSION_DENIED ? 'denied' : 'prompt',
              message:
                err.code === err.PERMISSION_DENIED
                  ? 'Location permission was blocked in browser settings.'
                  : 'Could not determine location right now.',
            }),
          { timeout: 8000 }
        );
      });
    }

    case 'clipboard': {
      if (!navigator.clipboard) {
        return { status: 'unsupported', message: 'Clipboard API is unavailable in this browser.' };
      }
      try {
        if (navigator.clipboard.readText) {
          await navigator.clipboard.readText();
        }
        return { status: 'granted', message: 'Clipboard quick-paste & copy access ready.' };
      } catch {
        return {
          status: 'prompt',
          message: 'Clipboard copy is ready; paste permission will be requested when you paste.',
        };
      }
    }

    case 'storage': {
      if (!navigator.storage?.persist) {
        return { status: 'unsupported', message: 'Persistent storage API is not supported here.' };
      }
      try {
        const granted = await navigator.storage.persist();
        return {
          status: granted ? 'granted' : 'prompt',
          message: granted
            ? 'Persistent storage enabled — offline chats & studio files are protected.'
            : 'Browser manages storage persistence automatically on this device.',
        };
      } catch {
        return { status: 'prompt', message: 'Unable to change storage persistence.' };
      }
    }

    case 'wakeLock': {
      const navWithWake = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      if (!navWithWake.wakeLock?.request) {
        return { status: 'unsupported', message: 'Screen Wake Lock is not supported on this browser.' };
      }
      try {
        activeWakeLockSentinel = await navWithWake.wakeLock.request('screen');
        return {
          status: 'granted',
          message: 'Screen Wake Lock active — your screen stays awake during builds & Live Voice.',
        };
      } catch {
        return { status: 'prompt', message: 'Could not activate Screen Wake Lock.' };
      }
    }
  }
}

export function sendApexNotification(title: string, body: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    const n = new Notification(title, {
      body,
      tag: 'apexnova-ai-alert',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

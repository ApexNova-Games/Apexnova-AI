const SYNC_CHANNEL = 'apexnova_tube_sync_v1';
const SYNC_STORAGE_KEY = 'apexnova_tube_sync_ping';

export type TubeSyncReason =
  | 'upload'
  | 'edit'
  | 'delete'
  | 'like'
  | 'comment'
  | 'subscribe'
  | 'channel'
  | 'publish_url'
  | 'flag';

export interface TubeSyncEvent {
  reason: TubeSyncReason;
  ts: number;
}

/**
 * Broadcasts an update so every open ApexNova Tube tab or Studio view
 * immediately refreshes from the shared database.
 */
export function broadcastTubeSync(reason: TubeSyncReason): void {
  const payload: TubeSyncEvent = { reason, ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel failures in restricted webviews
  }
  try {
    localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Subscribes to live sync events from other tabs, plus automatic refresh
 * when returning to the tab or reconnecting online.
 */
export function subscribeTubeSync(onSync: (ev?: TubeSyncEvent) => void): () => void {
  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.onmessage = (event) => {
        onSync(event?.data as TubeSyncEvent | undefined);
      };
    }
  } catch {
    ch = null;
  }

  const handleStorage = (e: StorageEvent) => {
    if (e.key === SYNC_STORAGE_KEY && e.newValue) {
      try {
        onSync(JSON.parse(e.newValue) as TubeSyncEvent);
      } catch {
        onSync();
      }
    }
  };

  const handleVisible = () => {
    if (document.visibilityState === 'visible') onSync();
  };

  const handleOnline = () => onSync();

  window.addEventListener('storage', handleStorage);
  window.addEventListener('focus', handleVisible);
  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisible);

  // Gentle background refresh every 25 seconds while tab is visible
  const poll = window.setInterval(() => {
    if (document.visibilityState === 'visible') onSync();
  }, 25_000);

  return () => {
    window.removeEventListener('storage', handleStorage);
    window.removeEventListener('focus', handleVisible);
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisible);
    window.clearInterval(poll);
    try {
      ch?.close();
    } catch {
      // ignore
    }
  };
}

import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { adminAuth } from '../src/lib/firebase-admin.ts';
import { verifyFirebaseBearerUser } from './contactStore.ts';
import {
  getChatServerById,
  isChatServerMember,
  listChatServerMemberUids,
  recordVerifiedPresenceHeartbeat,
} from '../src/db/repository.ts';
import { sendWebPushToUsers } from './pushService.ts';
import {
  getUserCommsPreferences,
  isBlockedEitherWay,
  markCallAnswered,
  markCallEnded,
  recordCallStarted,
} from './commsStore.ts';

interface LiveClientMeta {
  ws: WebSocket;
  uid: string | null;
  email: string;
  displayName: string;
  subscribedServerIds: Set<string>;
  msgTimestamps: number[];
}

const WS_RATE_WINDOW_MS = 10_000;
const WS_RATE_MAX_MESSAGES = 60;

const clients = new Set<LiveClientMeta>();
const onlineUserSockets = new Map<string, Set<WebSocket>>();
const serverRoomSockets = new Map<string, Set<LiveClientMeta>>();

export function getLiveOnlineUserIds(): Set<string> {
  return new Set(onlineUserSockets.keys());
}

export function isUserSubscribedToServer(uid: string, serverId: string): boolean {
  const room = serverRoomSockets.get(serverId);
  if (!room) return false;
  for (const client of room) {
    if (client.uid === uid && client.ws.readyState === WebSocket.OPEN) {
      return true;
    }
  }
  return false;
}

export function getServerOnlineMembers(serverId: string): Array<{ uid: string; displayName: string }> {
  const room = serverRoomSockets.get(serverId);
  if (!room) return [];
  const byUid = new Map<string, string>();
  for (const client of room) {
    if (client.uid && client.ws.readyState === WebSocket.OPEN) {
      const prefs = getUserCommsPreferences(client.uid);
      if (prefs.showOnlineStatus) {
        byUid.set(client.uid, client.displayName);
      }
    }
  }
  return Array.from(byUid.entries()).map(([uid, displayName]) => ({ uid, displayName }));
}

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function broadcastPlatformPresence() {
  const count = Math.max(1, onlineUserSockets.size);
  const payload = JSON.stringify({
    type: 'platform:presence',
    onlineUsersCount: count,
  });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastServerPresence(serverId: string) {
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const members = getServerOnlineMembers(serverId);
  const payload = JSON.stringify({
    type: 'server:presence',
    serverId,
    onlineCount: members.length,
    onlineMembers: members,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastServerMessage(serverId: string, message: Record<string, unknown>) {
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const payload = JSON.stringify({
    type: 'server:message',
    serverId,
    message,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastServerMessageDeleted(serverId: string, messageId: string) {
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const payload = JSON.stringify({
    type: 'server:message-deleted',
    serverId,
    messageId,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastServerReadReceipt(
  serverId: string,
  readerUid: string,
  readAt: number,
  readReceipts: Record<string, number>
) {
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const payload = JSON.stringify({
    type: 'server:read',
    serverId,
    readerUid,
    readAt,
    readReceipts,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastServerMembersUpdated(serverId: string) {
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const payload = JSON.stringify({
    type: 'server:members-updated',
    serverId,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastAnnouncementEvent(
  eventType: 'announcement:new' | 'announcement:deleted',
  data: Record<string, unknown>
) {
  const payload = JSON.stringify({
    type: eventType,
    ...data,
  });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function broadcastServerReaction(
  serverId: string,
  messageId: string,
  reactions: Record<string, string[]>
) {
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const payload = JSON.stringify({
    type: 'server:reaction',
    serverId,
    messageId,
    reactions,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function notifyUserEvent(targetUid: string, event: Record<string, unknown>) {
  const sockets = onlineUserSockets.get(targetUid);
  if (!sockets || sockets.size === 0) return;
  const payload = JSON.stringify(event);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

async function authenticateSocketToken(
  token: string,
  requestedName?: string
): Promise<{ uid: string; email: string; displayName: string } | null> {
  if (!token || token.length < 20) return null;
  const safeReqName = typeof requestedName === 'string' ? requestedName.trim().slice(0, 60) : '';
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    return {
      uid: decoded.uid,
      email,
      displayName:
        safeReqName ||
        (typeof decoded.name === 'string' && decoded.name.trim()) ||
        (email ? email.split('@')[0] : 'APEXNOVA Explorer'),
    };
  } catch {
    const fallback = await verifyFirebaseBearerUser(`Bearer ${token}`);
    if (!fallback) return null;
    return {
      uid: fallback.uid,
      email: fallback.email,
      displayName:
        safeReqName || (fallback.email ? fallback.email.split('@')[0] : 'APEXNOVA Explorer'),
    };
  }
}

interface CallParticipant {
  uid: string;
  displayName: string;
  videoEnabled: boolean;
  audioEnabled: boolean;
}

const serverCallRooms = new Map<string, Map<string, { meta: LiveClientMeta; videoEnabled: boolean; audioEnabled: boolean }>>();

function broadcastCallParticipants(serverId: string) {
  const callRoom = serverCallRooms.get(serverId);
  const participants: CallParticipant[] = callRoom
    ? Array.from(callRoom.values()).map((entry) => ({
        uid: entry.meta.uid || '',
        displayName: entry.meta.displayName,
        videoEnabled: entry.videoEnabled,
        audioEnabled: entry.audioEnabled,
      }))
    : [];
  const room = serverRoomSockets.get(serverId);
  if (!room) return;
  const payload = JSON.stringify({
    type: 'call:participants',
    serverId,
    participants,
  });
  for (const client of room) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

export function attachMultiplayerWebSocket(httpServer: http.Server): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  httpServer.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath !== '/ws/multiplayer') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const meta: LiveClientMeta = {
      ws,
      uid: null,
      email: '',
      displayName: 'Guest',
      subscribedServerIds: new Set(),
      msgTimestamps: [],
    };
    clients.add(meta);

    sendJson(ws, {
      type: 'connected',
      onlineUsersCount: Math.max(1, onlineUserSockets.size),
    });

    ws.on('message', async (raw) => {
      const now = Date.now();
      meta.msgTimestamps = meta.msgTimestamps.filter((ts) => now - ts < WS_RATE_WINDOW_MS);
      if (meta.msgTimestamps.length >= WS_RATE_MAX_MESSAGES) {
        sendJson(ws, { type: 'error', error: 'Rate limit exceeded. Slow down signaling requests.' });
        return;
      }
      meta.msgTimestamps.push(now);

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString('utf8'));
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'auth') {
        const token = typeof msg.idToken === 'string' ? msg.idToken : '';
        const name = typeof msg.displayName === 'string' ? msg.displayName : undefined;
        const verified = await authenticateSocketToken(token, name);
        if (!verified) {
          sendJson(ws, { type: 'auth:error', error: 'Invalid authentication token.' });
          return;
        }
        if (meta.uid && meta.uid !== verified.uid) {
          const prevSet = onlineUserSockets.get(meta.uid);
          prevSet?.delete(ws);
          if (prevSet && prevSet.size === 0) onlineUserSockets.delete(meta.uid);
        }
        meta.uid = verified.uid;
        meta.email = verified.email;
        meta.displayName = verified.displayName;
        if (!onlineUserSockets.has(verified.uid)) {
          onlineUserSockets.set(verified.uid, new Set());
        }
        onlineUserSockets.get(verified.uid)!.add(ws);

        sendJson(ws, {
          type: 'auth:ok',
          uid: verified.uid,
          displayName: verified.displayName,
          onlineUsersCount: Math.max(1, onlineUserSockets.size),
        });
        broadcastPlatformPresence();
        return;
      }

      if (type === 'presence:heartbeat') {
        if (!meta.uid) return;
        try {
          const hb = await recordVerifiedPresenceHeartbeat({
            uid: meta.uid,
            email: meta.email,
            displayName: meta.displayName,
          });
          sendJson(ws, {
            type: 'presence:ack',
            totalOnlineSeconds: hb.totalOnlineSeconds,
            onlineUsersCount: Math.max(1, onlineUserSockets.size),
          });
        } catch {
          // Non-fatal if DB temporarily busy
        }
        return;
      }

      if (type === 'server:subscribe') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        if (!serverId || !meta.uid) return;
        const allowed = await isChatServerMember(serverId, meta.uid).catch(() => false);
        if (!allowed) {
          sendJson(ws, { type: 'server:error', serverId, error: 'Not a member of this server.' });
          return;
        }
        meta.subscribedServerIds.add(serverId);
        if (!serverRoomSockets.has(serverId)) {
          serverRoomSockets.set(serverId, new Set());
        }
        serverRoomSockets.get(serverId)!.add(meta);
        broadcastServerPresence(serverId);
        const callRoom = serverCallRooms.get(serverId);
        if (callRoom && callRoom.size > 0) {
          sendJson(ws, {
            type: 'call:participants',
            serverId,
            participants: Array.from(callRoom.values()).map((e) => ({
              uid: e.meta.uid || '',
              displayName: e.meta.displayName,
              videoEnabled: e.videoEnabled,
              audioEnabled: e.audioEnabled,
            })),
          });
        }
        return;
      }

      if (type === 'server:unsubscribe') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        if (!serverId) return;
        meta.subscribedServerIds.delete(serverId);
        const room = serverRoomSockets.get(serverId);
        room?.delete(meta);
        if (room && room.size === 0) serverRoomSockets.delete(serverId);
        else broadcastServerPresence(serverId);
        return;
      }

      // ── WebRTC Voice & Video Call Signaling for Multiplayer Chat Servers ──
      if (type === 'call:join') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        if (!serverId || !meta.uid || !meta.subscribedServerIds.has(serverId)) return;

        // Enforce DM block checks before allowing call join
        const roomInfo = await getChatServerById(serverId).catch(() => null);
        if (roomInfo?.isDirectMessage) {
          const members = await listChatServerMemberUids(serverId).catch(() => []);
          const otherUid = members.find((u) => u && u !== meta.uid);
          if (otherUid && isBlockedEitherWay(meta.uid, otherUid)) {
            sendJson(ws, {
              type: 'call:error',
              serverId,
              error: 'Cannot start or join a call because one participant has blocked the other.',
            });
            return;
          }
        }

        if (!serverCallRooms.has(serverId)) {
          serverCallRooms.set(serverId, new Map());
        }
        const callRoom = serverCallRooms.get(serverId)!;
        const videoEnabled = Boolean(msg.videoEnabled);
        const audioEnabled = msg.audioEnabled !== false;
        const wasEmpty = callRoom.size === 0;
        callRoom.set(meta.uid, { meta, videoEnabled, audioEnabled });

        if (!wasEmpty) {
          markCallAnswered(serverId, meta.uid);
        }

        // Notify existing call peers that a new peer joined so they can initiate WebRTC offers
        for (const [peerUid, entry] of callRoom.entries()) {
          if (peerUid !== meta.uid && entry.meta.ws.readyState === WebSocket.OPEN) {
            sendJson(entry.meta.ws, {
              type: 'call:peer-joined',
              serverId,
              peerUid: meta.uid,
              peerName: meta.displayName,
              videoEnabled,
              audioEnabled,
            });
          }
        }

        if (wasEmpty) {
          const callerUid = meta.uid;
          const callerName = meta.displayName;
          void (async () => {
            try {
              const [memberUids, srv] = await Promise.all([
                listChatServerMemberUids(serverId),
                getChatServerById(serverId),
              ]);
              const recipients = memberUids.filter(
                (u) => u && u !== callerUid && !isBlockedEitherWay(callerUid, u)
              );
              const callTitle = srv?.isDirectMessage
                ? callerName
                : `${callerName} in ${srv?.name || 'APEXNOVA Server'}`;

              recordCallStarted({
                serverId,
                serverName: srv?.name || 'APEXNOVA Call',
                isDirectMessage: Boolean(srv?.isDirectMessage),
                callerUid,
                callerName,
                participantUids: [callerUid, ...recipients],
                videoEnabled,
              });

              // 1. Live WebSocket ring to online sessions of each non-blocked recipient
              for (const uid of recipients) {
                notifyUserEvent(uid, {
                  type: 'call:ring',
                  serverId,
                  serverName: srv?.name || 'APEXNOVA Call',
                  isDirectMessage: Boolean(srv?.isDirectMessage),
                  callerUid,
                  callerName,
                  videoEnabled,
                });
              }

              // 2. Native Web Push respecting user notification prefs
              if (recipients.length > 0) {
                await sendWebPushToUsers(
                  recipients,
                  {
                    kind: 'call',
                    title: videoEnabled
                      ? `📹 Incoming Video Call — ${callTitle}`
                      : `📞 Incoming Voice Call — ${callTitle}`,
                    body: 'Tap to answer now on APEXNOVA AI',
                    url: `/app?openServer=${encodeURIComponent(serverId)}&answerCall=1&video=${videoEnabled ? '1' : '0'}`,
                    tag: `apex-call-${serverId}`,
                    serverId,
                    isDirectMessage: Boolean(srv?.isDirectMessage),
                    callerName,
                    videoEnabled,
                    requireInteraction: true,
                    vibrate: [500, 200, 500, 200, 500, 200, 600],
                    dedupKey: `call:${serverId}`,
                  },
                  'high'
                );
              }
            } catch {
              // Non-fatal push error
            }
          })();
        }
        broadcastCallParticipants(serverId);
        return;
      }

      if (type === 'call:decline' || type === 'call:busy') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        if (!serverId || !meta.uid) return;
        const allowed = await isChatServerMember(serverId, meta.uid).catch(() => false);
        if (!allowed) {
          sendJson(ws, { type: 'call:error', serverId, error: 'Not authorized for this call room.' });
          return;
        }
        const callRoom = serverCallRooms.get(serverId);
        if (callRoom) {
          for (const entry of callRoom.values()) {
            sendJson(entry.meta.ws, {
              type,
              serverId,
              fromUid: meta.uid,
              fromName: meta.displayName,
            });
          }
          if (callRoom.size <= 1) {
            markCallEnded(serverId, 'declined');
          }
        }
        return;
      }

      if (type === 'call:leave') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        if (!serverId || !meta.uid) return;
        const callRoom = serverCallRooms.get(serverId);
        if (callRoom && callRoom.delete(meta.uid)) {
          for (const entry of callRoom.values()) {
            sendJson(entry.meta.ws, {
              type: 'call:peer-left',
              serverId,
              peerUid: meta.uid,
            });
          }
          if (callRoom.size === 0) {
            serverCallRooms.delete(serverId);
            markCallEnded(serverId, 'missed');
          }
          broadcastCallParticipants(serverId);
        }
        return;
      }

      if (type === 'call:media-state') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        if (!serverId || !meta.uid) return;
        const callRoom = serverCallRooms.get(serverId);
        const entry = callRoom?.get(meta.uid);
        if (entry) {
          entry.videoEnabled = Boolean(msg.videoEnabled);
          entry.audioEnabled = Boolean(msg.audioEnabled);
          broadcastCallParticipants(serverId);
        }
        return;
      }

      if (type === 'call:offer' || type === 'call:answer' || type === 'call:ice') {
        const serverId = typeof msg.serverId === 'string' ? msg.serverId.trim() : '';
        const targetUid = typeof msg.targetUid === 'string' ? msg.targetUid.trim() : '';
        if (!serverId || !targetUid || !meta.uid) return;
        if (isBlockedEitherWay(meta.uid, targetUid)) return;
        const callRoom = serverCallRooms.get(serverId);
        if (!callRoom || !callRoom.has(meta.uid)) return;
        const target = callRoom.get(targetUid);
        if (target && target.meta.ws.readyState === WebSocket.OPEN) {
          sendJson(target.meta.ws, {
            type,
            serverId,
            fromUid: meta.uid,
            fromName: meta.displayName,
            sdp: msg.sdp,
            candidate: msg.candidate,
          });
        }
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
      if (meta.uid) {
        const set = onlineUserSockets.get(meta.uid);
        set?.delete(ws);
        if (set && set.size === 0) {
          onlineUserSockets.delete(meta.uid);
        }
      }
      for (const serverId of meta.subscribedServerIds) {
        const room = serverRoomSockets.get(serverId);
        room?.delete(meta);
        if (room && room.size === 0) {
          serverRoomSockets.delete(serverId);
        } else {
          broadcastServerPresence(serverId);
        }
        if (meta.uid) {
          const callRoom = serverCallRooms.get(serverId);
          if (callRoom && callRoom.delete(meta.uid)) {
            for (const entry of callRoom.values()) {
              sendJson(entry.meta.ws, {
                type: 'call:peer-left',
                serverId,
                peerUid: meta.uid,
              });
            }
            if (callRoom.size === 0) {
              serverCallRooms.delete(serverId);
              markCallEnded(serverId, 'missed');
            }
            broadcastCallParticipants(serverId);
          }
        }
      }
      broadcastPlatformPresence();
    });
  });
}

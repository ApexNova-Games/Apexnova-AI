import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality } from '@google/genai';
import { createGeminiBetaClient } from './providers/geminiProvider.ts';

interface LiveStartMessage {
  type: 'start';
  voiceName?: string;
  systemInstruction?: string;
}

interface LiveAudioMessage {
  type: 'audio';
  data: string; // base64 16kHz Int16 PCM
}

interface LiveTextMessage {
  type: 'text';
  text: string;
}

interface LiveStopMessage {
  type: 'stop';
}

type ClientMessage = LiveStartMessage | LiveAudioMessage | LiveTextMessage | LiveStopMessage;

const VALID_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

export function attachLiveVoiceWebSocket(httpServer: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    const pathname = reqUrl.split('?')[0];
    if (pathname !== '/ws/live') {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let liveSession: any = null;
    let isClosed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;
      try {
        clientWs.send(JSON.stringify(payload));
      } catch {
        // ignore send errors on closing socket
      }
    };

    const closeLiveSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('message', async (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'start') {
        closeLiveSession();
        const voiceName = VALID_VOICES.has(msg.voiceName || '') ? msg.voiceName! : 'Kore';
        const instruction =
          typeof msg.systemInstruction === 'string' && msg.systemInstruction.trim()
            ? msg.systemInstruction.trim().slice(0, 3000)
            : 'You are APEXNOVA AI in real-time Live Voice mode. Speak warmly, naturally, and concisely in 2-4 spoken sentences unless the user asks for deep detail.';

        try {
          const ai = createGeminiBetaClient();
          liveSession = await ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              systemInstruction: {
                parts: [{ text: instruction }],
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
            callbacks: {
              onopen: () => {
                sendJson({ type: 'ready', voiceName });
              },
              onmessage: (serverMsg) => {
                const sc = serverMsg?.serverContent;
                if (!sc) return;

                if (sc.interrupted) {
                  sendJson({ type: 'interrupted' });
                }

                if (sc.inputTranscription?.text) {
                  sendJson({
                    type: 'input_transcript',
                    text: sc.inputTranscription.text,
                  });
                }

                if (sc.outputTranscription?.text) {
                  sendJson({
                    type: 'output_transcript',
                    text: sc.outputTranscription.text,
                  });
                }

                const parts = sc.modelTurn?.parts;
                if (Array.isArray(parts)) {
                  for (const part of parts) {
                    if (part.inlineData?.data) {
                      sendJson({
                        type: 'audio',
                        data: part.inlineData.data,
                        mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                      });
                    }
                    if (typeof part.text === 'string' && part.text.trim()) {
                      sendJson({
                        type: 'model_text',
                        text: part.text,
                      });
                    }
                  }
                }

                if (sc.turnComplete) {
                  sendJson({ type: 'turn_complete' });
                }
              },
              onerror: (err) => {
                const rawErr =
                  err && typeof err === 'object' && 'message' in err
                    ? String((err as { message?: unknown }).message)
                    : 'Live voice session encountered a connection error.';
                const safeErr = rawErr.replace(/AIza[0-9A-Za-z\-_]{8,}/g, '[REDACTED]');
                sendJson({ type: 'error', message: safeErr });
              },
              onclose: () => {
                liveSession = null;
                sendJson({ type: 'closed' });
              },
            },
          });
        } catch (err) {
          const rawMsg =
            err instanceof Error ? err.message : 'Unable to start APEXNOVA Live Voice session.';
          const safeMsg = rawMsg.replace(/AIza[0-9A-Za-z\-_]{8,}/g, '[REDACTED]');
          sendJson({ type: 'error', message: safeMsg });
        }
        return;
      }

      if (msg.type === 'audio' && liveSession && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch {
          // ignore transient chunk error
        }
        return;
      }

      if (msg.type === 'text' && liveSession && typeof msg.text === 'string' && msg.text.trim()) {
        try {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.trim().slice(0, 1500) }] }],
            turnComplete: true,
          });
        } catch (err) {
          sendJson({
            type: 'error',
            message: err instanceof Error ? err.message : 'Failed to send text to Live Voice.',
          });
        }
        return;
      }

      if (msg.type === 'stop') {
        closeLiveSession();
        sendJson({ type: 'closed' });
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      closeLiveSession();
    });

    clientWs.on('error', () => {
      isClosed = true;
      closeLiveSession();
    });
  });
}

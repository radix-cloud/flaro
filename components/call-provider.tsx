"use client";

/**
 * Звонки Flaro: голосовые и видеозвонки в личных чатах.
 *
 * Сигнализация (offer/answer/ICE) идёт через бесплатные каналы Supabase Realtime
 * (broadcast), а сам медиапоток — напрямую между браузерами по WebRTC (P2P).
 * Платные TURN-серверы не используются: только публичные STUN.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { TranslationKey } from "@/lib/i18n";
import { getSupabase } from "@/lib/supabase";
import { sendCallMessage } from "@/lib/messages";
import { startIncomingTone, startOutgoingTone, stopCallTones, unlockAudio } from "@/lib/call-tones";
import type { Author } from "@/lib/types";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { Avatar } from "@/components/ui";

export type CallKind = "audio" | "video";
export type CallStatus = "idle" | "incoming" | "outgoing" | "connecting" | "active";

type Role = "caller" | "callee";

type Session = {
  callId: string;
  kind: CallKind;
  peer: Author;
  role: Role;
  pc: RTCPeerConnection;
  localStream: MediaStream;
  remoteStream: MediaStream;
  remoteSet: boolean;
  pendingIce: RTCIceCandidateInit[];
  /** Момент, когда звонок перешёл в статус «активен» (для расчёта длительности). */
  activeStartedAt: number | null;
};

type IncomingOffer = {
  callId: string;
  from: Author;
  kind: CallKind;
  sdp: RTCSessionDescriptionInit;
};

type PeerChannel = {
  channel: RealtimeChannel;
  ready: boolean;
  queue: { event: string; payload: unknown }[];
};

type CallValue = {
  status: CallStatus;
  kind: CallKind;
  peer: Author | null;
  micOn: boolean;
  camOn: boolean;
  canSwitchCamera: boolean;
  startCall: (peer: Author, kind: CallKind) => void;
};

const CallContext = createContext<CallValue | null>(null);

/** Публичные бесплатные STUN-серверы (TURN не используется). */
const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

function mediaSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** Преобразует ошибку getUserMedia в ключ словаря. */
function permissionErrorKey(error: unknown): TranslationKey {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "call.permission";
  return "call.failed";
}

/**
 * Запрашивает медиапоток, безопасно деградируя при проблемах с оборудованием.
 * Если микрофон/камера недоступны (нет устройства, занято, нет прав), звонок
 * всё равно стартует, а конкретная причина выводится в консоль. В крайнем случае
 * возвращается пустой поток — тогда сессия работает в режиме «только приём».
 */
async function acquireMedia(kind: CallKind): Promise<{ stream: MediaStream; degraded: boolean }> {
  const attempts: MediaStreamConstraints[] =
    kind === "video"
      ? [
          { audio: true, video: { facingMode: "user" } },
          { audio: true, video: false },
          { audio: false, video: false },
        ]
      : [
          { audio: true, video: false },
          { audio: false, video: false },
        ];
  let lastError: unknown = null;
  for (let index = 0; index < attempts.length; index += 1) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(attempts[index]);
      return { stream, degraded: index > 0 };
    } catch (error) {
      lastError = error;
    }
  }
  // Не позволяем звонку упасть: логируем конкретную причину и продолжаем без медиа.
  console.warn("[Flaro] Не удалось получить доступ к микрофону/камере:", lastError);
  return { stream: new MediaStream(), degraded: true };
}

/**
 * Supabase Realtime передаёт обработчику полный конверт { type, event, payload }.
 * Достаём полезную нагрузку, оставаясь устойчивыми к обоим вариантам доставки.
 */
function unwrapPayload<T extends object>(raw: unknown): T | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if ("type" in obj && "event" in obj && "payload" in obj) return obj.payload as T;
  return obj as T;
}

function formatDuration(total: number): string {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const { configured, user, profile } = useAuth();
  const { t } = useI18n();

  const [status, setStatus] = useState<CallStatus>("idle");
  const [kind, setKind] = useState<CallKind>("audio");
  const [peer, setPeer] = useState<Author | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [noticeKey, setNoticeKey] = useState<TranslationKey | null>(null);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);

  const statusRef = useRef<CallStatus>("idle");
  const userIdRef = useRef<string | null>(null);
  const meRef = useRef<Author | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const incomingRef = useRef<IncomingOffer | null>(null);
  const earlyIceRef = useRef<RTCIceCandidateInit[]>([]);
  const peerChannelsRef = useRef<Map<string, PeerChannel>>(new Map());
  const noticeTimerRef = useRef<number | null>(null);
  const tRef = useRef(t);

  // Актуальная функция перевода для обработчиков Realtime (без пересоздания каналов).
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const changeStatus = useCallback((next: CallStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const showNotice = useCallback((key: TranslationKey) => {
    setNoticeKey(key);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNoticeKey(null), 3200);
  }, []);

  /** Записывает системное сообщение о звонке в переписку (только на стороне звонящего). */
  const emitCallMessage = useCallback((session: Session, outcome: "ended" | "missed" | "declined") => {
    const me = userIdRef.current;
    // Пишет только инициатор звонка — так сообщение не дублируется у собеседника.
    if (!me || session.role !== "caller") return;
    let text: string;
    if (outcome === "declined") {
      text = tRef.current("call.system.declined");
    } else if (outcome === "missed") {
      text = tRef.current("call.system.missed");
    } else {
      const seconds = session.activeStartedAt
        ? Math.max(0, Math.floor((Date.now() - session.activeStartedAt) / 1000))
        : 0;
      text = tRef.current(session.kind === "video" ? "call.system.video" : "call.system.audio", {
        duration: formatDuration(seconds),
      });
    }
    void sendCallMessage(me, session.peer.id, text).catch(() => {});
  }, []);

  // Актуальные данные пользователя для обработчиков Realtime (без пересоздания каналов).
  useEffect(() => {
    userIdRef.current = user?.id ?? null;
    meRef.current = profile
      ? {
          id: profile.id,
          username: profile.username,
          display_name: profile.display_name,
          avatar_url: profile.avatar_url,
          is_verified: profile.is_verified,
          badge_text: profile.badge_text,
        }
      : null;
  }, [user, profile]);

  /** Отправляет сигнал собеседнику в его личный канал (с буферизацией до подключения). */
  const sendToPeer = useCallback((peerId: string, event: string, payload: unknown) => {
    const supabase = getSupabase();
    if (!supabase) return;
    let entry = peerChannelsRef.current.get(peerId);
    if (!entry) {
      const channel = supabase.channel(`flaro-call:${peerId}`, {
        config: { broadcast: { self: false } },
      });
      const created: PeerChannel = { channel, ready: false, queue: [] };
      channel.subscribe((state) => {
        if (state === "SUBSCRIBED") {
          created.ready = true;
          for (const item of created.queue.splice(0)) {
            void channel.send({ type: "broadcast", event: item.event, payload: item.payload });
          }
        }
      });
      peerChannelsRef.current.set(peerId, created);
      entry = created;
    }
    if (entry.ready) {
      void entry.channel.send({ type: "broadcast", event, payload });
    } else {
      entry.queue.push({ event, payload });
    }
  }, []);

  const flushIce = useCallback((session: Session) => {
    const list = session.pendingIce.splice(0);
    for (const candidate of list) {
      void session.pc.addIceCandidate(candidate).catch(() => {});
    }
  }, []);

  /** Полностью завершает звонок: закрывает соединение и обязательно глушит камеру и микрофон. */
  const teardown = useCallback(() => {
    const session = sessionRef.current;
    if (session) {
      try {
        session.pc.close();
      } catch {
        // соединение уже закрыто — игнорируем
      }
      session.localStream.getTracks().forEach((track) => track.stop());
    }
    sessionRef.current = null;
    incomingRef.current = null;
    earlyIceRef.current = [];
    changeStatus("idle");
    setLocalStream(null);
    setRemoteStream(null);
    setPeer(null);
    setMicOn(true);
    setCamOn(false);
    setSpeakerOn(false);
    setCanSwitchCamera(false);
    setElapsed(0);
    // Останавливаем гудки/рингтон при любом завершении звонка.
    stopCallTones();
  }, [changeStatus]);

  const createSession = useCallback(
    async (target: Author, callKind: CallKind, role: Role, callId: string): Promise<Session> => {
      const { stream: localStream, degraded } = await acquireMedia(callKind);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const remoteStream = new MediaStream();
      const session: Session = {
        callId,
        kind: callKind,
        peer: target,
        role,
        pc,
        localStream,
        remoteStream,
        remoteSet: false,
        pendingIce: [],
        activeStartedAt: null,
      };
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
      // Если своего микрофона/камеры нет — принимаем медиа собеседника (recvonly),
      // чтобы негоциация оставалась корректной, а звонок не прерывался.
      if (localStream.getAudioTracks().length === 0) {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }
      if (callKind === "video" && localStream.getVideoTracks().length === 0) {
        pc.addTransceiver("video", { direction: "recvonly" });
      }
      // Камера/микрофон недоступны — сообщаем понятную причину, но вызов продолжается.
      if (degraded) showNotice("call.noDevice");
      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        sendToPeer(target.id, "ice", {
          callId,
          from: userIdRef.current,
          candidate: event.candidate.toJSON(),
        });
      };
      pc.ontrack = (event) => {
        const inbound = event.streams[0];
        if (inbound) {
          session.remoteStream = inbound;
          setRemoteStream(inbound);
        } else {
          session.remoteStream.addTrack(event.track);
          setRemoteStream(new MediaStream(session.remoteStream.getTracks()));
        }
        // Если собеседник включил камеру во время аудиозвонка — переключаемся на видео.
        if (event.track.kind === "video") {
          session.kind = "video";
          setKind("video");
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") {
          setErrorKey("call.failed");
          teardown();
        }
      };
      return session;
    },
    [sendToPeer, showNotice, teardown],
  );

  /** Узнаём, доступна ли смена камеры (только если камер больше одной — как на телефоне). */
  const detectCameras = useCallback(() => {
    void navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        setCanSwitchCamera(devices.filter((device) => device.kind === "videoinput").length > 1);
      })
      .catch(() => setCanSwitchCamera(false));
  }, []);

  /** Повторная негоциация: сообщаем собеседнику о новом треке (например, включённой камере). */
  const renegotiate = useCallback(
    async (session: Session) => {
      try {
        const offer = await session.pc.createOffer();
        await session.pc.setLocalDescription(offer);
        sendToPeer(session.peer.id, "renegotiate", {
          callId: session.callId,
          from: userIdRef.current,
          sdp: session.pc.localDescription,
        });
      } catch {
        // повторная негоциация недоступна — тихо игнорируем
      }
    },
    [sendToPeer],
  );

  const startCall = useCallback(
    (target: Author, callKind: CallKind) => {
      if (!meRef.current) return;
      // Клик пользователя — разблокируем аудиоконтекст (требование iOS Safari) для гудков.
      unlockAudio();
      if (statusRef.current !== "idle") {
        showNotice("call.inProgress");
        return;
      }
      if (!mediaSupported()) {
        setErrorKey("call.failed");
        return;
      }
      setErrorKey(null);
      setElapsed(0);
      setPeer(target);
      setKind(callKind);
      changeStatus("outgoing");
      void (async () => {
        try {
          const session = await createSession(target, callKind, "caller", crypto.randomUUID());
          sessionRef.current = session;
          setLocalStream(session.localStream);
          setRemoteStream(session.remoteStream);
          setMicOn(true);
          setCamOn(session.localStream.getVideoTracks().length > 0);
          if (callKind === "video") detectCameras();
          const offer = await session.pc.createOffer();
          await session.pc.setLocalDescription(offer);
          sendToPeer(target.id, "offer", {
            callId: session.callId,
            from: meRef.current,
            kind: callKind,
            sdp: session.pc.localDescription,
          });
        } catch (error) {
          teardown();
          setErrorKey(permissionErrorKey(error));
        }
      })();
    },
    [changeStatus, createSession, detectCameras, sendToPeer, showNotice, teardown],
  );

  const accept = useCallback(() => {
    const incoming = incomingRef.current;
    if (!incoming) return;
    if (!mediaSupported()) {
      setErrorKey("call.failed");
      teardown();
      return;
    }
    setErrorKey(null);
    setElapsed(0);
    setPeer(incoming.from);
    setKind(incoming.kind);
    changeStatus("connecting");
    void (async () => {
      try {
        const session = await createSession(incoming.from, incoming.kind, "callee", incoming.callId);
        sessionRef.current = session;
        setLocalStream(session.localStream);
        setRemoteStream(session.remoteStream);
        setMicOn(true);
        setCamOn(session.localStream.getVideoTracks().length > 0);
        if (incoming.kind === "video") detectCameras();
        session.pendingIce.push(...earlyIceRef.current);
        earlyIceRef.current = [];
        await session.pc.setRemoteDescription(incoming.sdp);
        session.remoteSet = true;
        flushIce(session);
        const answer = await session.pc.createAnswer();
        await session.pc.setLocalDescription(answer);
        sendToPeer(incoming.from.id, "answer", {
          callId: incoming.callId,
          from: meRef.current,
          sdp: session.pc.localDescription,
        });
        incomingRef.current = null;
        changeStatus("active");
      } catch (error) {
        teardown();
        setErrorKey(permissionErrorKey(error));
      }
    })();
  }, [changeStatus, createSession, detectCameras, flushIce, sendToPeer, teardown]);

  const decline = useCallback(() => {
    const incoming = incomingRef.current;
    if (incoming) {
      sendToPeer(incoming.from.id, "reject", { callId: incoming.callId, from: userIdRef.current });
    }
    teardown();
  }, [sendToPeer, teardown]);

  const hangUp = useCallback(() => {
    const session = sessionRef.current;
    if (session) {
      sendToPeer(session.peer.id, "end", { callId: session.callId, from: userIdRef.current });
      // Системное сообщение пишет только звонящий; активный звонок — с длительностью.
      if (session.role === "caller") {
        emitCallMessage(session, session.activeStartedAt ? "ended" : "missed");
      }
    } else {
      const incoming = incomingRef.current;
      if (incoming) {
        sendToPeer(incoming.from.id, "reject", { callId: incoming.callId, from: userIdRef.current });
      }
    }
    teardown();
  }, [emitCallMessage, sendToPeer, teardown]);

  const toggleMic = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    setMicOn((prev) => {
      const next = !prev;
      session.localStream.getAudioTracks().forEach((track) => {
        track.enabled = next;
      });
      return next;
    });
  }, []);

  const toggleCam = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    const hasVideo = session.localStream.getVideoTracks().length > 0;
    // Аудиозвонок: включаем камеру на лету, добавляя дорожку без сброса вызова.
    if (!hasVideo) {
      void (async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "user" },
            audio: false,
          });
          const track = stream.getVideoTracks()[0];
          if (!track) return;
          session.localStream.addTrack(track);
          session.pc.addTrack(track, session.localStream);
          session.kind = "video";
          setLocalStream(new MediaStream(session.localStream.getTracks()));
          setKind("video");
          setCamOn(true);
          detectCameras();
          await renegotiate(session);
        } catch {
          // доступ к камере не предоставлен — тихо игнорируем
        }
      })();
      return;
    }
    setCamOn((prev) => {
      const next = !prev;
      session.localStream.getVideoTracks().forEach((track) => {
        track.enabled = next;
      });
      return next;
    });
  }, [detectCameras, renegotiate]);

  /** Переключение режима аудиовыхода: громкая связь (динамик) / динамик телефона. */
  const toggleSpeaker = useCallback(() => {
    setSpeakerOn((prev) => !prev);
  }, []);

  /** Переключает фронтальную/тыловую камеру на телефоне, подменяя видеодорожку. */
  const switchCamera = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    void (async () => {
      try {
        const current = session.localStream.getVideoTracks()[0];
        const facing = current?.getSettings().facingMode === "environment" ? "user" : "environment";
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        });
        const nextTrack = stream.getVideoTracks()[0];
        const sender = session.pc.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(nextTrack);
        if (current) {
          current.stop();
          session.localStream.removeTrack(current);
        }
        session.localStream.addTrack(nextTrack);
        setLocalStream(new MediaStream(session.localStream.getTracks()));
      } catch {
        // смена камеры недоступна — тихо игнорируем
      }
    })();
  }, []);

  // --- Обработчики входящих сигналов ---

  const handleOffer = useCallback(
    (raw: unknown) => {
      const data = unwrapPayload<IncomingOffer>(raw);
      if (!data?.from || !data.callId || !data.kind || !data.sdp) return;
      if (statusRef.current !== "idle") {
        sendToPeer(data.from.id, "busy", { callId: data.callId, from: userIdRef.current });
        return;
      }
      incomingRef.current = data;
      earlyIceRef.current = [];
      setPeer(data.from);
      setKind(data.kind);
      changeStatus("incoming");
    },
    [changeStatus, sendToPeer],
  );

  const handleAnswer = useCallback(
    (raw: unknown) => {
      const data = unwrapPayload<{ callId: string; sdp: RTCSessionDescriptionInit }>(raw);
      const session = sessionRef.current;
      if (!data?.sdp || !session || session.role !== "caller") return;
      if (data.callId && data.callId !== session.callId) return;
      void (async () => {
        try {
          await session.pc.setRemoteDescription(data.sdp);
          session.remoteSet = true;
          flushIce(session);
          changeStatus("active");
        } catch {
          setErrorKey("call.failed");
          teardown();
        }
      })();
    },
    [changeStatus, flushIce, teardown],
  );

  const handleIce = useCallback(
    (raw: unknown) => {
      const data = unwrapPayload<{ callId: string; candidate: RTCIceCandidateInit }>(raw);
      if (!data?.candidate) return;
      const session = sessionRef.current;
      if (session && (!data.callId || data.callId === session.callId)) {
        if (session.remoteSet) {
          void session.pc.addIceCandidate(data.candidate).catch(() => {});
        } else {
          session.pendingIce.push(data.candidate);
        }
      } else {
        earlyIceRef.current.push(data.candidate);
      }
    },
    [],
  );

  // Повторная негоциация: собеседник добавил трек (включил камеру) — принимаем и отвечаем.
  const handleRenegotiate = useCallback(
    (raw: unknown) => {
      const data = unwrapPayload<{ callId: string; sdp: RTCSessionDescriptionInit }>(raw);
      const session = sessionRef.current;
      if (!data?.sdp || !session) return;
      if (data.callId && data.callId !== session.callId) return;
      void (async () => {
        try {
          await session.pc.setRemoteDescription(data.sdp);
          const answer = await session.pc.createAnswer();
          await session.pc.setLocalDescription(answer);
          sendToPeer(session.peer.id, "renegotiate-answer", {
            callId: session.callId,
            from: userIdRef.current,
            sdp: session.pc.localDescription,
          });
        } catch {
          // игнорируем сбой повторной негоциации
        }
      })();
    },
    [sendToPeer],
  );

  const handleRenegotiateAnswer = useCallback((raw: unknown) => {
    const data = unwrapPayload<{ callId: string; sdp: RTCSessionDescriptionInit }>(raw);
    const session = sessionRef.current;
    if (!data?.sdp || !session) return;
    void session.pc.setRemoteDescription(data.sdp).catch(() => {});
  }, []);

  const handleReject = useCallback(() => {
    const session = sessionRef.current;
    const wasCaller = session?.role === "caller";
    if (session && wasCaller) emitCallMessage(session, "declined");
    teardown();
    if (wasCaller) showNotice("call.declined");
  }, [emitCallMessage, showNotice, teardown]);

  const handleBusy = useCallback(() => {
    teardown();
    showNotice("call.busy");
  }, [showNotice, teardown]);

  const handleEnd = useCallback(() => {
    const previous = statusRef.current;
    const session = sessionRef.current;
    if (session?.role === "caller") {
      emitCallMessage(session, session.activeStartedAt ? "ended" : "missed");
    }
    teardown();
    if (previous === "active" || previous === "outgoing" || previous === "connecting") {
      showNotice("call.ended");
    }
  }, [emitCallMessage, showNotice, teardown]);

  // Личный канал входящих сигналов: подписываемся, пока пользователь в сети.
  useEffect(() => {
    if (!configured || !user) return;
    const supabase = getSupabase();
    if (!supabase) return;
    const channel = supabase.channel(`flaro-call:${user.id}`, {
      config: { broadcast: { self: false } },
    });
    channel
      .on("broadcast", { event: "offer" }, (message) => handleOffer(message))
      .on("broadcast", { event: "answer" }, (message) => handleAnswer(message))
      .on("broadcast", { event: "ice" }, (message) => handleIce(message))
      .on("broadcast", { event: "renegotiate" }, (message) => handleRenegotiate(message))
      .on("broadcast", { event: "renegotiate-answer" }, (message) => handleRenegotiateAnswer(message))
      .on("broadcast", { event: "reject" }, () => handleReject())
      .on("broadcast", { event: "busy" }, () => handleBusy())
      .on("broadcast", { event: "end" }, () => handleEnd())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [
    configured,
    user,
    handleOffer,
    handleAnswer,
    handleIce,
    handleRenegotiate,
    handleRenegotiateAnswer,
    handleReject,
    handleBusy,
    handleEnd,
  ]);

  // Сбрасываем звонок при выходе из аккаунта: сессия глушится полностью.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) return;
    return () => teardown();
  }, [userId, teardown]);

  // Таймер длительности активного звонка. Отсчёт начинается с момента перехода в "active".
  useEffect(() => {
    if (status !== "active") return;
    const startedAt = Date.now();
    if (sessionRef.current && !sessionRef.current.activeStartedAt) {
      sessionRef.current.activeStartedAt = startedAt;
    }
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Гудки ожидания для звонящего и рингтон для входящего; глушим при ответе/сбросе.
  useEffect(() => {
    if (status === "incoming") {
      startIncomingTone();
    } else if (status === "outgoing") {
      startOutgoingTone();
    } else {
      stopCallTones();
    }
    return () => stopCallTones();
  }, [status]);

  // Разблокировка аудиоконтекста по первому касанию (обязательно для iOS Safari/PWA).
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  // Полная очистка при уходе со страницы: глушим камеру/микрофон и отписываемся от каналов.
  useEffect(() => {
    const channels = peerChannelsRef.current;
    return () => {
      const session = sessionRef.current;
      if (session) {
        try {
          session.pc.close();
        } catch {
          // уже закрыто
        }
        session.localStream.getTracks().forEach((track) => track.stop());
      }
      const supabase = getSupabase();
      channels.forEach((entry) => supabase?.removeChannel(entry.channel));
      channels.clear();
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const value = useMemo<CallValue>(
    () => ({ status, kind, peer, micOn, camOn, canSwitchCamera, startCall }),
    [status, kind, peer, micOn, camOn, canSwitchCamera, startCall],
  );

  const toastKey = errorKey ?? noticeKey;

  return (
    <CallContext.Provider value={value}>
      {children}
      {status === "incoming" && peer ? (
        <IncomingCall peer={peer} kind={kind} t={t} onAccept={accept} onDecline={decline} />
      ) : null}
      {(status === "outgoing" || status === "connecting" || status === "active") && peer ? (
        <CallScreen
          kind={kind}
          status={status}
          peer={peer}
          localStream={localStream}
          remoteStream={remoteStream}
          micOn={micOn}
          camOn={camOn}
          speakerOn={speakerOn}
          canSwitchCamera={canSwitchCamera}
          elapsed={elapsed}
          t={t}
          onToggleMic={toggleMic}
          onToggleCam={toggleCam}
          onToggleSpeaker={toggleSpeaker}
          onSwitchCamera={switchCamera}
          onHangUp={hangUp}
        />
      ) : null}
      {toastKey ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[110] flex justify-center px-6">
          <div className="rounded-full border border-zinc-800 bg-black px-4 py-2 text-sm text-white">
            {t(toastKey)}
          </div>
        </div>
      ) : null}
    </CallContext.Provider>
  );
}

export function useCall() {
  const value = useContext(CallContext);
  if (!value) throw new Error("useCall должен вызываться внутри CallProvider");
  return value;
}

/** Видеоповерхность: привязывает поток к <video> и корректно запускает воспроизведение. */
function VideoSurface({
  stream,
  muted = false,
  mirrored = false,
  className,
  videoRef,
}: {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  className?: string;
  /** Внешний ref на <video> — нужен для управления аудиовыходом (громкая связь). */
  videoRef?: React.RefObject<HTMLVideoElement | null>;
}) {
  const internalRef = useRef<HTMLVideoElement>(null);
  const ref = videoRef ?? internalRef;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.srcObject = stream ?? null;
    if (stream) {
      void element.play().catch(() => {});
    }
    return () => {
      element.srcObject = null;
    };
  }, [stream, ref]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      // Атрибут webkit-playsinline нужен для корректного воспроизведения в iOS Safari/PWA.
      webkit-playsinline="true"
      className={`${className ?? ""} ${mirrored ? "-scale-x-100" : ""}`}
    />
  );
}

function CallControlButton({
  label,
  active,
  large = false,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  large?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={`grid place-items-center rounded-full border border-zinc-800 transition active:scale-95 ${
        large ? "h-16 w-16" : "h-14 w-14"
      } ${active ? "bg-white text-black" : "bg-zinc-900 text-white hover:bg-zinc-800"}`}
    >
      {children}
    </button>
  );
}

function CallScreen({
  kind,
  status,
  peer,
  localStream,
  remoteStream,
  micOn,
  camOn,
  speakerOn,
  canSwitchCamera,
  elapsed,
  t,
  onToggleMic,
  onToggleCam,
  onToggleSpeaker,
  onSwitchCamera,
  onHangUp,
}: {
  kind: CallKind;
  status: CallStatus;
  peer: Author;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micOn: boolean;
  camOn: boolean;
  speakerOn: boolean;
  canSwitchCamera: boolean;
  elapsed: number;
  t: (key: TranslationKey) => string;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleSpeaker: () => void;
  onSwitchCamera: () => void;
  onHangUp: () => void;
}) {
  const remoteRef = useRef<HTMLVideoElement>(null);

  // Регулировка усиления и маршрутизации звука при переключении режима вывода.
  useEffect(() => {
    const element = remoteRef.current;
    if (!element) return;
    element.volume = speakerOn ? 1 : 0.8;
    const sinkable = element as HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> };
    if (typeof sinkable.setSinkId === "function") {
      // setSinkId поддерживается не везде — строка "communications" может отсутствовать.
      void sinkable.setSinkId(speakerOn ? "" : "communications").catch(() => {});
    }
  }, [speakerOn, remoteStream]);

  const statusText =
    status === "active"
      ? formatDuration(elapsed)
      : status === "connecting"
        ? t("call.connecting")
        : t("call.calling");

  return (
    <div className="fixed inset-0 z-[100] bg-black text-white">
      {/* Удалённый поток: заполняет экран, а для аудиозвонка просто воспроизводит звук */}
      <VideoSurface
        stream={remoteStream}
        videoRef={remoteRef}
        className="absolute inset-0 h-full w-full object-cover"
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-0.5 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] text-center">
        <span className="flex items-center gap-1.5 text-[17px] font-bold">
          {peer.display_name}
          {peer.is_verified ? <span className="text-xs text-zinc-400">✓</span> : null}
        </span>
        <span className="text-sm text-zinc-400">{statusText}</span>
      </div>

      {kind === "video" && localStream ? (
        <VideoSurface
          stream={localStream}
          muted
          mirrored
          className="absolute right-3 top-20 h-44 w-32 rounded-2xl border border-zinc-800 object-cover"
        />
      ) : null}

      {kind === "audio" ? (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3">
            <Avatar url={peer.avatar_url} name={peer.display_name} size={112} />
            <span className="text-xl font-bold">{peer.display_name}</span>
            <span className="text-sm text-zinc-400">{statusText}</span>
          </div>
        </div>
      ) : null}

      <div
        className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-4 px-6"
        style={{
          paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))",
          paddingTop: "1.5rem",
        }}
      >
        <CallControlButton label={micOn ? t("call.mute") : t("call.unmute")} active={!micOn} onClick={onToggleMic}>
          {micOn ? <MicIcon /> : <MicOffIcon />}
        </CallControlButton>

        {kind === "audio" ? (
          <>
            {/* Громкая связь: переключение режима аудиовыхода вместо кнопки смены камеры. */}
            <CallControlButton
              label={speakerOn ? t("call.earpiece") : t("call.speaker")}
              active={speakerOn}
              onClick={onToggleSpeaker}
            >
              {speakerOn ? <SpeakerIcon /> : <SpeakerOffIcon />}
            </CallControlButton>
            {/* Во время аудиозвонка можно включить видео без сброса вызова. */}
            <CallControlButton label={t("call.cameraOn")} active={false} onClick={onToggleCam}>
              <CamIcon />
            </CallControlButton>
          </>
        ) : null}

        {kind === "video" ? (
          <>
            <CallControlButton
              label={camOn ? t("call.cameraOff") : t("call.cameraOn")}
              active={!camOn}
              onClick={onToggleCam}
            >
              {camOn ? <CamIcon /> : <CamOffIcon />}
            </CallControlButton>
            {canSwitchCamera ? (
              <CallControlButton label={t("call.switchCamera")} active={false} onClick={onSwitchCamera}>
                <SwitchCamIcon />
              </CallControlButton>
            ) : null}
          </>
        ) : null}

        <CallControlButton label={t("call.end")} active large onClick={onHangUp}>
          <PhoneDownIcon />
        </CallControlButton>
      </div>
    </div>
  );
}

function IncomingCall({
  peer,
  kind,
  t,
  onAccept,
  onDecline,
}: {
  peer: Author;
  kind: CallKind;
  t: (key: TranslationKey) => string;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const label = kind === "video" ? t("call.incomingVideo") : t("call.incomingAudio");
  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/85 px-6 text-white">
      <div className="w-full max-w-sm rounded-3xl border border-zinc-800 bg-black p-6 text-center">
        <div className="flex justify-center">
          <Avatar url={peer.avatar_url} name={peer.display_name} size={96} />
        </div>
        <h2 className="mt-4 truncate text-xl font-bold">{peer.display_name}</h2>
        <p className="truncate text-sm text-zinc-400">@{peer.username}</p>
        <p className="mt-3 text-sm text-zinc-300">{label}</p>
        <div className="mt-7 flex items-center justify-center gap-8">
          <div className="flex flex-col items-center gap-2">
            <CallControlButton label={t("call.decline")} active onClick={onDecline}>
              <PhoneDownIcon />
            </CallControlButton>
            <span className="text-xs text-zinc-500">{t("call.decline")}</span>
          </div>
          <div className="flex flex-col items-center gap-2">
            <CallControlButton label={t("call.accept")} active={false} onClick={onAccept}>
              {kind === "video" ? <VideoIcon /> : <PhoneIcon />}
            </CallControlButton>
            <span className="text-xs text-zinc-500">{t("call.accept")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M6.6 3.5c.5-.1 1 .2 1.2.7l1.3 3.1c.2.5 0 1-.4 1.3l-1.4 1a12.3 12.3 0 0 0 4.9 4.9l1-1.4c.3-.4.8-.6 1.3-.4l3.1 1.3c.5.2.8.7.7 1.2l-.4 2A2 2 0 0 1 16 19.7 15.5 15.5 0 0 1 4.3 8a2 2 0 0 1 1.9-2.4l2-.4Z" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M4 6.5A2 2 0 0 1 6 4.5h7a2 2 0 0 1 2 2v3l3.2-2a1 1 0 0 1 1.8.9v7.2a1 1 0 0 1-1.8.9l-3.2-2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-11Z" />
    </svg>
  );
}

function PhoneDownIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden>
      <path d="M12 9c-2.4 0-4.7.5-6.7 1.5-.6.3-1 .9-1 1.6v1.6c0 .7.6 1.3 1.3 1.3h2.1c.5 0 1-.3 1.2-.8l.5-1.3c.8-.2 1.6-.3 2.6-.3s1.8.1 2.6.3l.5 1.3c.2.5.7.8 1.2.8h2.1c.7 0 1.3-.6 1.3-1.3v-1.6c0-.7-.4-1.3-1-1.6A15.6 15.6 0 0 0 12 9Z" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Z" />
      <path d="M6 11a1 1 0 0 1 2 0 4 4 0 0 0 8 0 1 1 0 1 1 2 0 6 6 0 0 1-5 5.91V20h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-3.09A6 6 0 0 1 6 11Z" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M4.3 3.3 20.7 19.7a1 1 0 0 1-1.4 1.4l-3.1-3.1A6 6 0 0 1 13 17.9V20h2a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2h2v-2.09A6 6 0 0 1 6 11a1 1 0 0 1 2 0 4 4 0 0 0 5.8 3.6L12.5 13.4A3 3 0 0 1 9 11V9.4L3.3 3.7a1 1 0 0 1 1.4-1.4ZM12 3a3 3 0 0 1 3 3v4.2l-4.4-4.4A3 3 0 0 1 12 3Z" />
    </svg>
  );
}

function CamIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M4 6.5A2 2 0 0 1 6 4.5h7a2 2 0 0 1 2 2v3l3.2-2a1 1 0 0 1 1.8.9v7.2a1 1 0 0 1-1.8.9l-3.2-2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-11Z" />
    </svg>
  );
}

function CamOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M3.3 2.3 21.7 20.7a1 1 0 0 1-1.4 1.4l-2.2-2.2H6a2 2 0 0 1-2-2V8.1L2 6.7a1 1 0 0 1 1.3-1.5Zm2.9 2.2h6.8a2 2 0 0 1 2 2v3l3.2-2a1 1 0 0 1 1.8.9v4.4l-4-4V6.5Zm-2 3.6 8 8H6a.5.5 0 0 1-.5-.5V8.1Z" />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M3 9.5A1.5 1.5 0 0 1 4.5 8h2.7l3.6-3.1A1 1 0 0 1 12.5 5.7v12.6a1 1 0 0 1-1.7.8L7.2 16H4.5A1.5 1.5 0 0 1 3 14.5v-5Z" />
      <path d="M15.6 8.4a1 1 0 0 1 1.4 0 5 5 0 0 1 0 7.2 1 1 0 1 1-1.4-1.4 3 3 0 0 0 0-4.4 1 1 0 0 1 0-1.4Z" />
      <path d="M18.5 5.5a1 1 0 0 1 1.4 0 9 9 0 0 1 0 13 1 1 0 0 1-1.4-1.4 7 7 0 0 0 0-10.2 1 1 0 0 1 0-1.4Z" />
    </svg>
  );
}

function SpeakerOffIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden>
      <path d="M3 9.5A1.5 1.5 0 0 1 4.5 8h2.7l3.6-3.1A1 1 0 0 1 12.5 5.7v12.6a1 1 0 0 1-1.7.8L7.2 16H4.5A1.5 1.5 0 0 1 3 14.5v-5Z" />
      <path d="M15.3 9.3a1 1 0 0 1 1.4 0l1.3 1.3 1.3-1.3a1 1 0 1 1 1.4 1.4L19.4 12l1.3 1.3a1 1 0 0 1-1.4 1.4L18 13.4l-1.3 1.3a1 1 0 0 1-1.4-1.4l1.3-1.3-1.3-1.3a1 1 0 0 1 0-1.4Z" />
    </svg>
  );
}

function SwitchCamIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 9a8 8 0 0 1 13.2-3.4L20 8" />
      <path d="M20 4v4h-4" />
      <path d="M20 15a8 8 0 0 1-13.2 3.4L4 16" />
      <path d="M4 20v-4h4" />
    </svg>
  );
}

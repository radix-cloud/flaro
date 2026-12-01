/**
 * Синтезатор звуковых сигналов звонков Flaro на Web Audio API.
 *
 * Внешние mp3/wav файлы не используются — гудки и рингтон генерируются
 * осцилляторами. AudioContext создаётся лениво и разблокируется по клику
 * пользователя (обязательное условие для автозапуска звука в iOS Safari/PWA).
 */

let ctx: AudioContext | null = null;
let activeStop: (() => void) | null = null;

type AudioContextCtor = typeof AudioContext;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  return ctx;
}

/** Инициализирует и разблокирует аудиоконтекст. Вызывать по пользовательскому клику. */
export function unlockAudio() {
  const context = getContext();
  if (context && context.state === "suspended") {
    void context.resume().catch(() => {});
  }
}

/** Один короткий мягкий тон с плавной огибающей (без щелчков). */
function beep(context: AudioContext, freq: number, when: number, duration: number, peak: number) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(peak, when + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(when);
  osc.stop(when + duration + 0.05);
}

/** Запускает повторяющийся рисунок из нот и возвращает функцию остановки. */
function scheduleBursts(
  context: AudioContext,
  notes: [number, number][],
  intervalMs: number,
  peak: number,
): () => void {
  const run = () => {
    const now = context.currentTime + 0.03;
    let offset = 0;
    for (const [freq, duration] of notes) {
      beep(context, freq, now + offset, duration, peak);
      offset += duration + 0.12;
    }
  };
  run();
  const id = window.setInterval(run, intervalMs);
  return () => window.clearInterval(id);
}

/** Строгий минималистичный рингтон входящего звонка. */
export function startIncomingTone() {
  stopCallTones();
  const context = getContext();
  if (!context) return;
  void context.resume().catch(() => {});
  const notes: [number, number][] = [
    [587.33, 0.22],
    [783.99, 0.22],
  ];
  activeStop = scheduleBursts(context, notes, 1600, 0.14);
}

/** Мягкие периодические гудки ожидания для звонящего. */
export function startOutgoingTone() {
  stopCallTones();
  const context = getContext();
  if (!context) return;
  void context.resume().catch(() => {});
  const notes: [number, number][] = [
    [440, 0.25],
    [440, 0.25],
  ];
  activeStop = scheduleBursts(context, notes, 3000, 0.06);
}

/** Останавливает все активные осцилляторы и планировщик. */
export function stopCallTones() {
  if (activeStop) {
    activeStop();
    activeStop = null;
  }
}

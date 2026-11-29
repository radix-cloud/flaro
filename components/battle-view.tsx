"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useAuth } from "@/components/auth-provider";
import { useI18n } from "@/components/i18n-provider";
import { formatRelative } from "@/lib/format";
import type { TranslateFn } from "@/lib/i18n";
import {
  BOARD_SIZE,
  COOLDOWN_MS,
  PALETTE,
  cooldownKey,
  cooldownMs,
  fetchPixelAuthors,
  fetchPixels,
  pixelKey,
  placePixel,
  subscribePixels,
  type PixelCell,
} from "@/lib/pixels";
import { errorText } from "@/lib/supabase";
import type { Author } from "@/lib/types";

/** Минимальный и максимальный масштаб (размер одной клетки на экране, в px). */
const MIN_SCALE = 3;
const MAX_SCALE = 48;
/** Порог масштаба, после которого включается тонкая сетка. */
const GRID_FROM_SCALE = 8;
/** Допустимое смещение указателя, после которого жест считается перетаскиванием. */
const DRAG_THRESHOLD = 4;

type Cell = { x: number; y: number };
type Point = { x: number; y: number };
type Transform = { scale: number; tx: number; ty: number };

/** Сравнивает две клетки по координатам. */
function sameCell(a: Cell | null, b: Cell | null) {
  if (!a || !b) return a === b;
  return a.x === b.x && a.y === b.y;
}

/** Собирает содержимое плашки «кто и когда поставил пиксель». */
function buildTooltip(pixel: PixelCell, author: Author | null, tr: TranslateFn, locale: string) {
  const head = document.createElement("div");
  head.className = "flex items-center gap-2";
  const swatch = document.createElement("span");
  swatch.className = "h-3 w-3 shrink-0 rounded-sm border border-line";
  swatch.style.backgroundColor = pixel.color;
  const name = document.createElement("span");
  name.className = "truncate font-bold";
  name.textContent = author ? `@${author.username}` : tr("battle.unknownAuthor");
  head.append(swatch, name);

  const time = document.createElement("div");
  time.className = "mt-1 text-muted";
  time.textContent = `${formatRelative(pixel.updatedAt, locale, tr)} · ${new Date(pixel.updatedAt).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  })}`;

  const coords = document.createElement("div");
  coords.className = "text-muted";
  coords.textContent = tr("battle.tooltipCell", { x: pixel.x, y: pixel.y });

  const wrap = document.createElement("div");
  wrap.append(head, time, coords);
  return wrap;
}

export function BattleView() {
  const { configured, user, profile } = useAuth();
  const { t: tr, locale } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  // Данные холста и авторов изменяются часто — держим их в ref, чтобы не гонять ререндеры.
  const pixelsRef = useRef<Map<string, PixelCell>>(new Map());
  const authorsRef = useRef<Map<string, Author>>(new Map());
  const transform = useRef<Transform>({ scale: 16, tx: 0, ty: 0 });
  const sizeRef = useRef({ w: 0, h: 0 });
  const initializedRef = useRef(false);

  // Состояние жеста.
  const pointers = useRef<Map<number, Point>>(new Map());
  const panRef = useRef<{ id: number; startX: number; startY: number; tx: number; ty: number; moved: boolean } | null>(null);
  const pinchRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);

  // Подсветка клеток (ref — для отрисовки, state — для плашки автора).
  const selectedRef = useRef<Cell | null>(null);
  const hoverRef = useRef<Cell | null>(null);
  const ownAuthorRef = useRef<Author | null>(null);

  // Очередь на подгрузку профилей авторов (батчами).
  const pendingAuthors = useRef<Set<string>>(new Set());
  const authorTimer = useRef<number | null>(null);

  const [selected, setSelected] = useState<Cell | null>(null);
  const [hover, setHover] = useState<Cell | null>(null);
  const [color, setColor] = useState<string>(PALETTE[4]);
  const [epoch, setEpoch] = useState(0);
  const [loading, setLoading] = useState(configured);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(0);

  const remaining = cooldownUntil > now ? cooldownUntil - now : 0;
  const remainingSec = Math.ceil(remaining / 1000);

  // Собственный профиль держим в ref, чтобы ставить плашку без лишнего запроса.
  useEffect(() => {
    ownAuthorRef.current = profile ?? null;
  }, [profile]);

  // Подгружает профили авторов новой порции пикселей.
  const ensureAuthor = useCallback((userId: string) => {
    if (authorsRef.current.has(userId)) return;
    if (ownAuthorRef.current && ownAuthorRef.current.id === userId) {
      authorsRef.current.set(userId, ownAuthorRef.current);
      return;
    }
    pendingAuthors.current.add(userId);
    if (authorTimer.current === null) {
      authorTimer.current = window.setTimeout(() => {
        authorTimer.current = null;
        const ids = [...pendingAuthors.current];
        pendingAuthors.current.clear();
        if (ids.length === 0) return;
        fetchPixelAuthors(ids)
          .then((rows) => {
            rows.forEach((author) => authorsRef.current.set(author.id, author));
            setEpoch((value) => value + 1);
          })
          .catch(() => {});
      }, 250);
    }
  }, []);

  /** Применяет пиксель (свой или из Realtime) и запускает перерисовку. */
  const applyPixel = useCallback(
    (pixel: PixelCell) => {
      pixelsRef.current.set(pixelKey(pixel.x, pixel.y), pixel);
      ensureAuthor(pixel.userId);
      setEpoch((value) => value + 1);
    },
    [ensureAuthor],
  );

  /** Ограничивает смещение так, чтобы поле не улетало за пределы контейнера. */
  const clampAxis = useCallback((value: number, size: number, board: number) => {
    if (board <= size) return Math.min(size - board, Math.max(0, value));
    return Math.min(0, Math.max(size - board, value));
  }, []);

  const clampTransform = useCallback(() => {
    const t = transform.current;
    const { w, h } = sizeRef.current;
    const board = BOARD_SIZE * t.scale;
    t.tx = clampAxis(t.tx, w, board);
    t.ty = clampAxis(t.ty, h, board);
  }, [clampAxis]);

  /** Перерисовывает холст: фон поля, пиксели, сетку, рамку, подсветку и плашку. */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width === 0 || height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const { scale, tx, ty } = transform.current;
    const board = BOARD_SIZE * scale;
    // Целые границы клетки — чтобы соседние пиксели не давали швов.
    const edgeX = (index: number) => Math.round(tx + index * scale);
    const edgeY = (index: number) => Math.round(ty + index * scale);

    // Само поле: белый фон и залитые клетки.
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(tx, ty, board, board);
    pixelsRef.current.forEach((cell) => {
      const px = edgeX(cell.x);
      const py = edgeY(cell.y);
      ctx.fillStyle = cell.color;
      ctx.fillRect(px, py, edgeX(cell.x + 1) - px, edgeY(cell.y + 1) - py);
    });

    // Тонкая сетка при достаточном приближении.
    if (scale >= GRID_FROM_SCALE) {
      ctx.strokeStyle = "rgba(0, 0, 0, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= BOARD_SIZE; i += 1) {
        const gx = edgeX(i) + 0.5;
        ctx.moveTo(gx, ty);
        ctx.lineTo(gx, ty + board);
        const gy = edgeY(i) + 0.5;
        ctx.moveTo(tx, gy);
        ctx.lineTo(tx + board, gy);
      }
      ctx.stroke();
    }

    // Внешняя рамка поля.
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(tx) + 0.5, Math.round(ty) + 0.5, board - 1, board - 1);

    // Подсветка выбранной и наведённой клетки (видна и на белом, и на чёрном).
    const paintCell = (cell: Cell, strong: boolean) => {
      const px = edgeX(cell.x);
      const py = edgeY(cell.y);
      const pw = edgeX(cell.x + 1) - px;
      const ph = edgeY(cell.y + 1) - py;
      ctx.lineWidth = strong ? 3 : 2;
      ctx.strokeStyle = "#FFFFFF";
      ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#000000";
      ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
    };
    if (hoverRef.current && !sameCell(hoverRef.current, selectedRef.current)) {
      paintCell(hoverRef.current, false);
    }
    if (selectedRef.current) paintCell(selectedRef.current, true);

    // Позиционируем и заполняем плашку активной клетки.
    const tip = tooltipRef.current;
    if (tip) {
      const active = hoverRef.current ?? selectedRef.current;
      const pixel = active ? pixelsRef.current.get(pixelKey(active.x, active.y)) ?? null : null;
      if (!active || !pixel) {
        tip.style.display = "none";
      } else {
        const sx = edgeX(active.x);
        const sy = edgeY(active.y);
        const cell = edgeX(active.x + 1) - sx;
        const above = sy > 72;
        const cx = Math.min(width - 110, Math.max(110, sx + cell / 2));
        tip.style.display = "block";
        tip.style.left = `${cx}px`;
        tip.style.top = above ? `${sy - 8}px` : `${sy + cell + 8}px`;
        tip.style.transform = above ? "translate(-50%, -100%)" : "translate(-50%, 0)";
        tip.replaceChildren(buildTooltip(pixel, authorsRef.current.get(pixel.userId) ?? null, tr, locale));
      }
    }
  }, [tr, locale]);

  /** Переводит координаты экрана в клетку поля. */
  const screenToCell = useCallback((clientX: number, clientY: number): Cell | null => {
    const container = containerRef.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const t = transform.current;
    const wx = (clientX - rect.left - t.tx) / t.scale;
    const wy = (clientY - rect.top - t.ty) / t.scale;
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    if (x < 0 || y < 0 || x >= BOARD_SIZE || y >= BOARD_SIZE) return null;
    return { x, y };
  }, []);

  /** Приближает/отдаляет так, чтобы точка (ax, ay) осталась на месте. */
  const zoomAt = useCallback(
    (ax: number, ay: number, factor: number) => {
      const t = transform.current;
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, t.scale * factor));
      if (next === t.scale) return;
      const k = next / t.scale;
      t.tx = ax - (ax - t.tx) * k;
      t.ty = ay - (ay - t.ty) * k;
      t.scale = next;
      clampTransform();
    },
    [clampTransform],
  );

  /** Вписывает поле в контейнер целиком. */
  const fitView = useCallback(() => {
    const { w, h } = sizeRef.current;
    if (w === 0 || h === 0) return;
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, (Math.min(w, h) / BOARD_SIZE) * 0.94));
    const t = transform.current;
    t.scale = scale;
    t.tx = (w - BOARD_SIZE * scale) / 2;
    t.ty = (h - BOARD_SIZE * scale) / 2;
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      const { w, h } = sizeRef.current;
      zoomAt(w / 2, h / 2, factor);
      draw();
    },
    [draw, zoomAt],
  );

  const resetView = useCallback(() => {
    initializedRef.current = true;
    fitView();
    draw();
  }, [draw, fitView]);

  // Размер контейнера: при первом замере вписываем поле, дальше только ограничиваем смещение.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      const rect = container.getBoundingClientRect();
      sizeRef.current = { w: rect.width, h: rect.height };
      if (!initializedRef.current && rect.width > 0) {
        initializedRef.current = true;
        fitView();
      } else {
        clampTransform();
      }
      draw();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [clampTransform, draw, fitView]);

  // Перерисовка при изменении подсветки или данных холста.
  useEffect(() => {
    draw();
  }, [draw, epoch, hover, selected]);

  // Загрузка текущего состояния холста.
  useEffect(() => {
    if (!configured) return;
    let active = true;
    fetchPixels()
      .then((rows) => {
        if (!active) return;
        const map = new Map<string, PixelCell>();
        const ids = new Set<string>();
        rows.forEach((cell) => {
          map.set(pixelKey(cell.x, cell.y), cell);
          ids.add(cell.userId);
        });
        pixelsRef.current = map;
        setLoading(false);
        setEpoch((value) => value + 1);
        fetchPixelAuthors([...ids])
          .then((authors) => {
            if (!active) return;
            authors.forEach((author) => authorsRef.current.set(author.id, author));
            setEpoch((value) => value + 1);
          })
          .catch(() => {});
      })
      .catch((cause) => {
        if (!active) return;
        setError(errorText(cause));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [configured]);

  // Realtime: чужой пиксель появляется у всех без перезагрузки.
  useEffect(() => {
    if (!configured) return;
    const unsubscribe = subscribePixels((pixel) => {
      applyPixel(pixel);
    });
    return unsubscribe;
  }, [applyPixel, configured]);

  // Тикаем таймер кулдауна.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  // Восстанавливаем незавершённый кулдаун после перезагрузки страницы.
  useEffect(() => {
    if (!user) return;
    let active = true;
    const stored = Number(window.localStorage.getItem(cooldownKey(user.id)) ?? 0);
    Promise.resolve().then(() => {
      if (active && stored > Date.now()) setCooldownUntil(stored);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const commitSelected = useCallback((cell: Cell | null) => {
    selectedRef.current = cell;
    setSelected(cell);
  }, []);

  const commitHover = useCallback((cell: Cell | null) => {
    if (sameCell(hoverRef.current, cell)) return;
    hoverRef.current = cell;
    setHover(cell);
  }, []);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.setPointerCapture(event.pointerId);
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      pointers.current.set(event.pointerId, point);

      if (pointers.current.size === 1) {
        panRef.current = {
          id: event.pointerId,
          startX: point.x,
          startY: point.y,
          tx: transform.current.tx,
          ty: transform.current.ty,
          moved: false,
        };
        pinchRef.current = null;
      } else if (pointers.current.size === 2) {
        panRef.current = null;
        const [a, b] = [...pointers.current.values()];
        pinchRef.current = {
          dist: Math.hypot(a.x - b.x, a.y - b.y),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
        };
      }
    },
    [],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (!pointers.current.has(event.pointerId)) {
        // Наведение мышью (без нажатия) — показываем плашку автора.
        if (event.pointerType === "mouse") commitHover(screenToCell(event.clientX, event.clientY));
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      pointers.current.set(event.pointerId, point);

      if (pointers.current.size >= 2 && pinchRef.current) {
        // Щипок двумя пальцами: масштаб + смещение по середине жеста.
        const [a, b] = [...pointers.current.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const previous = pinchRef.current;
        if (previous.dist > 0) {
          zoomAt(midX, midY, dist / previous.dist);
          transform.current.tx += midX - previous.midX;
          transform.current.ty += midY - previous.midY;
          clampTransform();
        }
        pinchRef.current = { dist, midX, midY };
        draw();
        return;
      }

      const pan = panRef.current;
      if (!pan) return;
      const dx = point.x - pan.startX;
      const dy = point.y - pan.startY;
      if (!pan.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) pan.moved = true;
      if (pan.moved) {
        transform.current.tx = pan.tx + dx;
        transform.current.ty = pan.ty + dy;
        clampTransform();
        draw();
      }
    },
    [clampTransform, commitHover, draw, screenToCell, zoomAt],
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const wasTracked = pointers.current.has(event.pointerId);
      pointers.current.delete(event.pointerId);
      const pan = panRef.current;
      if (wasTracked && pan && pan.id === event.pointerId && !pan.moved) {
        // Короткое касание без движения — выбор клетки.
        commitSelected(screenToCell(event.clientX, event.clientY));
        if (event.pointerType !== "mouse") commitHover(null);
      }
      panRef.current = null;
      if (pointers.current.size < 2) pinchRef.current = null;
      if (pointers.current.size === 1) {
        // Перебазируем оставшийся палец, чтобы не было скачка.
        const [id, point] = [...pointers.current.entries()][0];
        panRef.current = {
          id,
          startX: point.x,
          startY: point.y,
          tx: transform.current.tx,
          ty: transform.current.ty,
          moved: false,
        };
      }
    },
    [commitHover, commitSelected, screenToCell],
  );

  const onPointerCancel = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(event.pointerId);
    panRef.current = null;
    pinchRef.current = null;
  }, []);

  // Колесо мыши: приближаем к курсору (нативный слушатель, чтобы отменить прокрутку страницы).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      zoomAt(event.clientX - rect.left, event.clientY - rect.top, event.deltaY < 0 ? 1.15 : 1 / 1.15);
      draw();
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [draw, zoomAt]);

  // Убираем таймер батча авторов при размонтировании.
  useEffect(() => {
    return () => {
      if (authorTimer.current !== null) window.clearTimeout(authorTimer.current);
    };
  }, []);

  async function paint() {
    setError("");
    if (!user) {
      setError(tr("battle.errorLogin"));
      return;
    }
    const cell = selectedRef.current;
    if (!cell) {
      setError(tr("battle.errorSelect"));
      return;
    }
    if (remaining > 0 || busy) return;
    setBusy(true);
    try {
      const placed = await placePixel(cell.x, cell.y, color, user.id);
      applyPixel(placed);
      const until = Date.now() + cooldownMs(profile);
      setCooldownUntil(until);
      setNow(Date.now());
      window.localStorage.setItem(cooldownKey(user.id), String(until));
    } catch (cause) {
      setError(errorText(cause, tr));
    } finally {
      setBusy(false);
    }
  }

  const canPaint = configured && Boolean(user) && Boolean(selected) && remaining === 0 && !busy;

  return (
    <AppShell title="battle.title">
      <div className="flex flex-col">
        {/* Общий онлайн-холст 64×64 */}
        <div
          ref={containerRef}
          className="relative h-[58dvh] min-h-[320px] w-full touch-none select-none overflow-hidden bg-background md:h-[calc(100dvh-12rem)]"
          onContextMenu={(event) => event.preventDefault()}
        >
          <canvas
            ref={canvasRef}
            className="block h-full w-full touch-none select-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onPointerLeave={() => commitHover(null)}
          />

          {/* Кнопки масштаба */}
          <div className="absolute right-3 top-3 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => zoomBy(1.25)}
              aria-label={tr("battle.zoomIn")}
              className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-background/80 text-lg font-bold backdrop-blur-md transition hover:bg-hover"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => zoomBy(1 / 1.25)}
              aria-label={tr("battle.zoomOut")}
              className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-background/80 text-lg font-bold backdrop-blur-md transition hover:bg-hover"
            >
              −
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label={tr("battle.fit")}
              className="grid h-9 w-9 place-items-center rounded-lg border border-line bg-background/80 backdrop-blur-md transition hover:bg-hover"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* Плашка: кто и когда поставил пиксель (заполняется императивно в draw) */}
          <div
            ref={tooltipRef}
            style={{ display: "none" }}
            className="pointer-events-none absolute z-10 max-w-[220px] rounded-lg border border-line bg-background/95 px-3 py-2 text-xs shadow-xl"
          />

          {loading ? (
            <div className="absolute inset-0 grid place-items-center bg-background/70 text-sm text-muted">{tr("battle.loading")}</div>
          ) : null}
        </div>

        {/* Панель палитры и установки пикселя */}
        <div className="border-t border-line bg-background">
          <div className="space-y-3 p-3">
            <div className="grid grid-cols-8 gap-1.5">
              {PALETTE.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={tr("battle.colorAria", { hex })}
                  aria-pressed={color === hex}
                  className={`aspect-square w-full rounded-md border transition ${
                    color === hex
                      ? "border-foreground ring-2 ring-foreground ring-offset-2 ring-offset-background"
                      : "border-line hover:opacity-90"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 text-xs text-muted">
                {selected ? tr("battle.selectedCell", { x: selected.x, y: selected.y }) : tr("battle.selectHint")}
                {remaining > 0 ? tr("battle.cooldownSuffix", { seconds: remainingSec }) : ""}
              </div>
              <button
                type="button"
                onClick={() => void paint()}
                disabled={!canPaint}
                className="h-10 shrink-0 rounded-full bg-contrast px-6 text-sm font-bold text-contrast-ink transition hover:opacity-90 disabled:opacity-40"
              >
                {busy ? tr("battle.placing") : remaining > 0 ? tr("battle.wait", { seconds: remainingSec }) : tr("battle.paint")}
              </button>
            </div>

            <p className="text-xs text-muted">
              {tr("battle.hint", {
                cooldown:
                  cooldownMs(profile) === COOLDOWN_MS ? tr("battle.cooldown.standard") : tr("battle.cooldown.fast"),
              })}
            </p>

            {!configured ? (
              <p className="text-xs text-muted">{tr("battle.notConfigured")}</p>
            ) : !user ? (
              <p className="text-xs text-muted">
                <Link href="/login" className="font-bold text-foreground underline">
                  {tr("battle.loginLink")}
                </Link>{" "}
                {tr("battle.loginText")}
              </p>
            ) : null}

            {error ? <p className="text-xs text-danger">{error}</p> : null}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

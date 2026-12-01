"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

/** Высота одной строки барабана в пикселях. */
const ITEM_HEIGHT = 40;
/** Сколько строк видно одновременно. */
const VISIBLE_ROWS = 5;
const COLUMN_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS;
/** Отступы сверху и снизу, чтобы первая и последняя строки могли встать в центр. */
const PAD = (COLUMN_HEIGHT - ITEM_HEIGHT) / 2;

export type BirthDate = { month: number; day: number; year: number };

type WheelOption = { value: number; label: string };

/** Количество дней в месяце с учётом високосного года. */
export function daysInMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Точный возраст на переданную дату.
 * Дата передаётся явно: читать текущее время во время рендера запрещено (пререндер страницы).
 */
export function ageFromDate(birth: BirthDate, today: Date): number {
  let age = today.getFullYear() - birth.year;
  const monthDiff = today.getMonth() + 1 - birth.month;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.day)) {
    age -= 1;
  }
  return age;
}

const capitalize = (value: string) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : value);

/**
 * Одна вертикальная колонка барабана.
 *
 * Магнитный доводчик к центру обеспечивает CSS `scroll-snap-type: y mandatory`,
 * поэтому свайп на iOS Safari/PWA и колесо мыши на ПК останавливаются ровно на строке.
 * Выбранный индекс вычисляется из scrollTop и синхронизируется с внешним значением.
 */
function WheelColumn({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: WheelOption[];
  value: number;
  onChange: (next: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const snapTimer = useRef<number | null>(null);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  // Внешнее изменение значения (например, клампинг дней) — доводим колонку до центра.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const target = selectedIndex * ITEM_HEIGHT;
    if (Math.abs(element.scrollTop - target) > 1) {
      element.scrollTo({ top: target });
    }
  }, [selectedIndex]);

  const handleScroll = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    if (snapTimer.current !== null) window.clearTimeout(snapTimer.current);
    snapTimer.current = window.setTimeout(() => {
      const index = Math.min(Math.max(Math.round(element.scrollTop / ITEM_HEIGHT), 0), options.length - 1);
      const target = index * ITEM_HEIGHT;
      if (Math.abs(element.scrollTop - target) > 1) {
        element.scrollTo({ top: target, behavior: "smooth" });
      }
      const next = options[index];
      if (next && next.value !== value) onChange(next.value);
    }, 120);
  }, [options, value, onChange]);

  return (
    <div className="relative min-w-0 flex-1">
      <div
        ref={ref}
        onScroll={handleScroll}
        role="listbox"
        aria-label={label}
        className="wheel-scroll snap-y snap-mandatory overflow-y-scroll"
        style={{ height: COLUMN_HEIGHT, paddingTop: PAD, paddingBottom: PAD }}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <div
              key={option.value}
              role="option"
              aria-selected={active}
              className={`flex snap-center items-center justify-center tabular-nums transition-colors duration-150 ${
                active ? "text-[17px] font-semibold text-foreground" : "text-[16px] text-muted"
              }`}
              style={{ height: ITEM_HEIGHT }}
            >
              {option.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Интерактивный барабан выбора даты рождения (Месяц / День / Год) в стиле X и TikTok.
 * Автоматически корректирует число дней в месяце (28/29 для февраля).
 */
export function DateWheelPicker({
  value,
  onChange,
  locale,
  currentYear,
  labels,
}: {
  value: BirthDate;
  onChange: (next: BirthDate) => void;
  locale: string;
  /** Текущий год приходит извне: чтение системного времени во время рендера запрещено. */
  currentYear: number;
  labels: { month: string; day: string; year: string };
}) {
  const monthOptions = useMemo<WheelOption[]>(() => {
    const formatter = new Intl.DateTimeFormat(locale, { month: "long" });
    return Array.from({ length: 12 }, (_, index) => ({
      value: index + 1,
      label: capitalize(formatter.format(new Date(2020, index, 1))),
    }));
  }, [locale]);

  // Годы от текущего к 1900 — прокрутка вниз открывает более ранние годы.
  const yearOptions = useMemo<WheelOption[]>(
    () =>
      Array.from({ length: currentYear - 1900 + 1 }, (_, index) => {
        const year = currentYear - index;
        return { value: year, label: String(year) };
      }),
    [currentYear],
  );

  const totalDays = daysInMonth(value.month, value.year);
  const dayOptions = useMemo<WheelOption[]>(
    () => Array.from({ length: totalDays }, (_, index) => ({ value: index + 1, label: String(index + 1) })),
    [totalDays],
  );

  /** Правка месяца/года клампит день, если в месяце меньше дней. */
  const emit = useCallback(
    (partial: Partial<BirthDate>) => {
      const next: BirthDate = { ...value, ...partial };
      const max = daysInMonth(next.month, next.year);
      if (next.day > max) next.day = max;
      onChange(next);
    },
    [value, onChange],
  );

  return (
    <div className="relative">
      {/* Тонкая рамка активной строки по центру */}
      <div
        className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 rounded-lg border border-line"
        style={{ height: ITEM_HEIGHT }}
      />
      <div className="flex gap-1">
        <WheelColumn
          label={labels.month}
          options={monthOptions}
          value={value.month}
          onChange={(month) => emit({ month })}
        />
        <WheelColumn
          label={labels.day}
          options={dayOptions}
          value={Math.min(value.day, totalDays)}
          onChange={(day) => emit({ day })}
        />
        <WheelColumn
          label={labels.year}
          options={yearOptions}
          value={value.year}
          onChange={(year) => emit({ year })}
        />
      </div>
    </div>
  );
}

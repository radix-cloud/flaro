"use client";

import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n-provider";
import type { TranslationKey } from "@/lib/i18n";

/**
 * Общая оболочка для публичных юридических страниц (/privacy, /terms).
 * Липкая шапка с кнопкой «Назад» и заголовком документа.
 * Строгий монохромный стиль X: чёрный фон, белый текст, тонкие границы zinc-800.
 */
export function LegalPage({ titleKey, children }: { titleKey: TranslationKey; children: React.ReactNode }) {
  const router = useRouter();
  const { t } = useI18n();

  function goBack() {
    if (window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto w-full max-w-[600px] border-x border-line md:border-x">
        {/* Липкая шапка с кнопкой «Назад» и заголовком */}
        <header
          className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-background/80 px-3 backdrop-blur-md"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <button
            type="button"
            onClick={goBack}
            aria-label={t("common.back")}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full transition hover:bg-hover"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <h1 className="truncate py-3 text-lg font-bold">{t(titleKey)}</h1>
        </header>

        {/* Содержимое документа */}
        <article className="px-4 py-6 text-[15px] leading-relaxed text-foreground/90">
          {children}
        </article>
      </div>
    </div>
  );
}

/** Заголовок раздела юридического документа. */
export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 first:mt-0">
      <h2 className="text-base font-bold text-foreground">{title}</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-foreground/90">{children}</p>
    </section>
  );
}

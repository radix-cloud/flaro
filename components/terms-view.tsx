"use client";

import { LegalPage, LegalSection } from "@/components/legal-page";
import { useI18n } from "@/components/i18n-provider";

/** Условия использования Flaro — публичная страница без входа. */
export function TermsView() {
  const { t } = useI18n();

  return (
    <LegalPage titleKey="terms.title">
      <p className="text-sm text-muted">{t("terms.effectiveDate")}</p>

      <p className="mt-6 text-[15px] leading-relaxed">{t("terms.intro")}</p>

      <LegalSection title={t("terms.conduct.title")}>{t("terms.conduct.body")}</LegalSection>
      <LegalSection title={t("terms.copyright.title")}>{t("terms.copyright.body")}</LegalSection>
    </LegalPage>
  );
}

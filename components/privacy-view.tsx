"use client";

import { LegalPage, LegalSection } from "@/components/legal-page";
import { useI18n } from "@/components/i18n-provider";

/** Политика конфиденциальности Flaro — публичная страница без входа. */
export function PrivacyView() {
  const { t } = useI18n();

  return (
    <LegalPage titleKey="privacy.title">
      <p className="text-sm text-muted">{t("privacy.effectiveDate")}</p>
      <p className="mt-1 text-sm text-muted">{t("privacy.developer")}</p>
      <p className="mt-1 text-sm text-muted">{t("privacy.contact")}</p>
      <p className="mt-1 text-sm text-muted">{t("privacy.website")}</p>

      <p className="mt-6 text-[15px] leading-relaxed">{t("privacy.intro")}</p>

      <LegalSection title={t("privacy.age.title")}>{t("privacy.age.body")}</LegalSection>
      <LegalSection title={t("privacy.data.title")}>{t("privacy.data.body")}</LegalSection>
      <LegalSection title={t("privacy.privacy.title")}>{t("privacy.privacy.body")}</LegalSection>
      <LegalSection title={t("privacy.webrtc.title")}>{t("privacy.webrtc.body")}</LegalSection>
      <LegalSection title={t("privacy.analytics.title")}>{t("privacy.analytics.body")}</LegalSection>
      <LegalSection title={t("privacy.infra.title")}>{t("privacy.infra.body")}</LegalSection>
      <LegalSection title={t("privacy.deletion.title")}>{t("privacy.deletion.body")}</LegalSection>
    </LegalPage>
  );
}

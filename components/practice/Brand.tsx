import BrandLogo from "@/components/brand/BrandLogo";
import type { Locale } from "./copy";

export default function Brand({ locale = "en" }: { locale?: Locale }) {
  return <BrandLogo context="auth" className="spx-practice-wordmark" href={locale === "ar" ? "/ar" : "/"} ariaLabel={locale === "ar" ? "الصفحة الرئيسية لسبيكسيفاي" : "Speexify home"} />;
}

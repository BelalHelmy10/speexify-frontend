"use client";
import { Globe2 } from "lucide-react";
import { pagePath, type Locale } from "./copy";
export default function LanguageSwitch({ locale, coach = false, onChange }: {
    locale: Locale;
    coach?: boolean;
    onChange?: (locale: Locale) => void;
}) {
    const other = locale === "ar" ? "en" : "ar";
    const path = pagePath(other, coach);
    return <a className="pr-language-switch" href={path} hrefLang={other} lang={other} dir={other === "ar" ? "rtl" : "ltr"} aria-label={other === "ar" ? "التبديل للعربية" : "Switch to English"} onClick={event => {
            if (!onChange || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
                return;
            event.preventDefault();
            // Keep the current take and unsaved feedback while changing the interface language.
            window.history.replaceState(window.history.state, "", path + window.location.search + window.location.hash);
            onChange(other);
        }}><Globe2 size={17}/><span>{other === "ar" ? "العربية" : "English"}</span></a>;
}

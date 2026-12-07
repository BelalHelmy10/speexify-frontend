"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, KeyRound, LockKeyhole } from "lucide-react";
import { api } from "@/lib/practiceClient";
import { copy, localizeMessage, pagePath, type Locale } from "./copy";
export default function PrivateReturnLink({ locale }: {
    locale: Locale;
}) {
    const c = copy[locale];
    const [token, setToken] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [copied, setCopied] = useState(false);
    const [manualCopy, setManualCopy] = useState(false);
    const [origin, setOrigin] = useState("");
    const active = useRef(true);
    const resetCopy = useRef<ReturnType<typeof setTimeout> | null>(null);
    async function load() {
        setError("");
        setLoading(true);
        try {
            const result = await api<{
                token: string;
            }>("/api/return-link", { method: "POST" });
            if (active.current) {
                setToken(result.token);
                setOrigin(window.location.origin);
            }
        }
        catch (e) {
            if (active.current)
                setError((e as Error).message);
        }
        finally {
            if (active.current)
                setLoading(false);
        }
    }
    useEffect(() => {
        active.current = true;
        void load();
        return () => { active.current = false; if (resetCopy.current)
            clearTimeout(resetCopy.current); };
    }, []);
    const url = token && origin ? `${origin}${pagePath(locale)}#return=${token}` : "";
    async function copyLink() {
        if (!url)
            return;
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setManualCopy(false);
            if (resetCopy.current)
                clearTimeout(resetCopy.current);
            resetCopy.current = setTimeout(() => setCopied(false), 3000);
        }
        catch {
            setManualCopy(true);
        }
    }
    return <section className="pr-private-return-card" aria-labelledby="private-return-title">
    <div className="pr-private-return-main"><span className="pr-return-key" aria-hidden="true"><KeyRound size={22}/></span><div className="pr-private-return-copy"><h2 id="private-return-title">{c.returnTitle}</h2><p>{c.returnHint}</p></div><button className="pr-primary" onClick={error ? load : copyLink} disabled={loading || (!token && !error)}>{error ? c.retry : <>{copied ? <Check size={16}/> : <Copy size={16}/>}{copied ? c.returnCopied : c.copyReturn}</>}</button></div>
    <p className="pr-private-return-warning"><LockKeyhole size={14}/>{c.returnPrivacy}</p>
    <span className="pr-sr-only" role="status">{copied ? c.returnCopied : ""}</span>
    {loading && <p className="pr-return-link-state" role="status">{c.returnLoading}</p>}
    {error && <p className="pr-error pr-return-link-state" role="alert">{localizeMessage(error, locale)}</p>}
    {manualCopy && <div className="pr-manual-return-link"><label htmlFor="private-return-url">{c.manualReturn}</label><input id="private-return-url" dir="ltr" readOnly value={url} onFocus={event => event.target.select()}/></div>}
  </section>;
}

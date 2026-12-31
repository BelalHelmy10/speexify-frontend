"use client";

import AuthAside from "@/components/site/AuthAside";
import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";

const GoogleButton = dynamic(() => import("@/components/GoogleButton"), {
  ssr: false,
});

import {
  login as apiLogin,
  googleLogin as apiGoogleLogin,
  logout as apiLogout,
} from "@/lib/auth";
import useAuth from "@/hooks/useAuth";
import { getDictionary, t } from "@/app/i18n";
import { APP_ROUTES, routeHref } from "@/lib/routes";
import BrandLogo from "@/components/brand/BrandLogo";
import PurchaseSummary from "@/components/PurchaseSummary";
import { readCheckoutPlanId } from "@/lib/pack-value.mjs";
import {
  canUseGoogleAuthOnCurrentOrigin,
  getGoogleAuthErrorKey,
} from "@/lib/googleAuth";

function getSafeNextPath(rawNext, fallbackPath) {
  if (!rawNext) return fallbackPath;

  const candidates = [rawNext];
  try {
    candidates.unshift(decodeURIComponent(rawNext));
  } catch {
    // URLSearchParams normally decodes already.
  }

  for (const candidate of candidates) {
    if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) {
      continue;
    }

    try {
      const url = new URL(candidate, "https://speexify.local");
      if (url.origin !== "https://speexify.local") continue;
      if (url.pathname === "/" || url.pathname === "/ar") continue;
      return `${url.pathname}${url.search}${url.hash}`;
    } catch {
      // Keep checking remaining candidates.
    }
  }

  return fallbackPath;
}

function LoginInner({ dict }) {
  const [form, setForm] = useState({ email: "", password: "" });
  const [msg, setMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [googleAvailable, setGoogleAvailable] = useState(false);

  const router = useRouter();
  const params = useSearchParams();
  const pathname = usePathname();

  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const registerPath = routeHref(APP_ROUTES.register, locale);
  const nextForRegister = getSafeNextPath(params.get("next"), "");
  const purchasePlanId = readCheckoutPlanId(nextForRegister);
  const registerHref = nextForRegister
    ? `${registerPath}?next=${encodeURIComponent(nextForRegister)}`
    : registerPath;

  const { user, checking, refresh, hasSessionCookie } = useAuth();
  const adminCopy = getDictionary(locale, "admin");

  const redirectAfterLogin = useCallback(() => {
    const fallbackPath = routeHref(APP_ROUTES.dashboard, locale);

    // 1) Try ?next= from URL
    const next = params.get("next");
    if (next) {
      window.location.href = getSafeNextPath(next, fallbackPath);
      return;
    }

    // 2) Fallback: sessionStorage
    if (typeof window !== "undefined") {
      const stored = window.sessionStorage.getItem("post_login_redirect");
      if (stored) {
        window.sessionStorage.removeItem("post_login_redirect");
        window.location.href = getSafeNextPath(stored, fallbackPath);
        return;
      }
    }

    // 3) Final fallback: locale-aware dashboard.
    // Use a hard navigation (not router.replace + router.refresh). A hard load
    // resolves the user on the server from the freshly-set session cookie — the
    // exact path that already works on a manual reload. The old soft navigation
    // raced the cold-start auth check and could strand the dashboard blank.
    window.location.assign(fallbackPath);
  }, [params, locale]);

  useEffect(() => {
    setGoogleAvailable(canUseGoogleAuthOnCurrentOrigin());
    // Pre-warm the (possibly asleep) backend while the user fills the form, so
    // the cold start is already underway by the time they submit.
    fetch("/api/health", { cache: "no-store" }).catch(() => {});
  }, []);

  // Someone who came to the site from another one arrives without their session
  // cookie (it is SameSite=Strict), so the server took them for signed out.
  // Asking from this page sends it: if they are signed in, take them on.
  useEffect(() => {
    if (hasSessionCookie) return undefined;
    let open = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!open || !data?.user) return;
        setRedirecting(true);
        redirectAfterLogin();
      })
      .catch(() => {});
    return () => { open = false; };
  }, [hasSessionCookie, redirectAfterLogin]);

  useEffect(() => {
    if (!checking && user) {
      setRedirecting(true);
      redirectAfterLogin();
    }
  }, [checking, user, redirectAfterLogin]);

  const login = async (e) => {
    e.preventDefault();
    setMsg("");
    setSubmitting(true);
    setRedirecting(true);
    try {
      const result = await apiLogin(form);
      // The login response already established the session cookie. Navigate
      // hard and let the server resolve the user from it — no extra /auth/me
      // round-trip, which on a cold backend doubled the wait and could fail.
      if (result?.needsContactDetails || !result?.user?.phone) {
        const next = params.get("next");
        const suffix = next ? `?next=${encodeURIComponent(next)}` : "";
        window.location.href = `${routeHref(APP_ROUTES.completeProfile, locale)}${suffix}`;
        return;
      }
      redirectAfterLogin();
    } catch (err) {
      setRedirecting(false);
      setMsg(err?.message || t(dict, "alert_login_failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = async (resp) => {
    try {
      const credential = resp?.credential;
      if (!credential) {
        setMsg(t(adminCopy, "googleNoCredential"));
        return;
      }
      setMsg("");
      setRedirecting(true);
      const result = await apiGoogleLogin(credential);
      if (result?.needsContactDetails || !result?.user?.phone) {
        const next = params.get("next");
        const suffix = next ? `?next=${encodeURIComponent(next)}` : "";
        window.location.href = `${routeHref(APP_ROUTES.completeProfile, locale)}${suffix}`;
        return;
      }
      // Session cookie is set by the response; hard-navigate and resolve the
      // user server-side instead of an extra client /auth/me round-trip.
      redirectAfterLogin();
    } catch (err) {
      if (process.env.NODE_ENV !== "production") {
        console.warn("[login] Google sign-in failed", err?.message || err);
      }
      setRedirecting(false);
      setMsg(t(adminCopy, getGoogleAuthErrorKey(err)));
    }
  };

  const handleGoogleError = (err) => {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[login] Google sign-in was not completed", err);
    }
    setMsg(t(adminCopy, getGoogleAuthErrorKey(err)));
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      await apiLogout();
    } catch (e) {
      // ignore
    }
    await refresh();
    router.replace(routeHref(APP_ROUTES.login, locale));
    router.refresh();
  };

  // Don't render form while state is unstable
  if (checking || redirecting || loggingOut || user) return null;

  return (
    <main className="auth-page">
      <AuthAside page="login" />
      <div className="auth-container">
        <section className="auth-card">
          <div className="auth-brand">
                        <BrandLogo
              context="auth"
              href={routeHref(APP_ROUTES.home, locale)}
              ariaLabel="Speexify"
            />
          </div>

          <header className="auth-header">
            <h1>{t(dict, purchasePlanId ? "purchase_title" : "title")}</h1>
            <p>{t(dict, purchasePlanId ? "purchase_subtitle" : "subtitle")}</p>
          </header>

          {purchasePlanId && (
            <PurchaseSummary
              planId={purchasePlanId}
              nextPath={nextForRegister}
              locale={locale}
              active="login"
            />
          )}

          {!user ? (
            <>
              {googleAvailable && (
                <>
                  <div className="auth-social">
                    <GoogleButton
                      onSuccess={handleGoogleSuccess}
                      onError={handleGoogleError}
                      localeOverride={locale}
                      label={t(dict, "google_button_label")}
                    />
                  </div>

                  <div className="auth-divider">
                    <span>{t(dict, "social_divider")}</span>
                  </div>
                </>
              )}

              <form className="auth-form" onSubmit={login}>
                {msg && (
                  <div className="auth-alert" role="alert">
                    <svg viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <span>{msg}</span>
                  </div>
                )}

                <div className="form-field">
                  <label htmlFor="email">{t(dict, "label_email")}</label>
                  <div className="input-wrapper">
                    <svg
                      className="input-icon"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                      <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                    </svg>
                    <input
                      id="email"
                      type="email"
                      placeholder={t(dict, "placeholder_email")}
                      value={form.email}
                      onChange={(e) =>
                        setForm({ ...form, email: e.target.value })
                      }
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="form-field">
                  <div className="field-label-row">
                    <label htmlFor="password">
                      {t(dict, "label_password")}
                    </label>
                    <Link
                      href={routeHref(APP_ROUTES.forgotPassword, locale)}
                      className="forgot-link"
                    >
                      {t(dict, "forgot_password")}
                    </Link>
                  </div>
                  <div className="input-wrapper">
                    <svg
                      className="input-icon"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder={t(dict, "placeholder_password")}
                      value={form.password}
                      onChange={(e) =>
                        setForm({ ...form, password: e.target.value })
                      }
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <svg viewBox="0 0 20 20" fill="currentColor">
                          <path
                            fillRule="evenodd"
                            d="M3.707 2.293a1 1 0 00-1.414 1.414l14 14a1 1 0 001.414-1.414l-1.473-1.473A10.014 10.014 0 0019.542 10C18.268 5.943 14.478 3 10 3a9.958 9.958 0 00-4.512 1.074l-1.78-1.781zm4.261 4.26l1.514 1.515a2.003 2.003 0 012.45 2.45l1.514 1.514a4 4 0 00-5.478-5.478z"
                            clipRule="evenodd"
                          />
                          <path d="M12.454 16.697L9.75 13.992a4 4 0 01-3.742-3.741L2.335 6.578A9.98 9.98 0 00.458 10c1.274 4.057 5.065 7 9.542 7 .847 0 1.669-.105 2.454-.303z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 20 20" fill="currentColor">
                          <path d="M10 12a2 2 0 100-4 2 2 0 000 4z" />
                          <path
                            fillRule="evenodd"
                            d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <button
                  className="btn-primary"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <svg className="spinner" viewBox="0 0 24 24">
                        <circle
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                          fill="none"
                          opacity="0.25"
                        />
                        <path
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          opacity="0.75"
                        />
                      </svg>
                      {t(dict, "btn_signing_in")}
                    </>
                  ) : (
                    t(dict, "btn_sign_in")
                  )}
                </button>
              </form>
              <footer className="auth-footer">
                <p>
                  {t(dict, "no_account")}{" "}
                  <Link href={registerHref} className="link-primary">
                    {t(dict, "link_create_account")}
                  </Link>
                </p>
              </footer>
            </>
          ) : (
            <div className="auth-logged">
              <div className="user-badge">
                <div className="user-avatar">
                  {(user.name || user.email || "?").charAt(0).toUpperCase()}
                </div>
                <div className="user-info">
                  <p className="user-name">
                    {user.name || t(dict, "user_fallback_name")}
                  </p>
                  <p className="user-email">{user.email}</p>
                  <span className="user-role">{user.role}</span>
                </div>
              </div>
              <button className="btn-secondary" onClick={logout}>
                {t(dict, "btn_sign_out")}
              </button>
            </div>
          )}
        </section>

        <div className="auth-decoration">
          <div className="decoration-circle circle-1" />
          <div className="decoration-circle circle-2" />
          <div className="decoration-circle circle-3" />
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  const pathname = usePathname();
  const locale = pathname?.startsWith("/ar") ? "ar" : "en";
  const dict = getDictionary(locale, "login");

  return <LoginInner dict={dict} />;
}

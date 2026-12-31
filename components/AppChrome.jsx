"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import useAuth from "@/hooks/useAuth";
import useChatUnread from "@/hooks/useChatUnread";
import { hasSupportWidget, normalizeLocalizedPath } from "@/lib/chromeRoutes";
import { JITSI_DOMAIN } from "@/lib/jitsiConfig";
import { loadJitsiScript } from "@/lib/loadJitsiScript.mjs";
import { flushSessionActivity, queueSessionActivity, sessionActivityFromClick } from "@/lib/sessionActivity";
import { ensureCsrfToken } from "@/lib/api";
import DotJourney from "@/components/dot/DotJourney";
import EmailConfirmBar from "@/components/EmailConfirmBar";

// These controls are useful after the page is usable, but they are not part
// of the critical render path. Keep their sizeable client dependencies out of
// the initial route bundle and mount them once the user has had a chance to
// see and interact with the page.
const SupportWidget = dynamic(() => import("@/components/SupportWidget"), {
  ssr: false,
});
// Trainer–learner messages, at the bottom of every page.
const ChatDock = dynamic(() => import("@/components/chat/ChatDock"), {
  ssr: false,
});
const ScrollToTop = dynamic(() => import("@/components/ScrollToTop"), {
  ssr: false,
});
const SmoothScroll = dynamic(() => import("@/components/SmoothScroll"), {
  ssr: false,
});
// Plan B alerts: only for people who are signed in.
const BackupMeetingAlert = dynamic(() => import("@/components/backup/BackupMeetingAlert"), {
  ssr: false,
});
const StickyTrialCTA = dynamic(() => import("@/components/StickyTrialCTA"), {
  ssr: false,
});

function useDeferredChrome() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  return ready;
}

const APP_PATH_PREFIXES = [
  "/admin",
  "/assessment",
  "/calendar",
  "/teacher-availability",
  "/checkout",
  "/classroom",
  "/dashboard",
  "/lesson-maker",
  "/needsanalysis",
  "/onboarding",
  "/payment",
  "/profile",
  "/resources",
  "/settings",
];

function isAppPath(pathname) {
  const normalized = normalizeLocalizedPath(pathname);
  return APP_PATH_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

function isFocusedWorkspace(pathname) {
  const normalized = normalizeLocalizedPath(pathname);
  return (
    normalized === "/classroom" ||
    normalized.startsWith("/classroom/") ||
    normalized === "/resources/prep" ||
    normalized.startsWith("/resources/prep/") ||
    normalized === "/lesson-maker/present" ||
    normalized === "/lesson-maker/slides" ||
    normalized === "/lesson-maker/card" ||
    normalized === "/trial-booking" ||
    normalized === "/practice" ||
    normalized === "/checkout" ||
    normalized.startsWith("/checkout/") ||
    normalized === "/payment" ||
    normalized.startsWith("/payment/")
  );
}

function shouldLoadJitsi(pathname) {
  const normalized = normalizeLocalizedPath(pathname);
  return normalized === "/classroom" || normalized.startsWith("/classroom/");
}

export default function AppChrome({ children }) {
  const pathname = usePathname();
  const { status: authStatus, user } = useAuth();
  const deferredChromeReady = useDeferredChrome();
  const focusedWorkspace = isFocusedWorkspace(pathname);
  const appPath = isAppPath(pathname);
  const showSiteChrome = !focusedWorkspace;
  const normalizedPath = normalizeLocalizedPath(pathname);
  // Learners who signed up with email and haven't opened the confirmation
  // link yet. `null` means "not confirmed"; a missing field (older API) shows
  // nothing.
  const showEmailConfirm =
    appPath && showSiteChrome && user?.role === "learner" &&
    !user._impersonating && user.emailVerifiedAt === null;
  // Keep the support button clear of the message composer and calendar controls.
  const hideMobileSupportFab =
    normalizedPath === "/" || normalizedPath === "/why-speexify" ||
    ["/login", "/register", "/forgot-password"].includes(normalizedPath) ||
    normalizedPath === "/dashboard/messages" || normalizedPath === "/teacher-availability";

  // Trainers and learners reach support from the Messages dock, so there's one
  // button in the corner, not two. The Messages page has the whole screen.
  const mayChat = showSiteChrome && ["teacher", "learner"].includes(user?.role) && normalizedPath !== "/dashboard/messages";
  const showDock = useChatUnread(mayChat).enabled && mayChat && deferredChromeReady;
  const [supportOpens, setSupportOpens] = useState(0);
  const [supportUnread, setSupportUnread] = useState(0);

  useEffect(() => {
    if (!user?.id || user.role === "admin" || user._impersonating) return;
    const onClick = (event) => {
      if (!event.isTrusted || event.defaultPrevented || event.button !== 0) return;
      const action = sessionActivityFromClick(event.target, window.location.origin);
      if (action) queueSessionActivity(user.id, action);
    };
    const flush = () => { void flushSessionActivity(user.id); };
    document.addEventListener("click", onClick, true);
    window.addEventListener("online", flush);
    const timer = window.setInterval(flush, 30000);
    void ensureCsrfToken();
    flush();
    return () => { document.removeEventListener("click", onClick, true); window.removeEventListener("online", flush); window.clearInterval(timer); };
  }, [user?.id, user?.role, user?._impersonating]);

  useEffect(() => {
    if (!shouldLoadJitsi(pathname)) return;

    // Warm the classroom dependency while the classroom shell initializes.
    // PrepVideoCall calls the same window-scoped loader as the call starts, so
    // both paths share one request, one script element, and one retry lifecycle.
    void loadJitsiScript(JITSI_DOMAIN).catch(() => {
      // Preloading is best-effort. The call surface owns user-visible failure
      // handling and can retry a failed generation in place.
    });
  }, [pathname]);

  return (
    <>
      {deferredChromeReady && !appPath && !focusedWorkspace && <SmoothScroll />}

      {!appPath && <DotJourney />}
      {showSiteChrome && <Header />}
      <Suspense fallback={null}>
        <main>
          {showEmailConfirm && (
            <EmailConfirmBar email={user.email} locale={pathname?.startsWith("/ar") ? "ar" : "en"} />
          )}
          {children}
        </main>
      </Suspense>
      {showSiteChrome && normalizedPath !== "/assessment" && <Footer />}
      {deferredChromeReady && showSiteChrome && (
        <SupportWidget
          hideMobileFab={hideMobileSupportFab}
          hideFab={showDock}
          openSignal={supportOpens}
          onUnread={setSupportUnread}
        />
      )}
      {showDock && (
        <ChatDock
          key={user.id}
          user={user}
          locale={pathname?.startsWith("/ar") ? "ar" : "en"}
          hideOnPhone={hideMobileSupportFab}
          support={hasSupportWidget(pathname) ? { open: () => setSupportOpens((n) => n + 1), unread: supportUnread } : null}
        />
      )}
      {deferredChromeReady && showSiteChrome && <ScrollToTop />}
      {/* The learner sees the slides window, so no alert may appear on it. */}
      {deferredChromeReady && user?.id && !["/lesson-maker/slides", "/lesson-maker/card"].includes(normalizedPath) ? <BackupMeetingAlert user={user} /> : null}
      {showSiteChrome &&
        !appPath &&
        authStatus === "unauthenticated" &&
        normalizedPath !== "/assessment" &&
        normalizedPath !== "/book-free-session" &&
        normalizedPath !== "/trial-booking" && <StickyTrialCTA />}
    </>
  );
}

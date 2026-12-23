// app/classroom/[sessionId]/MobileClassroomLayout.jsx
"use client";

import {
    BookOpen,
    Captions,
    CaptionsOff,
    FileText,
    Hand,
    MessageSquare,
    Users,
    RotateCcw,
    Video,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

const ROTATE_HINT_KEY = "speexify.classroom.rotateHintSeen";
import ClassroomMediaButton from "./ClassroomMediaButton";
import ClassroomUnreadBadge from "./ClassroomUnreadBadge";
import {
    getUnreadChatLabel,
    normalizeUnreadCount,
} from "@/lib/classroomChatUnread.mjs";
import { useClassroomLocale, useClassroomText } from "./classroomText";

/**
 * Mobile-specific tabbed layout for classroom
 * Shows Video/Content/Chat as fullscreen tabs with bottom navigation
 */
export default function MobileClassroomLayout({
    chromeOnly = false,
    activeTab,
    onTabChange,
    videoComponent,
    contentComponent,
    chatComponent,
    isTeacher,
    onOpenPicker,
    onOpenParticipants,
    chatUnreadCount = 0,
    hasResource = false,
    isHandRaised,
    toggleHand,
    captionsEnabled = false,
    captionsSupported = false,
    onToggleCaptions,
    micMuted = false,
    cameraMuted = false,
    callReady = true,
    deviceProblems = {},
    onToggleMic,
    onToggleCamera,
    moreAction = null,
}) {
    const ct = useClassroomText();
    const locale = useClassroomLocale();
    const layoutRef = useRef(null);
    // Banners (lost connection, an invitation to unmute) push the video down.
    // The buttons on it and the chat under it are placed from the top of the
    // screen, so tell the styles where the video starts now.
    useEffect(() => {
        const shell = layoutRef.current?.closest(".cr-shell");
        const main = shell?.querySelector(".cr-main");
        if (!main || typeof ResizeObserver === "undefined") return undefined;
        const place = () => {
            const top = main.getBoundingClientRect().top - shell.getBoundingClientRect().top;
            shell.style.setProperty("--cr-main-top", `${Math.round(top)}px`);
        };
        place();
        const observer = new ResizeObserver(place);
        observer.observe(main);
        return () => {
            observer.disconnect();
            shell.style.removeProperty("--cr-main-top");
        };
    }, []);
    // Shown once per browser, the first time a material is on screen on a phone.
    // Phones open on this tab, often before the teacher has opened anything.
    const [showRotateHint, setShowRotateHint] = useState(false);
    useEffect(() => {
        if (activeTab !== "content" || !hasResource) return undefined;
        try {
            if (window.localStorage.getItem(ROTATE_HINT_KEY)) return undefined;
        } catch {
            // Private browsing: just show it.
        }
        setShowRotateHint(true);
        const timer = window.setTimeout(() => setShowRotateHint(false), 8000);
        return () => {
            window.clearTimeout(timer);
            setShowRotateHint(false);
        };
    }, [activeTab, hasResource]);
    const dismissRotateHint = useCallback(() => {
        setShowRotateHint(false);
        try {
            window.localStorage.setItem(ROTATE_HINT_KEY, "1");
        } catch {
            // Ignore storage failures.
        }
    }, []);
    useEffect(() => {
        if (!showRotateHint) return;
        try {
            window.localStorage.setItem(ROTATE_HINT_KEY, "1");
        } catch {
            // Ignore storage failures.
        }
    }, [showRotateHint]);
    const shouldShowVideoPip = activeTab !== "video";
    const unreadCount = normalizeUnreadCount(chatUnreadCount);
    const hasUnread = activeTab !== "chat" && unreadCount > 0;

    return (
        <div ref={layoutRef} className={`cr-mobile-layout ${chromeOnly ? "cr-mobile-layout--chrome" : ""}`}>
            {/* Content panels - only active one is visible */}
            {!chromeOnly && <div className="cr-mobile-content" data-lenis-prevent>
                <div
                    className={[
                        "cr-mobile-content__panel",
                        "cr-mobile-content__panel--video",
                        activeTab === "video" ? "cr-mobile-content__panel--active" : "",
                        shouldShowVideoPip ? "cr-mobile-content__panel--pip" : "",
                    ]
                        .filter(Boolean)
                        .join(" ")}
                >
                    <div className="cr-mobile-video-wrapper">{videoComponent}</div>
                </div>

                <div
                    className={`cr-mobile-content__panel ${activeTab === "content" ? "cr-mobile-content__panel--active" : ""
                        }`}
                >
                    {contentComponent}
                </div>

                <div
                    className={`cr-mobile-content__panel ${activeTab === "chat" ? "cr-mobile-content__panel--active" : ""
                        }`}
                >
                    <div className="cr-mobile-chat-wrapper">{chatComponent}</div>
                </div>
            </div>}

            {/* Landscape slides are much bigger with the phone turned sideways. */}
            {activeTab === "content" && hasResource && showRotateHint && (
                <div className="cr-rotate-hint" role="status">
                    <RotateCcw size={16} aria-hidden="true" />
                    <span>{ct("cr_rotate_hint")}</span>
                    <button type="button" onClick={dismissRotateHint}>
                        {ct("cr_rotate_hint_dismiss")}
                    </button>
                </div>
            )}

            {/* Floating quick actions */}
            <div
                className={`cr-mobile-quick-actions${activeTab !== "video" ? " cr-mobile-quick-actions--row" : ""}`}
            >
                {/* Microphone and camera: always one tap away, on every tab. */}
                {onToggleMic && (
                    <ClassroomMediaButton
                        kind="audio"
                        muted={micMuted}
                        ready={callReady}
                        problem={deviceProblems.audio}
                        onToggle={onToggleMic}
                        className="cr-mobile-quick-actions__btn"
                        offClassName="cr-mobile-quick-actions__btn--off"
                        iconSize={20}
                    />
                )}
                {onToggleCamera && (
                    <ClassroomMediaButton
                        kind="video"
                        muted={cameraMuted}
                        ready={callReady}
                        problem={deviceProblems.video}
                        onToggle={onToggleCamera}
                        className="cr-mobile-quick-actions__btn"
                        offClassName="cr-mobile-quick-actions__btn--off"
                        iconSize={20}
                    />
                )}

                {/* Raise hand (always visible) */}
                <button
                    className={`cr-mobile-quick-actions__btn ${isHandRaised ? "cr-controls__btn--active" : ""}`}
                    onClick={toggleHand}
                    aria-label={isHandRaised ? ct("cr_hand_lower") : ct("cr_hand_raise")}
                >
                    <Hand size={20} />
                </button>

                {/* Captions toggle (always visible if supported) */}
                {captionsSupported && (
                    <button
                        className={`cr-mobile-quick-actions__btn ${captionsEnabled ? "cr-controls__btn--active" : ""}`}
                        onClick={onToggleCaptions}
                        aria-label={captionsEnabled ? ct("cr_captions_off") : ct("cr_captions_on")}
                        aria-pressed={captionsEnabled}
                    >
                        {captionsEnabled ? <Captions size={20} /> : <CaptionsOff size={20} />}
                    </button>
                )}

                {/* Resource picker (teacher only, not on video tab) */}
                {isTeacher && activeTab !== "video" && (
                    <button
                        className="cr-mobile-quick-actions__btn"
                        onClick={onOpenPicker}
                        aria-label={ct("cr_choose_resource")}
                    >
                        <BookOpen size={20} />
                    </button>
                )}

                {isTeacher && (
                    <button
                        className="cr-mobile-quick-actions__btn"
                        onClick={onOpenParticipants}
                        aria-label={ct("cr_open_teacher_controls")}
                    >
                        <Users size={20} />
                    </button>
                )}

                {moreAction}
            </div>

            {/* Bottom tab bar */}
            <nav className="cr-mobile-tabs" aria-label={ct("cr_mobile_nav")}>
                <button
                    className={`cr-mobile-tabs__tab ${activeTab === "video" ? "cr-mobile-tabs__tab--active" : ""
                        }`}
                    onClick={() => onTabChange("video")}
                    aria-current={activeTab === "video" ? "page" : undefined}
                >
                    <span className="cr-mobile-tabs__tab-icon">
                        <Video size={22} />
                    </span>
                    <span className="cr-mobile-tabs__tab-label">{ct("cr_tab_video")}</span>
                </button>

                <button
                    className={`cr-mobile-tabs__tab ${activeTab === "content" ? "cr-mobile-tabs__tab--active" : ""
                        }`}
                    onClick={() => onTabChange("content")}
                    aria-current={activeTab === "content" ? "page" : undefined}
                >
                    <span className="cr-mobile-tabs__tab-icon">
                        <FileText size={22} />
                    </span>
                    <span className="cr-mobile-tabs__tab-label">
                        {ct("cr_tab_content")}
                    </span>
                </button>

                <button
                    className={`cr-mobile-tabs__tab ${activeTab === "chat" ? "cr-mobile-tabs__tab--active" : ""
                        } ${hasUnread ? "cr-mobile-tabs__tab--has-unread" : ""
                        }`}
                    onClick={() => onTabChange("chat")}
                    aria-current={activeTab === "chat" ? "page" : undefined}
                    aria-label={hasUnread ? ct("cr_chat_with_unread", { label: getUnreadChatLabel(unreadCount, locale) }) : ct("cr_tab_chat")}
                >
                    <span className="cr-mobile-tabs__tab-icon">
                        <MessageSquare size={22} />
                        <ClassroomUnreadBadge
                            count={hasUnread ? unreadCount : 0}
                            className="cr-mobile-tabs__badge"
                        />
                    </span>
                    <span className="cr-mobile-tabs__tab-label">{ct("cr_tab_chat")}</span>
                </button>
            </nav>
        </div>
    );
}

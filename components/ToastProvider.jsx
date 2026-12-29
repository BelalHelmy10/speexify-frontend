"use client";

import { createContext, useCallback, useContext, useState } from "react";
import useFocusTrap from "@/hooks/useFocusTrap";

const ToastContext = createContext(null);

let idCounter = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null); // <- for confirm()
  const confirmRef = useFocusTrap(Boolean(confirmState), {
    onEscape: () => handleConfirm(false),
  });

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, options = {}) => {
      const id = ++idCounter;
      const { type = "info", duration = 4000, actionLabel, onAction } = options;

      setToasts((prev) => [...prev, { id, type, message, actionLabel, onAction }]);

      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }

      return id;
    },
    [removeToast]
  );

  const showUndoToast = useCallback(
    (message, { onUndo, duration = 6000, actionLabel = "Undo" } = {}) => {
      let toastId;
      toastId = showToast(message, {
        type: "info",
        duration,
        actionLabel,
        onAction: () => {
          onUndo?.();
          removeToast(toastId);
        },
      });
      return toastId;
    },
    [showToast, removeToast]
  );

  // Promise-based confirm modal
  const confirmModal = useCallback((message) => {
    return new Promise((resolve) => {
      setConfirmState({ message, resolve });
    });
  }, []);

  const handleConfirm = (result) => {
    if (!confirmState) return;
    confirmState.resolve(result);
    setConfirmState(null);
  };

  // Build a toast API object
  const toast = {
    success: (msg, opts) => showToast(msg, { ...opts, type: "success" }),
    error: (msg, opts) => showToast(msg, { ...opts, type: "error" }),
    info: (msg, opts) => showToast(msg, { ...opts, type: "info" }),
    undo: showUndoToast,
  };

  const value = {
    show: showToast,
    showUndoToast,
    ...toast,
    toast,
    confirmModal,
  };

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Toast container */}
      <div
        aria-live="polite"
        aria-atomic="true"
        style={{
          position: "fixed",
          zIndex: 9999,
          bottom: "calc(20px + var(--spx-dock-space, 0px))",
          right: 20,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            style={{
              minWidth: 220,
              maxWidth: 320,
              padding: "10px 14px",
              borderRadius: 999,
              fontSize: 14,
              color: t.type === "error" ? "#991b1b" : "#022c22",
              background:
                t.type === "error"
                  ? "#fee2e2"
                  : t.type === "success"
                  ? "#dcfce7"
                  : "#e0f2fe",
              boxShadow: "0 10px 25px rgba(15,23,42,0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span>{t.message}</span>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {t.actionLabel && t.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction();
                    removeToast(t.id);
                  }}
                  style={{
                    border: "none",
                    background: "rgba(255,255,255,0.55)",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 700,
                    padding: "4px 10px",
                    borderRadius: 999,
                    color: "inherit",
                  }}
                >
                  {t.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                style={{
                  border: "none",
                  background: "transparent",
                  cursor: "pointer",
                  fontSize: 16,
                  lineHeight: 1,
                  color: "inherit",
                }}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Confirm dialog */}
      {confirmState && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15,23,42,0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
          }}
        >
          <div
            ref={confirmRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="toast-confirm-title"
            style={{
              background: "white",
              padding: "16px 20px",
              borderRadius: 12,
              maxWidth: 360,
              width: "90%",
              boxShadow: "0 18px 45px rgba(15,23,42,0.4)",
            }}
          >
            <p id="toast-confirm-title" style={{ marginBottom: 16 }}>{confirmState.message}</p>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              }}
            >
              <button
                onClick={() => handleConfirm(false)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  border: "1px solid #cbd5f5",
                  background: "white",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleConfirm(true)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  border: "none",
                  background: "#2563eb",
                  color: "white",
                  cursor: "pointer",
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside <ToastProvider>");
  }
  return ctx;
}

export function useConfirm() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useConfirm must be used inside <ToastProvider>");
  }
  return { confirmModal: ctx.confirmModal };
}

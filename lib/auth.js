// src/lib/auth.js
import api from "./api";
import { detachDeviceOnLogout } from "./deviceNotifications";

// Always include cookies for cross-origin sessions
const AUTH_REQUEST_TIMEOUT_MS = 45000;
const opts = { withCredentials: true, timeout: AUTH_REQUEST_TIMEOUT_MS };

function getResponseMessage(err) {
  const status = err?.response?.status;
  const data = err?.response?.data;

  if (data && typeof data === "object") {
    const objectMessage = data.message || data.error;
    if (objectMessage) return objectMessage;
  }

  if (typeof data === "string") {
    const text = data.trim();
    if (text && !/^<!doctype html/i.test(text) && !/^<html/i.test(text)) {
      return text.slice(0, 220);
    }
  }

  if (status >= 500) {
    return "The server could not complete the request. Please try again in a moment.";
  }

  return err?.message || "Unknown error";
}

/**
 * Unified request helper to normalize errors.
 */
async function request(fn) {
  try {
    const { data } = await fn();
    return data;
  } catch (err) {
    const timedOut =
      err?.code === "ECONNABORTED" ||
      /timeout/i.test(String(err?.message || ""));
    if (timedOut) {
      throw new Error(
        "The server took too long to respond. Please try again in a moment."
      );
    }

    const data = err?.response?.data;
    const msg = getResponseMessage(err);
    const details =
      process.env.NODE_ENV !== "production" && data?.details
        ? ` (${data.details})`
        : "";
    const normalized = new Error(`${msg}${details}`);
    // Keep the HTTP status and backend error code so callers can tell an
    // outage (5xx) from a rejected login instead of showing a generic error.
    if (err?.response) {
      normalized.response = {
        status: err.response.status,
        data: err.response.data,
      };
    }
    throw normalized;
  }
}

/**
 * Fetch the currently authenticated user.
 * @returns {Promise<Object>} user data
 */
export async function me() {
  // baseURL is /api → final URL: /api/auth/me
  return request(() => api.get("/auth/me", opts));
}

/**
 * Login using email and password.
 * @param {{ email: string, password: string }} payload
 * @returns {Promise<Object>} user data + tokens
 */
export async function login(payload) {
  return request(() => api.post("/auth/login", payload, opts));
}

/**
 * Login using Google OAuth credential (JWT).
 * @param {string} credential - Google ID token
 * @returns {Promise<Object>} user data + tokens
 */
export async function googleLogin(credential) {
  // IMPORTANT: send { credential } and NOT wrap with another object in caller
  return request(() => api.post("/auth/google", { credential }, opts));
}

/**
 * Logout the current user (clear cookies / session).
 * @returns {Promise<Object>} logout response
 */
export async function logout() {
  await detachDeviceOnLogout();
  return request(() => api.post("/auth/logout", null, opts));
}

/**
 * Create the account and sign in. A confirmation link is emailed afterwards;
 * nothing waits for it.
 * @param {{ email: string, password: string, name?: string, phone: string, locale?: string }} payload
 * @returns {Promise<Object>} user data
 */
export async function registerComplete(payload) {
  return request(() => api.post("/auth/register/complete", payload, opts));
}

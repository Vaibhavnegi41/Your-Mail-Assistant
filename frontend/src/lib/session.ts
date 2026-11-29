import { setAuthToken, getAuthToken } from './api';
import type { AuthUserInfo } from '@/components/AuthScreen';

export const SESSION_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours in milliseconds

export const SESSION_STORAGE_KEYS = {
  PROFILE: 'user_profile_cache',
  TOKEN: 'auth_token_cache',
  CLOSED_AT: 'auth_closed_at',
  LAST_ACTIVE_AT: 'auth_last_active_at',
} as const;

export type SessionRestoreResult =
  | { status: 'valid'; token: string; userInfo: AuthUserInfo }
  | { status: 'expired'; reason: string }
  | { status: 'none' };

function readTimestamp(key: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Returns true if 24 hours or more have elapsed since the website was
 * closed/removed from the browser (or since the last recorded active heartbeat).
 */
export function isSessionExpired(now: number = Date.now()): boolean {
  const closedAt = readTimestamp(SESSION_STORAGE_KEYS.CLOSED_AT);
  const lastActiveAt = readTimestamp(SESSION_STORAGE_KEYS.LAST_ACTIVE_AT);

  // Prefer the explicit unload/close timestamp; fall back to last active heartbeat
  // in case the browser crashed or was force-closed without firing pagehide/beforeunload.
  const awaySince = closedAt ?? lastActiveAt;
  if (!awaySince) return false;

  return now - awaySince >= SESSION_TIMEOUT_MS;
}

/**
 * Persist an active session and clear any previous close timestamp.
 */
export function saveWebSession(token: string, userInfo: AuthUserInfo, now: number = Date.now()): void {
  setAuthToken(token);
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SESSION_STORAGE_KEYS.PROFILE, JSON.stringify(userInfo));
    localStorage.removeItem(SESSION_STORAGE_KEYS.CLOSED_AT);
    localStorage.setItem(SESSION_STORAGE_KEYS.LAST_ACTIVE_AT, String(now));
  } catch {}
}

/**
 * Mark the website as currently open/active (clears the closed countdown).
 */
export function markSessionActive(now: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEYS.CLOSED_AT);
    localStorage.setItem(SESSION_STORAGE_KEYS.LAST_ACTIVE_AT, String(now));
  } catch {}
}

/**
 * Mark the exact timestamp when the user closes/removes the website from the browser.
 */
export function markSessionClosed(now: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    const hasProfile = Boolean(localStorage.getItem(SESSION_STORAGE_KEYS.PROFILE));
    const hasToken = Boolean(getAuthToken());
    if (!hasProfile && !hasToken) return;

    const ts = String(now);
    localStorage.setItem(SESSION_STORAGE_KEYS.CLOSED_AT, ts);
    localStorage.setItem(SESSION_STORAGE_KEYS.LAST_ACTIVE_AT, ts);
  } catch {}
}

/**
 * Wipe all stored auth state so the user must sign in again via Google OAuth.
 */
export function clearWebSession(): void {
  setAuthToken(null);
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(SESSION_STORAGE_KEYS.PROFILE);
    localStorage.removeItem(SESSION_STORAGE_KEYS.TOKEN);
    localStorage.removeItem(SESSION_STORAGE_KEYS.CLOSED_AT);
    localStorage.removeItem(SESSION_STORAGE_KEYS.LAST_ACTIVE_AT);
  } catch {}
}

/**
 * Validate and restore any cached standalone web session on page load.
 * If 24 hours have passed since the website was removed/closed, clear the
 * session and require a fresh Google OAuth login.
 */
export function restoreWebSession(now: number = Date.now()): SessionRestoreResult {
  if (typeof window === 'undefined') return { status: 'none' };

  try {
    const rawProfile = localStorage.getItem(SESSION_STORAGE_KEYS.PROFILE);
    const cachedToken = getAuthToken();

    if (!rawProfile || !cachedToken) {
      if (rawProfile || cachedToken) {
        clearWebSession();
      }
      return { status: 'none' };
    }

    if (isSessionExpired(now)) {
      clearWebSession();
      return {
        status: 'expired',
        reason: 'Your session expired 24 hours after closing the website. Please sign in again with Google.',
      };
    }

    const userInfo = JSON.parse(rawProfile) as AuthUserInfo;
    // Website is open again within 24h — reset the close timer and mark active.
    markSessionActive(now);
    return { status: 'valid', token: cachedToken, userInfo };
  } catch {
    clearWebSession();
    return { status: 'none' };
  }
}

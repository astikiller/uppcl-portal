"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  Authority,
  Role,
  canFillTelemetry,
  canFillRelaySetting,
  canBypassRelayFieldLock,
  canFillBreakerProblem,
  canFillTransformerTesting,
  canAccessSirRelay,
  canReviewAndRemark,
  isStaffViewOnly,
  canAccessReviewDashboard,
  canRemarkOnEntry,
  canManageMasterData,
  isDistributionAuthority,
  ROLE_DEFINITIONS,
  RoleMetadata,
} from '@/lib/rbac';

export interface AuthUser {
  username: string;
  fullName: string;
  authority: Authority;
  role: Role;
  roleTitle: string;
  shortTitle: string;
  loginTime: number;
}

interface AuthContextType {
  user: AuthUser | null;
  roleMeta: RoleMetadata | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionExpiredMessage: string | null;
  login: (credentials: {
    username: string;
    password: string;
    authority?: string;
    role?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  logout: (reason?: string) => void;
  clearExpiredMessage: () => void;
  // RBAC permissions quick helpers
  canFillTelemetry: boolean;
  canFillRelaySetting: boolean;
  canBypassRelayFieldLock: boolean;
  canFillBreakerProblem: boolean;
  canFillTransformerTesting: boolean;
  canAccessSirRelay: boolean;
  canReviewAndRemark: boolean;
  isStaffViewOnly: boolean;
  canAccessReviewDashboard: boolean;
  canManageMasterData: boolean;
  isDistribution: boolean;
  canRemarkOn: (entryAuthority: Authority) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// 15 Minutes inactivity timeout in milliseconds (15 * 60 * 1000 = 900,000 ms)
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
const SESSION_STORAGE_KEY = 'uppcl_session_v2';
const LAST_ACTIVE_KEY = 'uppcl_last_active_v2';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState<string | null>(null);
  const lastActivityRef = useRef<number>(Date.now());

  const logout = useCallback((reason?: string) => {
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      sessionStorage.removeItem(LAST_ACTIVE_KEY);
      // Clean up legacy keys if any existed
      localStorage.removeItem('uppcl_user');
      localStorage.removeItem('uppcl_role');
      localStorage.removeItem('uppcl_name');
    } catch {}

    setUser(null);
    if (reason) {
      setSessionExpiredMessage(reason);
    }
  }, []);

  // Update activity timestamp in memory and sessionStorage (throttled)
  const updateActivity = useCallback(() => {
    const now = Date.now();
    // Throttle write to sessionStorage (at most once every 5 seconds)
    if (now - lastActivityRef.current > 5000) {
      lastActivityRef.current = now;
      try {
        sessionStorage.setItem(LAST_ACTIVE_KEY, now.toString());
      } catch {}
    } else {
      lastActivityRef.current = now;
    }
  }, []);

  // Check if session has timed out due to 15 min inactivity
  const checkInactivity = useCallback(() => {
    if (!user) return;

    let recordedLastActive = lastActivityRef.current;
    try {
      const stored = sessionStorage.getItem(LAST_ACTIVE_KEY);
      if (stored) {
        const parsed = parseInt(stored, 10);
        if (!isNaN(parsed)) recordedLastActive = parsed;
      }
    } catch {}

    const elapsed = Date.now() - recordedLastActive;
    if (elapsed >= INACTIVITY_TIMEOUT_MS) {
      logout('Your session was terminated due to 15 minutes of user inactivity.');
    }
  }, [user, logout]);

  // Restore session from sessionStorage on initial load (clears when tab/browser closes)
  useEffect(() => {
    try {
      const savedSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
      const savedLastActive = sessionStorage.getItem(LAST_ACTIVE_KEY);

      if (savedSession) {
        const parsedUser: AuthUser = JSON.parse(savedSession);
        const lastActiveTime = savedLastActive ? parseInt(savedLastActive, 10) : parsedUser.loginTime;

        // Check if 15 minutes had already expired while page was away
        if (Date.now() - lastActiveTime >= INACTIVITY_TIMEOUT_MS) {
          logout('Your session expired due to 15 minutes of inactivity.');
        } else {
          setUser(parsedUser);
          lastActivityRef.current = Date.now();
          sessionStorage.setItem(LAST_ACTIVE_KEY, Date.now().toString());
        }
      }
    } catch (e) {
      console.warn('Failed to restore session from sessionStorage:', e);
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  // Activity listeners for mouse, keyboard, touch, and scroll interactions
  useEffect(() => {
    if (!user) return;

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    const handleUserInteraction = () => {
      updateActivity();
    };

    events.forEach((evt) => {
      window.addEventListener(evt, handleUserInteraction, { passive: true });
    });

    // Periodic check every 10 seconds for inactivity
    const intervalId = setInterval(checkInactivity, 10000);

    // Also check on tab visibility change (e.g. user switched back after 15 min)
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkInactivity();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, handleUserInteraction);
      });
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, updateActivity, checkInactivity]);

  const login = async (credentials: {
    username: string;
    password: string;
    authority?: string;
    role?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    try {
      setSessionExpiredMessage(null);
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Authentication failed' };
      }

      const authenticatedUser: AuthUser = {
        username: data.user.username,
        fullName: data.user.fullName,
        authority: data.user.authority,
        role: data.user.role,
        roleTitle: data.user.roleTitle,
        shortTitle: data.user.shortTitle,
        loginTime: data.user.loginTime || Date.now(),
      };

      // Save to sessionStorage (automatically cleared on tab/browser close)
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(authenticatedUser));
      sessionStorage.setItem(LAST_ACTIVE_KEY, Date.now().toString());
      lastActivityRef.current = Date.now();

      setUser(authenticatedUser);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error during login' };
    }
  };

  const clearExpiredMessage = () => {
    setSessionExpiredMessage(null);
  };

  // RBAC permission flags for current user
  const role = user?.role;
  const authority = user?.authority;
  const roleMeta = role ? ROLE_DEFINITIONS[role] : null;

  const userCanFillTelemetry = role ? canFillTelemetry(role, authority) : false;
  const userCanFillRelaySetting = role ? canFillRelaySetting(role, authority) : false;
  const userCanBypassRelayFieldLock = role ? canBypassRelayFieldLock(role, authority) : false;
  const userCanFillBreakerProblem = role ? canFillBreakerProblem(role) : false;
  const userCanFillTransformerTesting = role ? canFillTransformerTesting(role, authority) : false;
  const userCanAccessSirRelay = role ? canAccessSirRelay(role, authority) : false;
  const userCanReviewAndRemark = role ? canReviewAndRemark(role) : false;
  const userIsStaffViewOnly = role ? isStaffViewOnly(role) : false;
  const userCanAccessReviewDashboard = role ? canAccessReviewDashboard(role) : false;
  const userCanManageMasterData = role ? canManageMasterData(role) : false;
  const userIsDistribution = isDistributionAuthority(role, authority);

  const canRemarkOn = useCallback(
    (entryAuthority: Authority) => {
      if (!role || !authority) return false;
      return canRemarkOnEntry(role, authority, entryAuthority);
    },
    [role, authority]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        roleMeta,
        isAuthenticated: !!user,
        isLoading,
        sessionExpiredMessage,
        login,
        logout,
        clearExpiredMessage,
        canFillTelemetry: userCanFillTelemetry,
        canFillRelaySetting: userCanFillRelaySetting,
        canBypassRelayFieldLock: userCanBypassRelayFieldLock,
        canFillBreakerProblem: userCanFillBreakerProblem,
        canFillTransformerTesting: userCanFillTransformerTesting,
        canAccessSirRelay: userCanAccessSirRelay,
        canReviewAndRemark: userCanReviewAndRemark,
        isStaffViewOnly: userIsStaffViewOnly,
        canAccessReviewDashboard: userCanAccessReviewDashboard,
        canManageMasterData: userCanManageMasterData,
        isDistribution: userIsDistribution,
        canRemarkOn,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}


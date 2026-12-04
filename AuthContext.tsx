import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import type {
  OrganizationSettings,
  PortalNotification,
  PortalUser,
  RoleCode,
} from '../types/portal';

interface AuthContextValue {
  firebaseUser: User | null;
  portalUser: PortalUser | null;
  organization: OrganizationSettings | null;
  notifications: PortalNotification[];
  isDemoMode: boolean;
  demoRole: RoleCode;
  loading: boolean;
  toastMessage: { text: string; type: 'success' | 'error' } | null;
  showToast: (text: string, type?: 'success' | 'error') => void;
  signInWithGoogle: () => Promise<void>;
  enterDemoMode: (role: RoleCode) => Promise<void>;
  switchRole: (role: RoleCode) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [portalUser, setPortalUser] = useState<PortalUser | null>(null);
  const [organization, setOrganization] = useState<OrganizationSettings | null>(null);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [demoRole, setDemoRole] = useState<RoleCode>('ORG_ADMIN');
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (!headers.has('Content-Type') && options.body) {
        headers.set('Content-Type', 'application/json');
      }

      if (auth.currentUser && !isDemoMode) {
        const token = await auth.currentUser.getIdToken();
        headers.set('Authorization', `Bearer ${token}`);
      } else if (isDemoMode) {
        headers.set('X-Demo-Mode', 'true');
        headers.set('X-Demo-Role', demoRole);
      }

      const res = await fetch(url, { ...options, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [demoRole, isDemoMode]
  );

  const loadSessionWithParams = useCallback(
    async (demo: boolean, role: RoleCode, fbUser: User | null) => {
      const headers = new Headers();
      if (fbUser && !demo) {
        const token = await fbUser.getIdToken();
        headers.set('Authorization', `Bearer ${token}`);
      } else if (demo) {
        headers.set('X-Demo-Mode', 'true');
        headers.set('X-Demo-Role', role);
      } else {
        setPortalUser(null);
        setOrganization(null);
        setNotifications([]);
        return;
      }

      const res = await fetch('/api/session', { headers });
      if (!res.ok) {
        throw new Error('Failed to verify session');
      }
      const data = (await res.json()) as {
        user: PortalUser;
        organization: OrganizationSettings;
        notifications: PortalNotification[];
      };
      setPortalUser(data.user);
      setOrganization(data.organization);
      setNotifications(data.notifications || []);
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsDemoMode(false);
        try {
          await loadSessionWithParams(false, 'ORG_ADMIN', user);
        } catch (err) {
          console.error('Session load error:', err);
        }
      }
      setLoading(false);
    });
    return () => unsub();
  }, [loadSessionWithParams]);

  const signInWithGoogle = useCallback(async () => {
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      setIsDemoMode(false);
      await loadSessionWithParams(false, 'ORG_ADMIN', cred.user);
      showToast('Signed in with Google Workspace account.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Google Sign-In failed.', 'error');
    } finally {
      setLoading(false);
    }
  }, [loadSessionWithParams, showToast]);

  const enterDemoMode = useCallback(
    async (role: RoleCode) => {
      setLoading(true);
      try {
        setIsDemoMode(true);
        setDemoRole(role);
        await loadSessionWithParams(true, role, null);
        showToast(`Entered Demo Mode as ${role.replace('_', ' ')}`);
      } catch (error) {
        setIsDemoMode(false);
        showToast(error instanceof Error ? error.message : 'Failed to enter Demo Mode.', 'error');
      } finally {
        setLoading(false);
      }
    },
    [loadSessionWithParams, showToast]
  );

  const switchRole = useCallback(
    async (role: RoleCode) => {
      try {
        if (isDemoMode) {
          setDemoRole(role);
          await loadSessionWithParams(true, role, null);
        } else if (firebaseUser) {
          await apiFetch('/api/session/role', {
            method: 'POST',
            body: JSON.stringify({ role }),
          });
          await loadSessionWithParams(false, role, firebaseUser);
        }
        showToast(`Active role switched to ${role.replace('_', ' ')}`);
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Role switch failed.', 'error');
      }
    },
    [apiFetch, firebaseUser, isDemoMode, loadSessionWithParams, showToast]
  );

  const refreshSession = useCallback(async () => {
    await loadSessionWithParams(isDemoMode, demoRole, firebaseUser);
  }, [demoRole, firebaseUser, isDemoMode, loadSessionWithParams]);

  const logout = useCallback(async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setIsDemoMode(false);
    setPortalUser(null);
    setOrganization(null);
    setNotifications([]);
  }, [firebaseUser]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        portalUser,
        organization,
        notifications,
        isDemoMode,
        demoRole,
        loading,
        toastMessage,
        showToast,
        signInWithGoogle,
        enterDemoMode,
        switchRole,
        logout,
        refreshSession,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

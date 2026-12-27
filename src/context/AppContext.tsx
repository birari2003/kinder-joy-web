import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  NotificationItem,
  PermissionKey,
  RoleDefinition,
  RoleId,
  UserAccount,
} from '../types/domain';
import { apiRequest, setApiActor } from '../services/api';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'error' | 'warning' | 'info';
}

interface AppContextValue {
  currentUser: UserAccount;
  currentRole: RoleDefinition | null;
  roles: RoleDefinition[];
  users: UserAccount[];
  notifications: NotificationItem[];
  unreadCount: number;
  toasts: ToastMessage[];
  refreshTick: number;
  switchUser: (user: UserAccount) => void;
  switchRole: (roleId: RoleId) => void;
  can: (perm: PermissionKey) => boolean;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  markAllNotificationsRead: () => Promise<void>;
  triggerRefresh: () => void;
  refreshNotifications: () => Promise<void>;
}

const DEFAULT_USER: UserAccount = {
  id: 'usr-01',
  employeeCode: 'EMP-1001',
  name: 'Gaurav Birari',
  email: 'gaurav.birari@kinderjoy-mfg.example',
  department: 'Executive Operations',
  roleId: 'super_admin',
  active: true,
  avatarUrl: '/assets/images/avatar-admin.png',
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([DEFAULT_USER]);
  const [currentUser, setCurrentUser] = useState<UserAccount>(DEFAULT_USER);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<NotificationItem[]>('/notifications');
      setNotifications(res.data);
    } catch {
      // Quiet fail on background notification poll
    }
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
    void refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<{
          roles: RoleDefinition[];
          users: UserAccount[];
        }>('/reference');
        setRoles(res.data.roles);
        setUsers(res.data.users);
        if (res.data.users.length > 0) {
          const admin = res.data.users.find((u) => u.roleId === 'super_admin') || res.data.users[0];
          setCurrentUser(admin);
          setApiActor(admin.name, admin.roleId);
        }
      } catch {
        // Fallback keeps default admin context
      }
      await refreshNotifications();
    })();
  }, [refreshNotifications]);

  const switchUser = useCallback(
    (user: UserAccount) => {
      setCurrentUser(user);
      setApiActor(user.name, user.roleId);
      pushToast({
        title: `Switched to ${user.name}`,
        description: `Active role updated (${user.roleId.replace(/_/g, ' ')}).`,
        type: 'info',
      });
      setRefreshTick((t) => t + 1);
    },
    [pushToast]
  );

  const switchRole = useCallback(
    (roleId: RoleId) => {
      const matched = users.find((u) => u.roleId === roleId);
      const nextUser: UserAccount = matched || {
        ...currentUser,
        roleId,
      };
      setCurrentUser(nextUser);
      setApiActor(nextUser.name, roleId);
      pushToast({
        title: `Active role: ${roleId.replace(/_/g, ' ')}`,
        description: 'Permissions updated across frontend and API requests.',
        type: 'info',
      });
      setRefreshTick((t) => t + 1);
    },
    [currentUser, pushToast, users]
  );

  const currentRole = roles.find((r) => r.id === currentUser.roleId) || null;

  const can = useCallback(
    (perm: PermissionKey) => {
      if (currentUser.roleId === 'super_admin') return true;
      if (!currentRole) return true;
      return currentRole.permissions.includes(perm);
    },
    [currentRole, currentUser.roleId]
  );

  const markAllNotificationsRead = useCallback(async () => {
    try {
      const res = await apiRequest<NotificationItem[]>('/notifications/read-all', { method: 'POST' });
      setNotifications(res.data);
    } catch {
      pushToast({ title: 'Could not update notifications', type: 'error' });
    }
  }, [pushToast]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AppContext.Provider
      value={{
        currentUser,
        currentRole,
        roles,
        users,
        notifications,
        unreadCount,
        toasts,
        refreshTick,
        switchUser,
        switchRole,
        can,
        pushToast,
        dismissToast,
        markAllNotificationsRead,
        triggerRefresh,
        refreshNotifications,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

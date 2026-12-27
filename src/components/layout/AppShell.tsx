import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  ChevronDown,
  Clock,
  Menu,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ToastHost } from '../ui/ToastHost';
import {
  PRIMARY_SWITCHABLE_ROLES,
  ROUTE_TITLES,
  getNavForRole,
  getRoleDisplayLabel,
  isRouteAllowedForRole,
} from '../../config/navigation';
import type { RoleId } from '../../types/domain';

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    users,
    notifications,
    unreadCount,
    switchRole,
    switchUser,
    markAllNotificationsRead,
  } = useApp();

  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const navItems = getNavForRole(currentUser.roleId);
  const roleLabel = getRoleDisplayLabel(currentUser.roleId);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Role-based route guard: redirect unauthorized page back to role Dashboard
  useEffect(() => {
    if (!isRouteAllowedForRole(currentUser.roleId, location.pathname)) {
      navigate('/', { replace: true });
    }
  }, [currentUser.roleId, location.pathname, navigate]);

  const pageTitle = ROUTE_TITLES[location.pathname] || 'Dashboard';

  const dateLabel = now.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#FFFDFB]">
      {/* Brand header */}
      <div
        className={`flex flex-col items-center justify-center px-3 ${
          collapsed && !isMobile ? 'py-4' : 'pt-4 pb-3'
        } shrink-0`}
      >
        <img
          src="/assets/images/kinder-logo.png"
          alt="Kinder Joy"
          referrerPolicy="no-referrer"
          className={`${collapsed && !isMobile ? 'w-11' : 'w-[104px]'} h-auto object-contain transition-all`}
        />
        {(!collapsed || isMobile) && (
          <div className="text-center mt-1 leading-tight">
            <div className="text-[12px] font-bold text-[#202124]">Manufacturing ERP</div>
            <div className="text-[11px] font-medium text-[#650B1B] mt-0.5">{roleLabel}</div>
          </div>
        )}
      </div>

      {/* Dark maroon role-scoped navigation */}
      <div
        className="relative flex-1 rounded-tr-[24px] overflow-hidden flex flex-col"
        style={{
          background: 'linear-gradient(180deg, #8F1025 0%, #6D0C1D 55%, #4E0713 100%)',
        }}
      >
        <nav
          className="relative z-10 flex-1 px-2.5 py-4 space-y-1 overflow-y-auto"
          aria-label="Role navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                title={collapsed && !isMobile ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
                    isActive
                      ? 'bg-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                      : 'text-white/82 hover:bg-white/10 hover:text-white'
                  } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {(!collapsed || isMobile) && (
                  <span className="leading-[1.25] whitespace-nowrap truncate">{item.label}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {(!collapsed || isMobile) && (
          <div className="relative z-10 px-4 py-3 border-t border-white/10 text-[10.5px] text-white/65">
            <div className="font-medium text-white/85">Ferrero Rocher Partner</div>
            <div className="mt-0.5">QR Traceability System</div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FFF9F5] text-[#202124]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[#EDE5E0] bg-[#FFFDFB] sticky top-0 h-screen transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[228px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#202124]/45" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[244px] max-w-[82vw] h-full bg-[#FFFDFB] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3 right-3 z-20 w-8 h-8 rounded-lg flex items-center justify-center text-[#6B7280] hover:bg-[#FFF1E7]"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-[66px] bg-[#FFFDFB]/95 backdrop-blur-sm border-b border-[#EDE5E0] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileOpen(true);
                else setCollapsed((c) => !c);
              }}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#202124] hover:bg-[#FFF1E7] cursor-pointer shrink-0"
              aria-label="Toggle sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block h-6 w-px bg-[#E5DBD6]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] text-[#6B7280] leading-none">
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="hover:text-[#8F1025] cursor-pointer"
                >
                  Kinder Joy
                </button>
                {location.pathname !== '/' && (
                  <>
                    <span>/</span>
                    <span className="text-[#202124] font-medium truncate">{pageTitle}</span>
                  </>
                )}
              </div>
              <h1 className="text-[17px] sm:text-[18px] font-semibold text-[#650B1B] truncate leading-tight mt-0.5">
                {location.pathname === '/' ? `${roleLabel} Workspace` : pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Quick Role Switcher */}
            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-[#E6DCD7] bg-white pl-2.5 pr-1 py-1">
              <UserCheck className="w-3.5 h-3.5 text-[#8F1025] shrink-0" />
              <label htmlFor="header-role-switch" className="sr-only">
                Active Role
              </label>
              <select
                id="header-role-switch"
                value={currentUser.roleId}
                onChange={(e) => switchRole(e.target.value as RoleId)}
                className="bg-transparent text-[12px] font-medium text-[#202124] pr-1 py-0.5 focus:outline-none cursor-pointer"
              >
                {PRIMARY_SWITCHABLE_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Date & Time */}
            <div className="hidden md:flex items-center gap-2.5 text-[12px] text-[#4B5563] tabular-nums">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Calendar className="w-3.5 h-3.5 text-[#650B1B]" />
                {dateLabel}
              </span>
              <span className="h-4 w-px bg-[#E5DBD6]" />
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-[#650B1B]" />
                {timeLabel}
              </span>
            </div>

            <div className="hidden md:block h-6 w-px bg-[#E5DBD6]" />

            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative w-9 h-9 rounded-full flex items-center justify-center text-[#374151] hover:bg-[#FFF1E7] cursor-pointer"
                aria-label="Open notifications"
              >
                <Bell className="w-[19px] h-[19px]" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#B51F32] text-white text-[10px] font-bold flex items-center justify-center leading-none">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[330px] max-w-[90vw] rounded-2xl bg-white border border-[#E9E1DD] shadow-xl overflow-hidden animate-fade-up z-50">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#F2EAE5] bg-[#FFFBF8]">
                    <span className="text-[13px] font-semibold text-[#202124]">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="text-[11px] font-medium text-[#8F1025] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F4ECE7]">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-[12px] text-[#6B7280]">No notifications yet.</div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.link && isRouteAllowedForRole(currentUser.roleId, n.link)) {
                              navigate(n.link);
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-[#FFF9F4] cursor-pointer ${
                            !n.read ? 'bg-[#FDF6F7]' : ''
                          }`}
                        >
                          <div className="text-[12.5px] font-semibold text-[#202124]">{n.title}</div>
                          <div className="text-[11.5px] text-[#6B7280] mt-0.5 leading-snug">{n.message}</div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile & Role Switcher */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-[#FFF1E7] transition-colors cursor-pointer"
              >
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-[#E5DBD6]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-[#8F1025] text-white text-[11.5px] font-semibold flex items-center justify-center">
                    {currentUser.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)}
                  </div>
                )}
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-[12.5px] font-semibold text-[#202124] whitespace-nowrap">
                    {currentUser.name}
                  </div>
                  <div className="text-[11px] text-[#6B7280] whitespace-nowrap">{roleLabel}</div>
                </div>
                <ChevronDown className="w-4 h-4 text-[#6B7280] hidden sm:block" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-[275px] rounded-2xl bg-white border border-[#E9E1DD] shadow-xl overflow-hidden animate-fade-up z-50">
                  <div className="px-4 py-3 border-b border-[#F2EAE5] bg-[#FFFBF8]">
                    <div className="text-[13px] font-semibold text-[#202124]">{currentUser.name}</div>
                    <div className="text-[11px] text-[#6B7280] truncate">{currentUser.email}</div>
                  </div>
                  <div className="p-2.5 space-y-2">
                    <div>
                      <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-semibold text-[#6B7280]">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Switch Role View</span>
                      </div>
                      <div className="mt-1 space-y-0.5">
                        {PRIMARY_SWITCHABLE_ROLES.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              switchRole(r.id);
                              setProfileOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] flex items-center justify-between cursor-pointer ${
                              currentUser.roleId === r.id
                                ? 'bg-[#FDF0F2] text-[#8F1025] font-semibold'
                                : 'text-[#374151] hover:bg-[#FFF9F4]'
                            }`}
                          >
                            <span>{r.label}</span>
                            {currentUser.roleId === r.id && (
                              <span className="text-[10px] font-semibold">Active</span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#F2EAE5] max-h-36 overflow-y-auto space-y-0.5">
                      <div className="px-2 py-0.5 text-[10.5px] font-semibold text-[#6B7280]">
                        Team Accounts
                      </div>
                      {users.slice(0, 5).map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            switchUser(u);
                            setProfileOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[12px] flex items-center justify-between cursor-pointer ${
                            u.id === currentUser.id
                              ? 'bg-[#FDF0F2] text-[#8F1025] font-semibold'
                              : 'text-[#374151] hover:bg-[#FFF9F4]'
                          }`}
                        >
                          <span className="truncate">{u.name}</span>
                          <span className="text-[10.5px] text-[#6B7280] ml-2 shrink-0">
                            {u.department}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-6 w-full min-w-0">
          {children}
        </main>
      </div>

      <ToastHost />
    </div>
  );
}

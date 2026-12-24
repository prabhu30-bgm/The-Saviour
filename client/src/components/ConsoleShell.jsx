import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getInitials, getNotifIconColor } from '../utils/badgeStyles';
import {
  LifeBuoy,
  Search,
  Bell,
  Calendar,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Lock,
  RefreshCw,
  CheckCheck,
  Clock,
  X,
  Menu
} from 'lucide-react';

const ConsoleShell = ({
  consoleBadge,
  roleSubtitle,
  navSections,
  activeTab,
  onSelectTab,
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  loading = false,
  onRefresh,
  onNotificationClick,
  feedback,
  onDismissFeedback,
  sidebarWidget = null,
  onSocketStatusChange,
  children
}) => {
  const { user, logout } = useAuth();
  const { socket, notifications, unreadCount, markAsRead, markAllAsRead } = useSocket();

  const [showNotifications, setShowNotifications] = useState(false);
  const [socketConnected, setSocketConnected] = useState(Boolean(socket?.connected));

  const mobileDrawerRef = useRef(null);
  const notifRef = useRef(null);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      }),
    []
  );

  useEffect(() => {
    if (!socket) {
      setSocketConnected(false);
      onSocketStatusChange?.(false);
      return;
    }

    const initial = Boolean(socket.connected);
    setSocketConnected(initial);
    onSocketStatusChange?.(initial);

    const handleConnect = () => {
      setSocketConnected(true);
      onSocketStatusChange?.(true);
    };
    const handleDisconnect = () => {
      setSocketConnected(false);
      onSocketStatusChange?.(false);
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
    };
  }, [socket, onSocketStatusChange]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSelectTab = (tabId) => {
    onSelectTab(tabId);
    if (mobileDrawerRef.current?.open) {
      mobileDrawerRef.current.close();
    }
  };

  const handleNotifItemClick = (notif) => {
    if (!notif.read) {
      markAsRead(notif._id);
    }
    setShowNotifications(false);
    onNotificationClick?.(notif);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="overflow-y-auto">
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-xs">
                <LifeBuoy size={20} strokeWidth={2.3} />
              </div>
              <div>
                <p className="text-sm font-extrabold tracking-tight text-slate-900">The Saviour</p>
                <p className="text-[11px] text-slate-500">Together for a safer tomorrow</p>
              </div>
            </div>
            {isMobile && (
              <button
                type="button"
                autoFocus
                onClick={() => mobileDrawerRef.current?.close()}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            )}
          </div>

          <div className="mt-3.5 inline-flex w-full items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-[11px] font-semibold text-emerald-800">
            <ShieldCheck size={14} className="shrink-0 text-emerald-700" />
            <span>{consoleBadge}</span>
          </div>

          {sidebarWidget && <div className="mt-3">{sidebarWidget}</div>}
        </div>

        <nav aria-label={`${consoleBadge} navigation`} className="space-y-5 px-3 py-5">
          {navSections.map((section) => (
            <div key={section.label}>
              <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {section.label}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectTab(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                          isActive
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon size={16} />
                          <span>{item.label}</span>
                        </span>
                        {item.badge !== null && item.badge !== undefined && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-3 border-t border-slate-100 p-4">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-500">RBAC &amp; JWT Security</span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <Lock size={11} /> Active
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
        >
          <LogOut size={14} />
          <span>Sign Out Console</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Navigation Drawer (< lg) */}
      <dialog
        ref={mobileDrawerRef}
        aria-label="Navigation menu"
        onClick={(e) => {
          if (e.target === mobileDrawerRef.current) {
            mobileDrawerRef.current.close();
          }
        }}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] border-r border-slate-200 bg-white p-0 shadow-2xl"
      >
        {renderSidebarContent(true)}
      </dialog>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => mobileDrawerRef.current?.showModal()}
              aria-label="Open navigation menu"
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu size={18} />
            </button>

            <div className="relative w-full max-w-md">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search dashboard records"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 py-2 pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold md:inline-flex ${
                socketConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-emerald-600' : 'bg-amber-500'
                }`}
              />
              <span>{socketConnected ? 'System Optimal' : 'Socket Syncing'}</span>
            </div>

            <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 xl:inline-flex">
              <Calendar size={13} className="text-slate-400" />
              <span>{todayFormatted}</span>
            </div>

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                aria-label="Refresh dashboard data"
                title="Refresh data"
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
              >
                <RefreshCw size={15} className={loading ? 'animate-spin text-emerald-700' : ''} />
              </button>
            )}

            {/* Notifications Popover */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications((prev) => !prev)}
                aria-label="Open notifications"
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50"
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                    <h3 className="text-xs font-bold text-slate-800">Alerts &amp; Notifications</h3>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        <CheckCheck size={13} /> Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        No notifications received yet
                      </div>
                    ) : (
                      notifications.map((notif) => (
                        <button
                          key={notif._id}
                          type="button"
                          onClick={() => handleNotifItemClick(notif)}
                          className={`flex w-full gap-3 p-3 text-left text-xs transition hover:bg-slate-50 ${
                            notif.read ? 'bg-white' : 'bg-emerald-50/40'
                          }`}
                        >
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${getNotifIconColor(
                              notif.type
                            )}`}
                          >
                            <LifeBuoy size={13} />
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p
                              className={`font-semibold ${
                                notif.read ? 'text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {notif.title}
                            </p>
                            <p className="break-words text-slate-500">{notif.message}</p>
                            <p className="flex items-center gap-1 pt-0.5 text-[10px] text-slate-400">
                              <Clock size={10} />
                              {new Date(notif.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/"
              className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 sm:inline-flex"
            >
              <span>Public Site</span>
              <ExternalLink size={12} />
            </Link>

            <div className="flex items-center gap-2.5 pl-1">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white">
                {getInitials(user?.name)}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-bold leading-tight text-slate-900">{user?.name}</p>
                <p className="text-[10px] font-medium text-slate-500">{roleSubtitle}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">
          {feedback && (
            <div
              role="status"
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-semibold ${
                feedback.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>{feedback.message}</span>
              <button
                type="button"
                onClick={onDismissFeedback}
                aria-label="Dismiss notification"
                className="rounded p-0.5 hover:bg-black/5"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
};

export default ConsoleShell;

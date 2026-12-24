import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import AdminOperationsMap from '../components/admin/AdminOperationsMap';
import { ProofReviewDialog, ConfirmActionDialog } from '../components/admin/AdminDialogs';
import {
  LifeBuoy,
  LayoutDashboard,
  Users,
  Map as MapIcon,
  ShieldAlert,
  Truck,
  BarChart3,
  Settings,
  Search,
  Bell,
  Calendar,
  ExternalLink,
  LogOut,
  ShieldCheck,
  Lock,
  ArrowRight,
  RefreshCw,
  Check,
  CheckCheck,
  Clock,
  Star,
  UserCheck,
  UserMinus,
  X,
  Trash2,
  AlertCircle,
  HeartHandshake,
  Menu
} from 'lucide-react';

const CATEGORY_ORDER = ['medical', 'fire', 'flood', 'earthquake', 'accident', 'other'];
const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low'];
const ACTIVE_MISSION_STATUSES = ['assigned', 'accepted', 'reached', 'in_progress'];

const getInitials = (name = 'Admin') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'AD';

const getSeverityBadge = (severity) => {
  switch (severity) {
    case 'critical':
      return 'bg-red-50 text-red-700 border-red-200';
    case 'high':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'medium':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'low':
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
};

const getStatusBadge = (status) => {
  switch (status) {
    case 'confirmed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200 font-bold';
    case 'completed':
      return 'bg-teal-50 text-teal-700 border-teal-200';
    case 'pending':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'cancelled':
    case 'rejected':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
};

const getNotifIconColor = (type) => {
  switch (type) {
    case 'new_request':
      return 'text-red-600 bg-red-50';
    case 'volunteer_assigned':
    case 'volunteer_accepted':
      return 'text-emerald-700 bg-emerald-50';
    case 'rescue_completed':
      return 'text-teal-700 bg-teal-50';
    case 'user_cancelled':
      return 'text-amber-600 bg-amber-50';
    default:
      return 'text-slate-500 bg-slate-100';
  }
};

const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const { socket, notifications, unreadCount, markAsRead, markAllAsRead } = useSocket();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [analytics, setAnalytics] = useState(null);
  const [volunteers, setVolunteers] = useState([]);
  const [citizens, setCitizens] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [volunteerLocations, setVolunteerLocations] = useState({});
  const [highlightedIncidentId, setHighlightedIncidentId] = useState(null);
  const [selectedIncidentForReview, setSelectedIncidentForReview] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all'); // 'all' | 'volunteer' | 'pending' | 'user'
  const [incidentStatusFilter, setIncidentStatusFilter] = useState('all');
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

  const showBanner = (type, message) => {
    setFeedback({ type, message });
  };

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const focusIncidentInQueue = (incidentId) => {
    setActiveTab('incidents');
    setIncidentStatusFilter('all');
    setHighlightedIncidentId(incidentId);

    setTimeout(() => {
      const rowElement = document.getElementById(`incident-row-${incidentId}`);
      if (rowElement) {
        rowElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);

    setTimeout(() => {
      setHighlightedIncidentId(null);
    }, 4000);
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [analRes, volRes, userRes, incRes] = await Promise.all([
        api.get('/admin/analytics'),
        api.get('/admin/users?role=volunteer'),
        api.get('/admin/users?role=user'),
        api.get('/emergencies')
      ]);

      if (analRes.data.status === 'success') {
        setAnalytics(analRes.data.data);
      }

      if (volRes.data.status === 'success') {
        const volList = volRes.data.data.users;
        setVolunteers(volList);

        const locations = {};
        volList.forEach((vol) => {
          const coords = vol.location?.coordinates;
          if (coords && (coords[0] !== 0 || coords[1] !== 0)) {
            locations[vol._id] = [coords[1], coords[0]];
          }
        });
        setVolunteerLocations(locations);
      }

      if (userRes.data.status === 'success') {
        setCitizens(userRes.data.data.users);
      }

      if (incRes.data.status === 'success') {
        setIncidents(incRes.data.data.requests);
      }
    } catch (error) {
      console.error('Failed to load admin dashboard data:', error.message);
      showBanner('error', error.response?.data?.message || 'Failed to sync dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (!socket) {
      setSocketConnected(false);
      return;
    }

    setSocketConnected(Boolean(socket.connected));

    const handleConnect = () => setSocketConnected(true);
    const handleDisconnect = () => setSocketConnected(false);
    const handleLocationUpdate = (data) => {
      setVolunteerLocations((prev) => ({
        ...prev,
        [data.volunteerId]: [data.coordinates[1], data.coordinates[0]]
      }));
    };

    const handleNotification = () => {
      fetchData();
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('volunteer-location-updated', handleLocationUpdate);
    socket.on('notification', handleNotification);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('volunteer-location-updated', handleLocationUpdate);
      socket.off('notification', handleNotification);
    };
  }, [socket]);

  const handleUpdateUserStatus = async (id, action) => {
    try {
      const res = await api.patch(`/admin/users/${id}/status`, { action });
      if (res.data.status === 'success') {
        showBanner('success', `User status updated (${action}).`);
        fetchData();
      }
    } catch (error) {
      showBanner('error', error.response?.data?.message || 'Failed to update user status');
    }
  };

  const requestDeleteUser = (targetUser) => {
    setConfirmAction({
      title: `Remove ${targetUser.role === 'volunteer' ? 'Volunteer' : 'User'}?`,
      description: `Are you sure you want to permanently remove ${targetUser.name} (${targetUser.email})? This action cannot be undone.`,
      confirmLabel: 'Remove Account',
      execute: async () => {
        try {
          const res = await api.delete(`/admin/users/${targetUser._id}`);
          if (res.data.status === 'success') {
            showBanner('success', `${targetUser.name} removed.`);
            fetchData();
          }
        } catch (error) {
          showBanner('error', error.response?.data?.message || 'Failed to delete user');
        }
      }
    });
  };

  const handleAssignVolunteer = async (incidentId, volunteerId) => {
    try {
      const res = await api.patch(`/emergencies/${incidentId}/assign`, { volunteerId });
      if (res.data.status === 'success') {
        showBanner('success', volunteerId ? 'Volunteer assigned to emergency.' : 'Volunteer unassigned.');
        fetchData();
      }
    } catch (error) {
      showBanner('error', error.response?.data?.message || 'Failed to assign volunteer');
    }
  };

  const requestRejectIncident = (incident) => {
    setConfirmAction({
      title: 'Reject Emergency Request?',
      description: `Are you sure you want to reject "${incident.title}"? The reporter will be notified.`,
      confirmLabel: 'Reject Request',
      execute: async () => {
        try {
          const res = await api.patch(`/emergencies/${incident._id}/reject`);
          if (res.data.status === 'success') {
            showBanner('success', `Rejected "${incident.title}".`);
            fetchData();
          }
        } catch (error) {
          showBanner('error', error.response?.data?.message || 'Failed to reject emergency request');
        }
      }
    });
  };

  const handleConfirmResolution = async (id) => {
    try {
      const res = await api.patch(`/emergencies/${id}/confirm`);
      if (res.data.status === 'success') {
        setSelectedIncidentForReview(null);
        showBanner('success', 'Rescue resolution confirmed.');
        fetchData();
      }
    } catch (error) {
      showBanner('error', error.response?.data?.message || 'Failed to confirm emergency resolution');
    }
  };

  const handleNotifClick = (notif) => {
    if (!notif.read) {
      markAsRead(notif._id);
    }
    setShowNotifications(false);
    if (notif?.referenceId) {
      const incidentId =
        typeof notif.referenceId === 'object' ? notif.referenceId._id : notif.referenceId;
      focusIncidentInQueue(incidentId);
    }
  };

  // Derived operational metrics
  const approvedVolunteers = useMemo(
    () => volunteers.filter((v) => v.isApproved && v.status === 'active'),
    [volunteers]
  );
  const pendingVolunteersCount = useMemo(
    () => volunteers.filter((v) => !v.isApproved).length,
    [volunteers]
  );
  const onlineVolunteersCount = useMemo(
    () => volunteers.filter((v) => v.isOnline).length,
    [volunteers]
  );
  const pendingRequestsCount = useMemo(
    () => incidents.filter((i) => i.status === 'pending').length,
    [incidents]
  );
  const activeRescuesCount = useMemo(
    () => incidents.filter((i) => ACTIVE_MISSION_STATUSES.includes(i.status)).length,
    [incidents]
  );
  const awaitingReviewCount = useMemo(
    () => incidents.filter((i) => i.status === 'completed').length,
    [incidents]
  );
  const confirmedCount = useMemo(
    () => incidents.filter((i) => i.status === 'confirmed').length,
    [incidents]
  );

  const totalAccountsCount = useMemo(() => {
    if (analytics?.stats) {
      return (analytics.stats.totalUsers || 0) + (analytics.stats.totalVolunteers || 0);
    }
    return citizens.length + volunteers.length;
  }, [analytics, citizens.length, volunteers.length]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      const matchesStatus =
        incidentStatusFilter === 'all'
          ? true
          : incidentStatusFilter === 'active'
            ? ACTIVE_MISSION_STATUSES.includes(inc.status)
            : inc.status === incidentStatusFilter;

      if (!matchesStatus) return false;
      if (!normalizedQuery) return true;

      return (
        inc.title?.toLowerCase().includes(normalizedQuery) ||
        inc.category?.toLowerCase().includes(normalizedQuery) ||
        inc.severity?.toLowerCase().includes(normalizedQuery) ||
        inc.createdBy?.name?.toLowerCase().includes(normalizedQuery) ||
        inc.assignedVolunteer?.name?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [incidents, incidentStatusFilter, normalizedQuery]);

  const missionIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      const isMission = [...ACTIVE_MISSION_STATUSES, 'completed', 'confirmed'].includes(inc.status);
      if (!isMission) return false;
      if (!normalizedQuery) return true;
      return (
        inc.title?.toLowerCase().includes(normalizedQuery) ||
        inc.assignedVolunteer?.name?.toLowerCase().includes(normalizedQuery) ||
        inc.createdBy?.name?.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [incidents, normalizedQuery]);

  const combinedUsers = useMemo(() => {
    const base =
      userRoleFilter === 'volunteer'
        ? volunteers
        : userRoleFilter === 'pending'
          ? volunteers.filter((v) => !v.isApproved)
          : userRoleFilter === 'user'
            ? citizens
            : [...volunteers, ...citizens];

    if (!normalizedQuery) return base;
    return base.filter(
      (u) =>
        u.name?.toLowerCase().includes(normalizedQuery) ||
        u.email?.toLowerCase().includes(normalizedQuery) ||
        u.mobile?.toLowerCase().includes(normalizedQuery)
    );
  }, [volunteers, citizens, userRoleFilter, normalizedQuery]);

  const priorityQueuePreview = useMemo(
    () =>
      incidents
        .filter((i) => ['pending', 'completed', ...ACTIVE_MISSION_STATUSES].includes(i.status))
        .slice(0, 3),
    [incidents]
  );

  const navSections = [
    {
      label: 'COMMAND',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        {
          id: 'users',
          label: 'Users & Responders',
          icon: Users,
          badge: pendingVolunteersCount > 0 ? pendingVolunteersCount : null
        },
        { id: 'live_map', label: 'Live Operations Map', icon: MapIcon }
      ]
    },
    {
      label: 'OPERATIONS',
      items: [
        {
          id: 'incidents',
          label: 'Emergency Requests',
          icon: ShieldAlert,
          badge: pendingRequestsCount > 0 ? pendingRequestsCount : null
        },
        {
          id: 'missions',
          label: 'Rescue Missions',
          icon: Truck,
          badge: awaitingReviewCount > 0 ? awaitingReviewCount : null
        }
      ]
    },
    {
      label: 'INTELLIGENCE & SYSTEM',
      items: [
        { id: 'analytics', label: 'Analytics & Audit', icon: BarChart3 },
        { id: 'settings', label: 'System Settings', icon: Settings }
      ]
    }
  ];

  const selectTab = (tabId) => {
    setActiveTab(tabId);
    if (mobileDrawerRef.current?.open) {
      mobileDrawerRef.current.close();
    }
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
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
            <span>Admin Command Console</span>
          </div>
        </div>

        <nav aria-label="Admin navigation" className="space-y-5 px-3 py-5">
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
                        onClick={() => selectTab(item.id)}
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
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-amber-100 text-amber-800'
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

      <div className="border-t border-slate-100 p-4 space-y-3">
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

  const renderUserTable = () => (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">Users &amp; Volunteer Responders</h2>
          <p className="text-xs text-slate-500">
            Approve incoming first responders, monitor live online duty status, and manage accounts
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: `All (${volunteers.length + citizens.length})` },
            { id: 'volunteer', label: `Volunteers (${volunteers.length})` },
            { id: 'pending', label: `Pending (${pendingVolunteersCount})` },
            { id: 'user', label: `Citizens (${citizens.length})` }
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setUserRoleFilter(pill.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                userRoleFilter === pill.id
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <div tabIndex={0} role="region" aria-labelledby="users-table-caption" className="admin-table-wrapper">
        <table className="admin-responsive-table w-full border-collapse text-left text-xs">
          <caption id="users-table-caption" className="sr-only">
            Registered citizens and volunteer responders directory
          </caption>
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="p-3">Account</th>
              <th className="p-3">Role</th>
              <th className="p-3">Contact</th>
              <th className="p-3">Verification / Status</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {combinedUsers.length === 0 ? (
              <tr>
                <td colSpan="5" className="p-8 text-center text-slate-400">
                  No matching accounts found
                </td>
              </tr>
            ) : (
              combinedUsers.map((account) => (
                <tr key={account._id} className="hover:bg-slate-50/70">
                  <td data-label="Account" className="p-3">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <span>{account.name}</span>
                      {account.averageRating && (
                        <span className="inline-flex items-center gap-0.5 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                          <Star size={10} className="fill-current" />
                          {account.averageRating}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span
                        className={`inline-block h-1.5 w-1.5 rounded-full ${
                          account.isOnline ? 'bg-emerald-600' : 'bg-slate-300'
                        }`}
                      />
                      <span>{account.isOnline ? 'Online' : 'Offline'}</span>
                    </div>
                  </td>
                  <td data-label="Role" className="p-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        account.role === 'volunteer'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {account.role}
                    </span>
                  </td>
                  <td data-label="Contact" className="p-3">
                    <div className="text-slate-700">{account.email}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500">{account.mobile}</div>
                  </td>
                  <td data-label="Status" className="p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {account.role === 'volunteer' && (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                            account.isApproved
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                          }`}
                        >
                          {account.isApproved ? 'Approved' : 'Pending Verification'}
                        </span>
                      )}
                      {account.status === 'suspended' ? (
                        <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
                          Suspended
                        </span>
                      ) : (
                        account.role !== 'volunteer' && (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            Active
                          </span>
                        )
                      )}
                    </div>
                  </td>
                  <td data-label="Actions" className="p-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {account.role === 'volunteer' && !account.isApproved ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleUpdateUserStatus(account._id, 'approve')}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-800"
                          >
                            <UserCheck size={12} /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateUserStatus(account._id, 'reject')}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-100"
                          >
                            <X size={12} /> Reject
                          </button>
                        </>
                      ) : account.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleUpdateUserStatus(account._id, 'suspend')}
                          className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
                        >
                          <AlertCircle size={12} /> Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleUpdateUserStatus(account._id, 'activate')}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <Check size={12} /> Reactivate
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => requestDeleteUser(account)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition hover:bg-red-50"
                        title="Remove account"
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderIncidentsTable = (title, subtitle, rows, showFilters = true) => (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>

        {showFilters && (
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `All (${incidents.length})` },
              { id: 'pending', label: `Pending (${pendingRequestsCount})` },
              { id: 'active', label: `Active (${activeRescuesCount})` },
              { id: 'completed', label: `Review Proof (${awaitingReviewCount})` },
              { id: 'confirmed', label: `Confirmed (${confirmedCount})` }
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setIncidentStatusFilter(pill.id)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  incidentStatusFilter === pill.id
                    ? 'bg-emerald-700 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div tabIndex={0} role="region" aria-labelledby="incidents-table-caption" className="admin-table-wrapper">
        <table className="admin-responsive-table w-full border-collapse text-left text-xs">
          <caption id="incidents-table-caption" className="sr-only">
            Emergency dispatch and rescue missions table
          </caption>
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <th className="p-3">Incident / Severity</th>
              <th className="p-3">Reporter</th>
              <th className="p-3">Coordinates</th>
              <th className="p-3">Status</th>
              <th className="p-3">Dispatch &amp; Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan="5" className="p-8 text-center text-slate-400">
                  No emergency records match this view
                </td>
              </tr>
            ) : (
              rows.map((inc) => (
                <tr
                  key={inc._id}
                  id={`incident-row-${inc._id}`}
                  className={`transition-colors hover:bg-slate-50/70 ${
                    highlightedIncidentId === inc._id ? 'bg-amber-50 ring-2 ring-amber-300' : ''
                  }`}
                >
                  <td data-label="Incident" className="p-3">
                    <div className="font-bold text-slate-900">{inc.title}</div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getSeverityBadge(
                          inc.severity
                        )}`}
                      >
                        {inc.severity}
                      </span>
                      <span className="capitalize text-slate-500">{inc.category}</span>
                    </div>
                  </td>
                  <td data-label="Reporter" className="p-3">
                    <div className="font-semibold text-slate-800">
                      {inc.createdBy?.name || 'Anonymous Guest'}
                    </div>
                    <div className="mt-0.5 text-slate-500">{inc.emergencyContact}</div>
                  </td>
                  <td data-label="Coordinates" className="p-3 font-mono text-slate-500">
                    {inc.location?.coordinates?.length >= 2
                      ? `${inc.location.coordinates[1].toFixed(4)}, ${inc.location.coordinates[0].toFixed(4)}`
                      : 'N/A'}
                  </td>
                  <td data-label="Status" className="p-3">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(
                        inc.status
                      )}`}
                    >
                      {inc.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td data-label="Dispatch" className="p-3">
                    {inc.status === 'completed' ? (
                      <button
                        type="button"
                        onClick={() => setSelectedIncidentForReview(inc)}
                        className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100"
                      >
                        Review Proof
                      </button>
                    ) : ['confirmed', 'cancelled', 'rejected'].includes(inc.status) ? (
                      <span className="text-xs font-medium capitalize italic text-slate-400">
                        {inc.status.replace('_', ' ')}
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          aria-label={`Assign responder for ${inc.title}`}
                          value={inc.assignedVolunteer?._id || ''}
                          onChange={(e) => handleAssignVolunteer(inc._id, e.target.value)}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                        >
                          <option value="">-- Select Volunteer --</option>
                          {approvedVolunteers.map((v) => (
                            <option key={v._id} value={v._id}>
                              {v.name} ({v.isOnline ? 'Online' : 'Offline'})
                            </option>
                          ))}
                        </select>

                        {inc.assignedVolunteer && (
                          <button
                            type="button"
                            onClick={() => handleAssignVolunteer(inc._id, '')}
                            className="rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100"
                            title="Unassign volunteer"
                          >
                            <UserMinus size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => requestRejectIncident(inc)}
                          className="rounded-xl border border-red-200 bg-red-50 p-1.5 text-red-600 transition hover:bg-red-100"
                          title="Reject emergency request"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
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
        aria-label="Admin navigation menu"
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
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search emergencies, volunteers, users, audit records..."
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

            <button
              type="button"
              onClick={fetchData}
              disabled={loading}
              aria-label="Refresh dashboard data"
              title="Refresh data"
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin text-emerald-700' : ''} />
            </button>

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
                          onClick={() => handleNotifClick(notif)}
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
                            <p className={`font-semibold ${notif.read ? 'text-slate-500' : 'text-slate-900'}`}>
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
                <p className="text-[10px] font-medium text-slate-500">Platform Admin</p>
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
                onClick={() => setFeedback(null)}
                aria-label="Dismiss notification"
                className="rounded p-0.5 hover:bg-black/5"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* TAB 1: DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Hero Command Banner */}
              <section className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:flex-row lg:items-center">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                      <ShieldCheck size={13} /> Authoritative Command
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Calendar size={13} /> {todayFormatted}
                    </span>
                  </div>

                  <div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
                      Welcome, {user?.name || 'Administrator'}!
                    </h1>
                    <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                      Multi-Zone Emergency Dispatch Command &amp; Real-Time Rescue Coordination Panel.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => selectTab('live_map')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
                    >
                      <MapIcon size={14} />
                      <span>Open Live Map</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('incidents')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <ShieldAlert size={14} />
                      <span>Dispatch Queue</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => selectTab('users')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Users size={14} />
                      <span>Manage Users</span>
                    </button>
                  </div>
                </div>

                {/* System Health Panel */}
                <div className="w-full shrink-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:w-80">
                  <div className="mb-3 flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        socketConnected ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                    />
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                      System Health: {socketConnected ? 'Optimal' : 'Syncing'}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Database Sync</span>
                      <span className="font-semibold text-emerald-700">
                        {analytics ? 'Online (MongoDB)' : 'Connecting...'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Socket Broker</span>
                      <span
                        className={`font-semibold ${
                          socketConnected ? 'text-emerald-700' : 'text-amber-600'
                        }`}
                      >
                        {socketConnected ? 'Active (WebSocket)' : 'Reconnecting'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">RBAC &amp; JWT Guard</span>
                      <span className="font-semibold text-emerald-700">Enforced</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Pending Approvals</span>
                      <button
                        type="button"
                        onClick={() => {
                          setUserRoleFilter('pending');
                          selectTab('users');
                        }}
                        className={`font-semibold hover:underline ${
                          pendingVolunteersCount === 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {pendingVolunteersCount === 0
                          ? 'Zero Backlog'
                          : `${pendingVolunteersCount} Pending`}
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* 4 KPI Summary Cards */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => selectTab('users')}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Users size={18} />
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Live Database
                    </span>
                  </div>
                  <p className="mt-4 text-3xl font-extrabold text-slate-900">{totalAccountsCount}</p>
                  <p className="mt-1 text-xs font-semibold text-slate-700">
                    Registered Users &amp; Volunteers
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {analytics?.stats?.totalUsers ?? citizens.length} citizens ·{' '}
                      {analytics?.stats?.totalVolunteers ?? volunteers.length} responders
                    </span>
                    <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('incidents')}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <ShieldAlert size={18} />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        pendingRequestsCount > 0
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {pendingRequestsCount > 0 ? `${pendingRequestsCount} Pending` : 'All Triaged'}
                    </span>
                  </div>
                  <p className="mt-4 text-3xl font-extrabold text-slate-900">
                    {analytics?.stats?.totalRequests ?? incidents.length}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-700">Total Disaster Alerts</p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Across {Object.keys(analytics?.categoryBreakdown || {}).length} emergency
                      categories
                    </span>
                    <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('live_map')}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <MapIcon size={18} />
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {onlineVolunteersCount} Online
                    </span>
                  </div>
                  <p className="mt-4 text-3xl font-extrabold text-slate-900">{activeRescuesCount}</p>
                  <p className="mt-1 text-xs font-semibold text-slate-700">Active Rescue Missions</p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Live volunteer field tracking</span>
                    <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => selectTab('missions')}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <HeartHandshake size={18} />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        awaitingReviewCount > 0
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {awaitingReviewCount > 0 ? `${awaitingReviewCount} Need Review` : 'All Verified'}
                    </span>
                  </div>
                  <p className="mt-4 text-3xl font-extrabold text-slate-900">{confirmedCount}</p>
                  <p className="mt-1 text-xs font-semibold text-slate-700">Confirmed Resolutions</p>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {awaitingReviewCount > 0
                        ? 'Review submitted proof'
                        : 'Verified rescue completions'}
                    </span>
                    <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
                  </div>
                </button>
              </section>

              {/* Bottom 2-Column Breakdown & Readiness */}
              <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Left: Emergency Breakdown by Category */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="mb-5 flex items-start justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Emergency Breakdown by Category
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Current incident distribution across registered response categories
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('analytics')}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      Analytics Ledger →
                    </button>
                  </div>

                  <div className="space-y-4">
                    {CATEGORY_ORDER.map((category) => {
                      const count = analytics?.categoryBreakdown?.[category] || 0;
                      const total = analytics?.stats?.totalRequests || incidents.length || 0;
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;

                      return (
                        <div key={category} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-2 font-semibold capitalize text-slate-700">
                              <span className="h-2 w-2 rounded-full bg-emerald-600" />
                              {category}
                            </span>
                            <span className="font-semibold text-slate-700">
                              {count} alerts{' '}
                              <span className="font-normal text-slate-400">({pct}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Responder Readiness & Priority Queue */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="mb-5 flex items-start justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Responder Readiness &amp; Active Queue
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Real-time volunteer availability and priority emergency dispatches
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('incidents')}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      Manage Queue →
                    </button>
                  </div>

                  <div className="space-y-4">
                    {/* Volunteer Readiness Bar */}
                    {(() => {
                      const totalVol = volunteers.length;
                      const onlinePct =
                        totalVol > 0 ? Math.round((onlineVolunteersCount / totalVol) * 100) : 0;
                      return (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900">
                              Volunteer Field Readiness
                            </p>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                              {onlinePct}% Online
                            </span>
                          </div>
                          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
                              style={{ width: `${onlinePct}%` }}
                            />
                          </div>
                          <p className="mt-2 text-[11px] text-slate-500">
                            {approvedVolunteers.length} of {totalVol} volunteers approved ·{' '}
                            {onlineVolunteersCount} online now
                          </p>
                        </div>
                      );
                    })()}

                    {/* Top Priority Alerts */}
                    <div className="space-y-2">
                      {priorityQueuePreview.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                          No active or pending emergencies right now
                        </div>
                      ) : (
                        priorityQueuePreview.map((inc) => (
                          <div
                            key={inc._id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900">
                                {inc.title}
                              </p>
                              <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getSeverityBadge(
                                    inc.severity
                                  )}`}
                                >
                                  {inc.severity}
                                </span>
                                <span className="capitalize">{inc.status.replace('_', ' ')}</span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                inc.status === 'completed'
                                  ? setSelectedIncidentForReview(inc)
                                  : focusIncidentInQueue(inc._id)
                              }
                              className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                            >
                              {inc.status === 'completed' ? 'Review Proof' : 'Dispatch'}
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: USERS & RESPONDERS */}
          {activeTab === 'users' && renderUserTable()}

          {/* TAB 3: LIVE OPERATIONS MAP */}
          {activeTab === 'live_map' && (
            <AdminOperationsMap
              incidents={incidents}
              volunteers={volunteers}
              volunteerLocations={volunteerLocations}
              onInspectIncident={focusIncidentInQueue}
            />
          )}

          {/* TAB 4: EMERGENCY REQUESTS */}
          {activeTab === 'incidents' &&
            renderIncidentsTable(
              'Emergency Dispatch Queue',
              'Triage incoming alerts, assign approved responders, and review completed rescues',
              filteredIncidents,
              true
            )}

          {/* TAB 5: RESCUE MISSIONS */}
          {activeTab === 'missions' &&
            renderIncidentsTable(
              'Rescue Missions Lifecycle',
              'Track active volunteer dispatches, review uploaded proof, and confirm completions',
              missionIncidents,
              false
            )}

          {/* TAB 6: ANALYTICS & AUDIT */}
          {activeTab === 'analytics' && analytics && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Audit Trails */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Operations Audit Trails</h2>
                    <p className="text-xs text-slate-500">
                      Recent authenticated administrative and dispatch actions
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {analytics.recentActivities.length} Recent
                  </span>
                </div>

                <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
                  {analytics.recentActivities.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      No audit logs recorded yet
                    </p>
                  ) : (
                    analytics.recentActivities
                      .filter((log) =>
                        !normalizedQuery
                          ? true
                          : log.action?.toLowerCase().includes(normalizedQuery) ||
                            log.user?.name?.toLowerCase().includes(normalizedQuery)
                      )
                      .map((log) => (
                        <div
                          key={log._id}
                          className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono font-bold text-emerald-700">{log.action}</span>
                            <span className="text-[11px] text-slate-500">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div className="text-slate-600">
                            Executed by:{' '}
                            <span className="font-semibold text-slate-900">
                              {log.user?.name || 'System'} ({log.user?.role || 'system'})
                            </span>
                          </div>
                          {log.details && Object.keys(log.details).length > 0 && (
                            <div className="rounded-lg border border-slate-200 bg-white p-2 font-mono text-[10px] text-slate-500">
                              {JSON.stringify(log.details)}
                            </div>
                          )}
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Severity & Category Breakdown */}
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div>
                  <h2 className="mb-3 text-sm font-bold text-slate-900">Severity Breakdown</h2>
                  <div className="space-y-3 text-xs">
                    {SEVERITY_ORDER.map((severity) => {
                      const count = analytics.severityBreakdown?.[severity] || 0;
                      const total = analytics.stats?.totalRequests || 0;
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;

                      return (
                        <div key={severity} className="space-y-1">
                          <div className="flex justify-between font-medium text-slate-600">
                            <span className="capitalize">{severity}</span>
                            <span className="font-bold text-slate-800">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                severity === 'critical'
                                  ? 'bg-red-500'
                                  : severity === 'high'
                                    ? 'bg-orange-500'
                                    : severity === 'medium'
                                      ? 'bg-amber-500'
                                      : 'bg-emerald-600'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h2 className="mb-3 text-sm font-bold text-slate-900">Category Breakdown</h2>
                  <div className="space-y-3 text-xs">
                    {CATEGORY_ORDER.map((cat) => {
                      const count = analytics.categoryBreakdown?.[cat] || 0;
                      const total = analytics.stats?.totalRequests || 0;
                      const pct = total > 0 ? Math.round((count / total) * 100) : 0;

                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex justify-between font-medium text-slate-600">
                            <span className="capitalize">{cat}</span>
                            <span className="font-bold text-slate-800">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-emerald-600"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: SYSTEM SETTINGS */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="text-base font-bold text-slate-900">Administrator Profile</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Authenticated operator details for this command console session
                </p>

                <dl className="mt-5 space-y-3 text-xs">
                  <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <dt className="font-medium text-slate-500">Operator Name</dt>
                    <dd className="font-bold text-slate-900">{user?.name}</dd>
                  </div>
                  <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <dt className="font-medium text-slate-500">Email Address</dt>
                    <dd className="font-semibold text-slate-800">{user?.email}</dd>
                  </div>
                  <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <dt className="font-medium text-slate-500">Access Role</dt>
                    <dd className="font-bold uppercase text-emerald-700">{user?.role}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="text-base font-bold text-slate-900">Platform Telemetry &amp; Sync</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Live backend API, database, and WebSocket transport diagnostics
                </p>

                <dl className="mt-5 space-y-3 text-xs">
                  <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <dt className="font-medium text-slate-500">API Connection</dt>
                    <dd className="font-semibold text-emerald-700">
                      {analytics ? 'Connected' : 'Pending'}
                    </dd>
                  </div>
                  <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <dt className="font-medium text-slate-500">Real-Time Socket</dt>
                    <dd
                      className={`font-semibold ${
                        socketConnected ? 'text-emerald-700' : 'text-amber-600'
                      }`}
                    >
                      {socketConnected ? 'Connected (WebSocket)' : 'Disconnected / Reconnecting'}
                    </dd>
                  </div>
                  <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                    <dt className="font-medium text-slate-500">Unread Alerts</dt>
                    <dd className="font-semibold text-slate-900">{unreadCount}</dd>
                  </div>
                </dl>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={fetchData}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
                  >
                    <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                    <span>Sync All Feeds</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Native <dialog> Modals */}
      <ProofReviewDialog
        incident={selectedIncidentForReview}
        onConfirm={handleConfirmResolution}
        onClose={() => setSelectedIncidentForReview(null)}
      />

      <ConfirmActionDialog
        actionState={confirmAction}
        onConfirm={async () => {
          if (confirmAction?.execute) {
            await confirmAction.execute();
          }
        }}
        onClose={() => setConfirmAction(null)}
      />
    </div>
  );
};

export default AdminDashboard;

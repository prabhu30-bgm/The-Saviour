import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import api from '../services/api';
import ConsoleShell from '../components/ConsoleShell';
import { ConfirmActionDialog } from '../components/admin/AdminDialogs';
import {
  EMERGENCY_CATEGORIES,
  ACTIVE_MISSION_STATUSES,
  getSeverityBadge,
  getStatusBadge
} from '../utils/badgeStyles';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import {
  LifeBuoy,
  LayoutDashboard,
  Map as MapIcon,
  Truck,
  History,
  Settings,
  Check,
  Compass,
  ShieldAlert,
  Phone,
  RefreshCw,
  Clipboard,
  CheckCircle2,
  ChevronRight,
  XOctagon,
  Calendar,
  ShieldCheck,
  ArrowRight,
  Radio,
  Star,
  LogOut,
  ExternalLink
} from 'lucide-react';

const userIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34]
});

const volunteerIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34]
});

const MapRecenter = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom());
    }
  }, [center, map]);
  return null;
};

const getStatusLabel = (status) => {
  switch (status) {
    case 'assigned':
      return 'Assigned (Awaiting Response)';
    case 'accepted':
      return 'Mission Accepted';
    case 'reached':
      return 'Arrived at Destination';
    case 'in_progress':
      return 'Rescue Operations Active';
    case 'completed':
      return 'Completed (Awaiting Admin Confirmation)';
    case 'confirmed':
      return 'Confirmed & Closed';
    default:
      return status.replace('_', ' ').toUpperCase();
  }
};

const VolunteerDashboard = () => {
  const { user, logout } = useAuth();
  const { socket, unreadCount } = useSocket();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [missions, setMissions] = useState([]);
  const [selectedMission, setSelectedMission] = useState(null);
  const [isOnline, setIsOnline] = useState(true);
  const [volunteerCoords, setVolunteerCoords] = useState(null);
  const [resolutionReport, setResolutionReport] = useState('');
  const [resolutionImage, setResolutionImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [socketConnected, setSocketConnected] = useState(Boolean(socket?.connected));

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
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const fetchMissions = async () => {
    setLoading(true);
    try {
      const res = await api.get('/emergencies');
      if (res.data.status === 'success') {
        const list = res.data.data.requests;
        setMissions(list);

        setSelectedMission((prev) => {
          if (prev) {
            const refreshed = list.find((m) => m._id === prev._id);
            if (refreshed) return refreshed;
          }
          const active = list.find((m) => ACTIVE_MISSION_STATUSES.includes(m.status));
          return active || list[0] || null;
        });
      }
    } catch (error) {
      console.error('Failed to fetch volunteer missions:', error.message);
      setFeedback({ type: 'error', message: 'Failed to sync mission assignments.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && user.isApproved) {
      fetchMissions();
    }
  }, [user]);

  // Geolocation Streaming to Server
  useEffect(() => {
    if (!socket || !isOnline || !user || !user.isApproved) return;

    const streamLocation = () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { latitude, longitude } = pos.coords;
            setVolunteerCoords([latitude, longitude]);
            socket.emit('update-location', { latitude, longitude });
          },
          (err) => {
            console.error('Geolocation error in stream:', err.message);
          },
          { enableHighAccuracy: true }
        );
      }
    };

    streamLocation();
    const interval = setInterval(streamLocation, 10000);
    return () => clearInterval(interval);
  }, [socket, isOnline, user]);

  useEffect(() => {
    if (!socket) return;
    const handleNotification = () => {
      fetchMissions();
    };
    socket.on('notification', handleNotification);
    return () => {
      socket.off('notification', handleNotification);
    };
  }, [socket]);

  const handleUpdateStatus = async (status, extraData = {}) => {
    if (!selectedMission) return;
    setActionLoading(true);
    try {
      let payload;
      let headers = {};

      if (extraData.resolutionImage) {
        payload = new FormData();
        payload.append('status', status);
        if (extraData.resolutionReport) {
          payload.append('resolutionReport', extraData.resolutionReport);
        }
        payload.append('resolutionImage', extraData.resolutionImage);
        headers = { 'Content-Type': 'multipart/form-data' };
      } else {
        payload = { status, ...extraData };
      }

      const res = await api.patch(`/emergencies/${selectedMission._id}/status`, payload, { headers });

      if (res.data.status === 'success') {
        const updated = res.data.data.request;
        setResolutionReport('');
        setResolutionImage(null);
        setFeedback({ type: 'success', message: `Mission updated to "${status.replace('_', ' ')}".` });
        await fetchMissions();
        setSelectedMission(status === 'rejected' ? null : updated);
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.response?.data?.message || 'Failed to update mission status'
      });
    } finally {
      setActionLoading(false);
    }
  };

  const requestRejectMission = () => {
    if (!selectedMission) return;
    setConfirmAction({
      title: 'Decline Assigned Mission?',
      description: `Are you sure you want to decline "${selectedMission.title}"? Dispatchers will reassign it to another responder.`,
      confirmLabel: 'Decline Mission',
      execute: async () => {
        await handleUpdateStatus('rejected');
      }
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredMissions = useMemo(() => {
    if (!normalizedQuery) return missions;
    return missions.filter(
      (m) =>
        m.title?.toLowerCase().includes(normalizedQuery) ||
        m.category?.toLowerCase().includes(normalizedQuery) ||
        m.severity?.toLowerCase().includes(normalizedQuery) ||
        m.createdBy?.name?.toLowerCase().includes(normalizedQuery)
    );
  }, [missions, normalizedQuery]);

  const activeMissions = useMemo(
    () => missions.filter((m) => ACTIVE_MISSION_STATUSES.includes(m.status)),
    [missions]
  );
  const awaitingAcceptanceCount = useMemo(
    () => missions.filter((m) => m.status === 'assigned').length,
    [missions]
  );
  const completedMissions = useMemo(
    () => missions.filter((m) => ['completed', 'confirmed'].includes(m.status)),
    [missions]
  );

  // Pending approval guard styled in the unified console aesthetic
  if (user && !user.isApproved) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f8fafc] text-slate-800">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
              <LifeBuoy size={20} strokeWidth={2.3} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-900">The Saviour</p>
              <p className="text-[11px] text-slate-500">Responder Onboarding Console</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>Public Site</span>
              <ExternalLink size={12} />
            </Link>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <LogOut size={13} />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md space-y-5 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <ShieldAlert size={30} />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">Verification Pending</h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Your registration as a first-responder volunteer is currently under review by administrators of The Saviour.
              </p>
            </div>
            <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs">
              <div className="flex justify-between">
                <dt className="font-medium text-slate-500">Name</dt>
                <dd className="font-bold text-slate-900">{user.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="font-medium text-slate-500">Email</dt>
                <dd className="font-semibold text-slate-800">{user.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="font-medium text-slate-500">Approval Status</dt>
                <dd className="font-bold text-amber-700">Pending Admin Review</dd>
              </div>
            </dl>
          </div>
        </main>
      </div>
    );
  }

  const navSections = [
    {
      label: 'FIELD COMMAND',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'live_map', label: 'Live Mission Map', icon: MapIcon }
      ]
    },
    {
      label: 'OPERATIONS',
      items: [
        {
          id: 'missions',
          label: 'My Missions',
          icon: Truck,
          badge: awaitingAcceptanceCount > 0 ? awaitingAcceptanceCount : null
        },
        { id: 'history', label: 'Completed History', icon: History }
      ]
    },
    {
      label: 'ACCOUNT & SYSTEM',
      items: [{ id: 'settings', label: 'Profile & Telemetry', icon: Settings }]
    }
  ];

  const dutyToggleWidget = (
    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2">
      <div>
        <p className="text-[11px] font-bold text-slate-800">Duty Availability</p>
        <p className="text-[10px] text-slate-500">
          {isOnline ? 'Online · GPS active' : 'Offline'}
        </p>
      </div>
      <label className="relative inline-flex cursor-pointer items-center">
        <input
          type="checkbox"
          checked={isOnline}
          onChange={(e) => setIsOnline(e.target.checked)}
          aria-label="Toggle duty availability"
          className="peer sr-only"
        />
        <div className="h-5 w-9 rounded-full bg-slate-300 transition after:absolute after:top-0.5 after:left-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:bg-emerald-700 peer-checked:after:translate-x-4" />
      </label>
    </div>
  );

  const renderMissionMap = (mission, heightClass = 'h-[400px]') => {
    const coords = mission?.location?.coordinates;
    const center =
      coords && coords.length >= 2
        ? [coords[1], coords[0]]
        : volunteerCoords || [13.0827, 80.2707];

    return (
      <div className={`relative overflow-hidden rounded-xl border border-slate-200 ${heightClass}`}>
        <MapContainer center={center} zoom={13} scrollWheelZoom>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapRecenter center={center} />

          {mission && coords && coords.length >= 2 && (
            <Marker position={[coords[1], coords[0]]} icon={userIcon}>
              <Popup>
                <div className="text-xs text-slate-900">
                  <p className="font-bold">Incident: {mission.createdBy?.name || 'Citizen'}</p>
                  <p className="text-[11px]">{mission.title}</p>
                </div>
              </Popup>
            </Marker>
          )}

          {volunteerCoords && (
            <Marker position={volunteerCoords} icon={volunteerIcon}>
              <Popup>
                <div className="text-xs text-slate-900">
                  <p className="font-bold">My Live Location</p>
                </div>
              </Popup>
            </Marker>
          )}

          {mission && coords && coords.length >= 2 && volunteerCoords && (
            <Polyline
              positions={[volunteerCoords, [coords[1], coords[0]]]}
              color="#15803d"
              dashArray="6, 8"
            />
          )}
        </MapContainer>
      </div>
    );
  };

  return (
    <ConsoleShell
      consoleBadge="Responder Field Console"
      roleSubtitle={
        user?.averageRating ? `Volunteer · ★ ${user.averageRating}` : 'Approved Volunteer'
      }
      navSections={navSections}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search assigned missions, categories, reporters..."
      loading={loading}
      onRefresh={fetchMissions}
      onNotificationClick={(notif) => {
        if (notif?.referenceId) {
          const id = typeof notif.referenceId === 'object' ? notif.referenceId._id : notif.referenceId;
          const match = missions.find((m) => m._id === id);
          if (match) setSelectedMission(match);
        }
        setActiveTab('missions');
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
      sidebarWidget={dutyToggleWidget}
      onSocketStatusChange={setSocketConnected}
    >
      {/* TAB 1: DASHBOARD OVERVIEW */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <section className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:flex-row lg:items-center">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                  <ShieldCheck size={13} /> First Responder Command
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar size={13} /> {todayFormatted}
                </span>
              </div>

              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
                  Welcome, {user?.name || 'Responder'}!
                </h1>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  Field Rescue Operations, Live Geolocation Telemetry &amp; Mission Execution Console.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('missions')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
                >
                  <Truck size={14} />
                  <span>{activeMissions.length > 0 ? 'Open Active Mission' : 'My Missions'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsOnline((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Radio size={14} className={isOnline ? 'text-emerald-600' : 'text-slate-400'} />
                  <span>Duty: {isOnline ? 'Online' : 'Offline'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('live_map')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <MapIcon size={14} />
                  <span>Live Map</span>
                </button>
              </div>
            </div>

            <div className="w-full shrink-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:w-80">
              <div className="mb-3 flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    isOnline && socketConnected ? 'bg-emerald-600' : 'bg-amber-500'
                  }`}
                />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Responder Telemetry: {isOnline ? 'On Duty' : 'Off Duty'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Duty Status</span>
                  <span
                    className={`font-semibold ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`}
                  >
                    {isOnline ? 'Online (GPS Active)' : 'Offline'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">GPS Coordinates</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    {volunteerCoords
                      ? `${volunteerCoords[0].toFixed(3)}, ${volunteerCoords[1].toFixed(3)}`
                      : isOnline
                        ? 'Acquiring...'
                        : 'Paused'}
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
                  <span className="text-slate-500">Responder Rating</span>
                  <span className="font-semibold text-emerald-700">
                    {user?.averageRating ? `${user.averageRating} ★` : 'No ratings yet'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 4 KPI Summary Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveTab('missions')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Clipboard size={18} />
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Field Roster
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">{missions.length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Total Assigned Missions</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>View all mission dispatches</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('missions')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Truck size={18} />
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    activeMissions.length > 0
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {activeMissions.length > 0 ? 'In Progress' : 'Standby'}
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">{activeMissions.length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Active Missions</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>Open field execution controls</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('missions')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldAlert size={18} />
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    awaitingAcceptanceCount > 0
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {awaitingAcceptanceCount > 0 ? 'Needs Response' : 'All Accepted'}
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">
                {awaitingAcceptanceCount}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Awaiting Acceptance</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>Respond to new dispatches</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <CheckCircle2 size={18} />
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Resolved
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">
                {completedMissions.length}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Completed Rescues</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>View proof &amp; citizen ratings</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>
          </section>

          {/* Bottom 2-Column Overview */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Current Active Assignment</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Next priority dispatch requiring field action
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('missions')}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Open Controls →
                </button>
              </div>

              {selectedMission ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getSeverityBadge(
                          selectedMission.severity
                        )}`}
                      >
                        {selectedMission.severity}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(
                          selectedMission.status
                        )}`}
                      >
                        {selectedMission.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-slate-900">
                      {selectedMission.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {selectedMission.description}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-[11px] text-slate-600">
                      <span>
                        Citizen: <strong>{selectedMission.createdBy?.name || 'Anonymous'}</strong>
                      </span>
                      <span className="font-mono">{selectedMission.emergencyContact}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('missions')}
                    className="w-full rounded-xl bg-emerald-700 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
                  >
                    Go to Rescue Workflow
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                  <Clipboard size={28} className="mx-auto text-slate-300" />
                  <p className="mt-2 text-xs font-semibold text-slate-700">No Active Missions</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Keep Duty Availability Online to receive incoming dispatches.
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Missions by Category</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Distribution across your assigned response categories
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Mission History →
                </button>
              </div>

              <div className="space-y-4">
                {EMERGENCY_CATEGORIES.map((category) => {
                  const count = missions.filter((m) => m.category === category).length;
                  const pct = missions.length > 0 ? Math.round((count / missions.length) * 100) : 0;

                  return (
                    <div key={category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold capitalize text-slate-700">
                          <span className="h-2 w-2 rounded-full bg-emerald-600" />
                          {category}
                        </span>
                        <span className="font-semibold text-slate-700">
                          {count} missions <span className="font-normal text-slate-400">({pct}%)</span>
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
          </section>
        </div>
      )}

      {/* TAB 2: LIVE MISSION MAP */}
      {activeTab === 'live_map' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Live Mission Navigation Map</h2>
              <p className="text-xs text-slate-500">
                {selectedMission
                  ? `Navigating to: ${selectedMission.title}`
                  : 'Showing your live field responder coordinates'}
              </p>
            </div>
            {isOnline && volunteerCoords && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                <Compass size={13} /> Location Sharing Active
              </span>
            )}
          </div>
          {renderMissionMap(selectedMission, 'h-[540px]')}
        </div>
      )}

      {/* TAB 3: MY MISSIONS (ROSTER + WORKFLOW + MAP) */}
      {activeTab === 'missions' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">My Mission Roster</h2>
              <button
                type="button"
                onClick={fetchMissions}
                aria-label="Refresh mission roster"
                className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {filteredMissions.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No assignments registered yet.
                </p>
              ) : (
                filteredMissions.map((mission) => {
                  const isActive = ACTIVE_MISSION_STATUSES.includes(mission.status);
                  return (
                    <button
                      key={mission._id}
                      type="button"
                      onClick={() => setSelectedMission(mission)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                        selectedMission?._id === mission._id
                          ? 'border-emerald-400 bg-emerald-50/60'
                          : 'border-slate-200 bg-slate-50/40 hover:bg-slate-100/60'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getSeverityBadge(
                              mission.severity
                            )}`}
                          >
                            {mission.severity}
                          </span>
                          <span className="truncate font-bold text-slate-900">{mission.title}</span>
                        </div>
                        <p className="truncate capitalize text-slate-500">
                          {mission.category} · {new Date(mission.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="ml-2 flex shrink-0 flex-col items-end gap-1">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase ${
                            isActive
                              ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                              : 'border-slate-200 bg-slate-100 text-slate-500'
                          }`}
                        >
                          {isActive ? 'Active' : mission.status}
                        </span>
                        <ChevronRight size={14} className="text-slate-400" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            {selectedMission ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 md:flex-row md:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${getSeverityBadge(
                          selectedMission.severity
                        )}`}
                      >
                        {selectedMission.severity}
                      </span>
                      <h2 className="text-lg font-bold text-slate-900">{selectedMission.title}</h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Status:{' '}
                      <span className="font-bold text-slate-800">
                        {getStatusLabel(selectedMission.status)}
                      </span>
                    </p>
                  </div>

                  {isOnline && volunteerCoords && (
                    <div className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">
                      <Compass size={14} />
                      <span>Location Sharing Active</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-4 text-xs md:col-span-1">
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <h3 className="border-b border-slate-200 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Citizen Contact
                      </h3>
                      <p className="text-sm font-bold text-slate-900">
                        {selectedMission.createdBy?.name || 'Anonymous Guest'}
                      </p>
                      <div className="flex items-center gap-1.5 font-mono text-slate-600">
                        <Phone size={12} className="text-slate-400" />
                        <span>{selectedMission.emergencyContact}</span>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <h3 className="border-b border-slate-200 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Situation Details
                      </h3>
                      <p className="leading-relaxed text-slate-600">{selectedMission.description}</p>
                    </div>

                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <h3 className="border-b border-slate-200 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Rescue Workflow
                      </h3>

                      {actionLoading && (
                        <div className="flex justify-center py-2">
                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
                        </div>
                      )}

                      {!actionLoading && selectedMission.status === 'assigned' && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus('accepted')}
                            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 font-bold text-white transition hover:bg-emerald-800"
                          >
                            <Check size={14} /> Accept
                          </button>
                          <button
                            type="button"
                            onClick={requestRejectMission}
                            className="flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2.5 font-bold text-red-600 transition hover:bg-red-100"
                          >
                            <XOctagon size={14} /> Decline
                          </button>
                        </div>
                      )}

                      {!actionLoading && selectedMission.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus('reached')}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 font-bold text-white transition hover:bg-emerald-800"
                        >
                          <Compass size={14} /> Arrived at Location
                        </button>
                      )}

                      {!actionLoading && selectedMission.status === 'reached' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus('in_progress')}
                          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-800 py-2.5 font-bold text-white transition hover:bg-emerald-900"
                        >
                          <LifeBuoy size={14} /> Start Rescue Operations
                        </button>
                      )}

                      {!actionLoading && selectedMission.status === 'in_progress' && (
                        <div className="space-y-3">
                          <div>
                            <label
                              htmlFor="resolution-report-input"
                              className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                            >
                              Resolution Report
                            </label>
                            <textarea
                              id="resolution-report-input"
                              placeholder="Describe actions taken to resolve incident..."
                              value={resolutionReport}
                              onChange={(e) => setResolutionReport(e.target.value)}
                              className="h-20 w-full resize-none rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="resolution-image-input"
                              className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                            >
                              Confirmation Proof (Optional)
                            </label>
                            <input
                              id="resolution-image-input"
                              type="file"
                              accept="image/*"
                              onChange={(e) => setResolutionImage(e.target.files?.[0] || null)}
                              className="w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-200 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-slate-700"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateStatus('completed', { resolutionReport, resolutionImage })
                            }
                            disabled={!resolutionReport.trim()}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 py-2.5 font-bold text-white transition hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400"
                          >
                            <CheckCircle2 size={14} /> Complete Mission
                          </button>
                        </div>
                      )}

                      {['completed', 'confirmed', 'cancelled'].includes(selectedMission.status) && (
                        <div className="rounded-xl border border-slate-200 bg-white p-3 text-center font-semibold uppercase tracking-wide text-slate-500">
                          {selectedMission.status === 'confirmed'
                            ? 'Confirmed & Closed'
                            : selectedMission.status === 'completed'
                              ? 'Awaiting Admin Verification'
                              : 'Cancelled'}
                        </div>
                      )}
                    </div>

                    {selectedMission.resolutionReport && (
                      <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                        <h4 className="flex items-center gap-1.5 font-bold text-emerald-800">
                          <CheckCircle2 size={14} /> Completion Summary
                        </h4>
                        <p className="leading-relaxed text-slate-700">
                          {selectedMission.resolutionReport}
                        </p>
                        {selectedMission.resolutionImage && (
                          <div className="mt-2 overflow-hidden rounded-xl border border-emerald-200">
                            <img
                              src={selectedMission.resolutionImage}
                              alt="Rescue confirmation"
                              className="max-h-44 w-full object-cover"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2">{renderMissionMap(selectedMission, 'h-[420px]')}</div>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
                <Clipboard size={40} className="text-slate-300" />
                <h2 className="mt-3 text-base font-bold text-slate-800">No Mission Selected</h2>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Select a mission from your roster or toggle Duty Availability Online to receive assignments.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: COMPLETED HISTORY */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900">Completed Rescue History</h2>
            <p className="text-xs text-slate-500">
              Archive of missions you have completed, resolution reports, and citizen feedback
            </p>
          </div>

          <div tabIndex={0} role="region" aria-labelledby="vol-history-caption" className="admin-table-wrapper">
            <table className="admin-responsive-table w-full border-collapse text-left text-xs">
              <caption id="vol-history-caption" className="sr-only">
                Completed volunteer missions history
              </caption>
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="p-3">Mission</th>
                  <th className="p-3">Citizen</th>
                  <th className="p-3">Resolution Summary</th>
                  <th className="p-3">Rating</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {completedMissions.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="p-8 text-center text-slate-400">
                      No completed rescue missions yet
                    </td>
                  </tr>
                ) : (
                  completedMissions.map((m) => (
                    <tr key={m._id} className="hover:bg-slate-50/70">
                      <td data-label="Mission" className="p-3">
                        <div className="font-bold text-slate-900">{m.title}</div>
                        <div className="mt-0.5 capitalize text-slate-500">
                          {m.category} · {new Date(m.createdAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td data-label="Citizen" className="p-3 font-medium text-slate-700">
                        {m.createdBy?.name || 'Anonymous'}
                      </td>
                      <td data-label="Resolution" className="max-w-xs p-3 text-slate-600">
                        {m.resolutionReport || 'No report submitted'}
                      </td>
                      <td data-label="Rating" className="p-3">
                        {m.rating ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                            <Star size={11} className="fill-current" /> {m.rating}/5
                          </span>
                        ) : (
                          <span className="text-slate-400">Not rated</span>
                        )}
                      </td>
                      <td data-label="Status" className="p-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(
                            m.status
                          )}`}
                        >
                          {m.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PROFILE & TELEMETRY */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Responder Profile</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Verified first-responder account details
            </p>
            <dl className="mt-5 space-y-3 text-xs">
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Name</dt>
                <dd className="font-bold text-slate-900">{user?.name}</dd>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Email</dt>
                <dd className="font-semibold text-slate-800">{user?.email}</dd>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Mobile</dt>
                <dd className="font-mono font-semibold text-slate-800">{user?.mobile}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Field Telemetry &amp; Sync</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Live GPS streaming and Socket.IO transport status
            </p>
            <dl className="mt-5 space-y-3 text-xs">
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Duty Availability</dt>
                <dd className={`font-bold ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {isOnline ? 'Online' : 'Offline'}
                </dd>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Real-Time Socket</dt>
                <dd
                  className={`font-semibold ${
                    socketConnected ? 'text-emerald-700' : 'text-amber-600'
                  }`}
                >
                  {socketConnected ? 'Connected (WebSocket)' : 'Reconnecting'}
                </dd>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Unread Notifications</dt>
                <dd className="font-semibold text-slate-900">{unreadCount}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      <ConfirmActionDialog
        actionState={confirmAction}
        onConfirm={async () => {
          if (confirmAction?.execute) {
            await confirmAction.execute();
          }
        }}
        onClose={() => setConfirmAction(null)}
      />
    </ConsoleShell>
  );
};

export default VolunteerDashboard;

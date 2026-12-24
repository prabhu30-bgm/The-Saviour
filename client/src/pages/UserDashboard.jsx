import React, { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import ConsoleShell from '../components/ConsoleShell';
import { ConfirmActionDialog } from '../components/admin/AdminDialogs';
import {
  EMERGENCY_CATEGORIES,
  ACTIVE_MISSION_STATUSES,
  getSeverityBadge,
  getStatusBadge
} from '../utils/badgeStyles';
import { MapContainer, TileLayer, Marker, Popup, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import {
  LayoutDashboard,
  ShieldAlert,
  Map as MapIcon,
  ListChecks,
  Settings,
  MapPin,
  Phone,
  RefreshCw,
  X,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Compass,
  Star,
  Calendar,
  ShieldCheck,
  ArrowRight,
  Plus,
  HeartHandshake
} from 'lucide-react';

const DefaultIcon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34]
});
L.Marker.prototype.options.icon = DefaultIcon;

const volunteerIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34]
});

const MapClickHandler = ({ setPosition }) => {
  useMapEvents({
    click(e) {
      setPosition([e.latlng.lat, e.latlng.lng]);
    }
  });
  return null;
};

const MapCenterController = ({ center }) => {
  const map = useMapEvents({});
  useEffect(() => {
    if (center) {
      map.setView(center, 14);
    }
  }, [center, map]);
  return null;
};

const UserDashboard = () => {
  const { user } = useAuth();
  const { socket, unreadCount } = useSocket();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [requests, setRequests] = useState([]);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [mapPin, setMapPin] = useState([13.0827, 80.2707]);
  const [volunteerLocation, setVolunteerLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [socketConnected, setSocketConnected] = useState(Boolean(socket?.connected));

  // Rating states
  const [hoverRating, setHoverRating] = useState(0);
  const [selectedRating, setSelectedRating] = useState(0);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors }
  } = useForm({
    defaultValues: {
      title: '',
      description: '',
      category: 'medical',
      severity: 'medium',
      latitude: '',
      longitude: '',
      emergencyContact: ''
    }
  });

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

  const selectAndSyncRequest = (req) => {
    setSelectedRequest(req);
    if (req?.location?.coordinates?.length >= 2) {
      setMapPin([req.location.coordinates[1], req.location.coordinates[0]]);
    }
    if (req?.assignedVolunteer?.location?.coordinates?.length >= 2) {
      const volCoords = req.assignedVolunteer.location.coordinates;
      setVolunteerLocation([volCoords[1], volCoords[0]]);
    } else {
      setVolunteerLocation(null);
    }
  };

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await api.get('/emergencies');
      if (res.data.status === 'success') {
        const list = res.data.data.requests;
        setRequests(list);

        setSelectedRequest((prev) => {
          if (prev) {
            const fresh = list.find((r) => r._id === prev._id);
            if (fresh) {
              if (fresh.assignedVolunteer?.location?.coordinates?.length >= 2) {
                const coords = fresh.assignedVolunteer.location.coordinates;
                setVolunteerLocation([coords[1], coords[0]]);
              }
              return fresh;
            }
          }
          return list[0] || null;
        });
      }
    } catch (error) {
      console.error('Failed to retrieve emergency requests:', error.message);
      setFeedback({ type: 'error', message: 'Failed to load your emergency reports.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  useEffect(() => {
    if (!socket) return;

    const handleNotification = () => {
      fetchRequests();
    };

    const handleVolLocation = (data) => {
      if (
        selectedRequest?.assignedVolunteer &&
        selectedRequest.assignedVolunteer._id === data.volunteerId
      ) {
        setVolunteerLocation([data.coordinates[1], data.coordinates[0]]);
      }
    };

    socket.on('notification', handleNotification);
    socket.on('volunteer-location-updated', handleVolLocation);

    return () => {
      socket.off('notification', handleNotification);
      socket.off('volunteer-location-updated', handleVolLocation);
    };
  }, [socket, selectedRequest]);

  useEffect(() => {
    setValue('latitude', mapPin[0].toFixed(6));
    setValue('longitude', mapPin[1].toFixed(6));
  }, [mapPin, setValue]);

  const handleUseCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setMapPin([pos.coords.latitude, pos.coords.longitude]);
          setFeedback({ type: 'success', message: 'GPS coordinates locked to your position.' });
        },
        (err) => {
          console.error(err);
          setFeedback({
            type: 'error',
            message: 'Could not acquire your current location. Click on the map to drop a pin.'
          });
        }
      );
    } else {
      setFeedback({ type: 'error', message: 'Geolocation is not supported by your browser.' });
    }
  };

  const onSubmit = async (data) => {
    setErrorMsg('');
    setActionLoading(true);

    const formData = new FormData();
    formData.append('title', data.title);
    formData.append('description', data.description);
    formData.append('category', data.category);
    formData.append('severity', data.severity);
    formData.append('latitude', data.latitude);
    formData.append('longitude', data.longitude);
    formData.append('emergencyContact', data.emergencyContact);

    if (data.image && data.image[0]) {
      formData.append('image', data.image[0]);
    }

    try {
      const res = await api.post('/emergencies', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (res.data.status === 'success') {
        const created = res.data.data.request;
        reset({
          title: '',
          description: '',
          category: 'medical',
          severity: 'medium',
          latitude: mapPin[0].toFixed(6),
          longitude: mapPin[1].toFixed(6),
          emergencyContact: ''
        });
        setFeedback({ type: 'success', message: 'Emergency alert submitted to command dispatch.' });
        await fetchRequests();
        if (created) selectAndSyncRequest(created);
        setActiveTab('requests');
      }
    } catch (error) {
      setErrorMsg(error.response?.data?.message || 'Failed to raise request. Please check inputs.');
    } finally {
      setActionLoading(false);
    }
  };

  const requestCancelEmergency = (id, title) => {
    setConfirmAction({
      title: 'Cancel Emergency Request?',
      description: `Are you sure you want to cancel "${title}"? Assigned responders will be stood down.`,
      confirmLabel: 'Cancel Request',
      execute: async () => {
        setActionLoading(true);
        try {
          const res = await api.post(`/emergencies/${id}/cancel`);
          if (res.data.status === 'success') {
            setFeedback({ type: 'success', message: 'Emergency request cancelled.' });
            await fetchRequests();
            if (selectedRequest?._id === id) {
              selectAndSyncRequest(res.data.data.request);
            }
          }
        } catch (error) {
          setFeedback({
            type: 'error',
            message: error.response?.data?.message || 'Failed to cancel request'
          });
        } finally {
          setActionLoading(false);
        }
      }
    });
  };

  const handleRateVolunteer = async (requestId, ratingValue) => {
    try {
      const res = await api.patch(`/emergencies/${requestId}/rate`, { rating: ratingValue });
      if (res.data.status === 'success') {
        setSelectedRating(0);
        setHoverRating(0);
        setFeedback({ type: 'success', message: 'Thank you! Your responder rating was submitted.' });
        fetchRequests();
      }
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.response?.data?.message || 'Failed to submit rating'
      });
    }
  };

  const openRequestsCount = useMemo(
    () => requests.filter((r) => ['pending', ...ACTIVE_MISSION_STATUSES].includes(r.status)).length,
    [requests]
  );
  const assignedCount = useMemo(
    () => requests.filter((r) => Boolean(r.assignedVolunteer)).length,
    [requests]
  );
  const resolvedCount = useMemo(
    () => requests.filter((r) => ['completed', 'confirmed'].includes(r.status)).length,
    [requests]
  );
  const unratedCount = useMemo(
    () =>
      requests.filter((r) => ['completed', 'confirmed'].includes(r.status) && !r.rating).length,
    [requests]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredRequests = useMemo(() => {
    if (!normalizedQuery) return requests;
    return requests.filter(
      (r) =>
        r.title?.toLowerCase().includes(normalizedQuery) ||
        r.category?.toLowerCase().includes(normalizedQuery) ||
        r.severity?.toLowerCase().includes(normalizedQuery) ||
        r.status?.toLowerCase().includes(normalizedQuery)
    );
  }, [requests, normalizedQuery]);

  const activeRequestPreview = useMemo(
    () =>
      requests.find((r) => ['pending', ...ACTIVE_MISSION_STATUSES].includes(r.status)) ||
      requests[0] ||
      null,
    [requests]
  );

  const navSections = [
    {
      label: 'CITIZEN RELIEF',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'report', label: 'Report Emergency', icon: ShieldAlert },
        { id: 'live_map', label: 'Live Tracking Map', icon: MapIcon }
      ]
    },
    {
      label: 'MY REQUESTS',
      items: [
        {
          id: 'requests',
          label: 'My Emergency Feed',
          icon: ListChecks,
          badge: openRequestsCount > 0 ? openRequestsCount : null
        }
      ]
    },
    {
      label: 'ACCOUNT & SYSTEM',
      items: [{ id: 'settings', label: 'Profile & Telemetry', icon: Settings }]
    }
  ];

  const renderTrackingMap = (requestObj, heightClass = 'h-[400px]') => {
    const center =
      requestObj?.location?.coordinates?.length >= 2
        ? [requestObj.location.coordinates[1], requestObj.location.coordinates[0]]
        : mapPin;

    return (
      <div className={`relative overflow-hidden rounded-xl border border-slate-200 ${heightClass}`}>
        <MapContainer center={center} zoom={14} scrollWheelZoom>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <Marker position={center}>
            <Popup>
              <div className="text-xs text-slate-900">
                <p className="font-bold">Incident Point</p>
                <p className="text-[11px]">{requestObj?.title || 'Selected Location'}</p>
              </div>
            </Popup>
          </Marker>

          {volunteerLocation && requestObj?.assignedVolunteer && (
            <Marker position={volunteerLocation} icon={volunteerIcon}>
              <Popup>
                <div className="text-xs text-slate-900">
                  <p className="font-bold">Responder: {requestObj.assignedVolunteer.name}</p>
                </div>
              </Popup>
            </Marker>
          )}

          <MapCenterController center={center} />
        </MapContainer>
      </div>
    );
  };

  return (
    <ConsoleShell
      consoleBadge="Citizen Relief Console"
      roleSubtitle="Verified Citizen"
      navSections={navSections}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search your emergency reports, status, category..."
      loading={loading}
      onRefresh={fetchRequests}
      onNotificationClick={(notif) => {
        if (notif?.referenceId) {
          const id = typeof notif.referenceId === 'object' ? notif.referenceId._id : notif.referenceId;
          const match = requests.find((r) => r._id === id);
          if (match) selectAndSyncRequest(match);
        }
        setActiveTab('requests');
      }}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
      onSocketStatusChange={setSocketConnected}
    >
      {/* TAB 1: DASHBOARD OVERVIEW */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <section className="flex flex-col justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:flex-row lg:items-center">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                  <ShieldCheck size={13} /> Citizen Relief Portal
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar size={13} /> {todayFormatted}
                </span>
              </div>

              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
                  Welcome, {user?.name || 'Citizen'}!
                </h1>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  Emergency Reporting, Real-Time Responder Tracking &amp; Rescue Status Console.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('report')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
                >
                  <Plus size={14} />
                  <span>Report Emergency</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('live_map')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <MapIcon size={14} />
                  <span>Track Live Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <ListChecks size={14} />
                  <span>My Requests</span>
                </button>
              </div>
            </div>

            <div className="w-full shrink-0 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 lg:w-80">
              <div className="mb-3 flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${
                    socketConnected ? 'bg-emerald-600' : 'bg-amber-500'
                  }`}
                />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Dispatch Status: {socketConnected ? 'Optimal' : 'Syncing'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Response Network</span>
                  <span className="font-semibold text-emerald-700">Online 24/7</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Live Tracking</span>
                  <span
                    className={`font-semibold ${
                      socketConnected ? 'text-emerald-700' : 'text-amber-600'
                    }`}
                  >
                    {socketConnected ? 'Active (WebSocket)' : 'Reconnecting'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Open Alerts</span>
                  <span className="font-semibold text-slate-800">
                    {openRequestsCount > 0 ? `${openRequestsCount} Active` : 'None Open'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Assigned Responder</span>
                  <span className="truncate font-semibold text-emerald-700">
                    {activeRequestPreview?.assignedVolunteer?.name || 'Standby'}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 4 KPI Summary Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ListChecks size={18} />
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  All Reports
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">{requests.length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Total Requests Raised</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>View incident feed</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ShieldAlert size={18} />
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    openRequestsCount > 0
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {openRequestsCount > 0 ? 'Live Dispatch' : 'Idle'}
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">{openRequestsCount}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Active / In Progress</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>Track responder progress</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('live_map')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Compass size={18} />
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {assignedCount > 0 ? 'En Route' : 'Standby'}
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">{assignedCount}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Assigned Responders</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>Open live GPS map</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <HeartHandshake size={18} />
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    unratedCount > 0
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {unratedCount > 0 ? `${unratedCount} Unrated` : 'Completed'}
                </span>
              </div>
              <p className="mt-4 text-3xl font-extrabold text-slate-900">{resolvedCount}</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">Resolved &amp; Confirmed</p>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
                <span>{unratedCount > 0 ? 'Rate responder rescue' : 'View rescue summaries'}</span>
                <ArrowRight size={13} className="transition group-hover:translate-x-0.5" />
              </div>
            </button>
          </section>

          {/* Bottom 2-Column Overview */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Your Requests by Category</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Distribution of emergency reports raised from your account
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('report')}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  + New Alert →
                </button>
              </div>

              <div className="space-y-4">
                {EMERGENCY_CATEGORIES.map((category) => {
                  const count = requests.filter((r) => r.category === category).length;
                  const pct = requests.length > 0 ? Math.round((count / requests.length) * 100) : 0;

                  return (
                    <div key={category} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 font-semibold capitalize text-slate-700">
                          <span className="h-2 w-2 rounded-full bg-emerald-600" />
                          {category}
                        </span>
                        <span className="font-semibold text-slate-700">
                          {count} reports <span className="font-normal text-slate-400">({pct}%)</span>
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

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="mb-5 flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Recent Requests &amp; Status</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Live progress of your latest emergency alerts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  View All →
                </button>
              </div>

              <div className="space-y-2.5">
                {requests.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                    <ShieldAlert size={28} className="mx-auto text-slate-300" />
                    <p className="mt-2 text-xs font-semibold text-slate-700">No Reports Raised Yet</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Use Report Emergency to alert nearby coordinators immediately.
                    </p>
                  </div>
                ) : (
                  requests.slice(0, 3).map((req) => (
                    <div
                      key={req._id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-slate-900">{req.title}</p>
                        <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getSeverityBadge(
                              req.severity
                            )}`}
                          >
                            {req.severity}
                          </span>
                          <span className="capitalize">{req.status.replace('_', ' ')}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          selectAndSyncRequest(req);
                          setActiveTab('requests');
                        }}
                        className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Track
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: REPORT EMERGENCY (FORM + PIN DROP MAP) */}
      {activeTab === 'report' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-1">
            <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-slate-900">
              <ShieldAlert size={18} className="text-red-500" />
              <span>Report Emergency</span>
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Tap the map or use GPS to bind hazard coordinates automatically.
            </p>

            {errorMsg && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5 text-xs">
              <div>
                <label
                  htmlFor="req-title"
                  className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                >
                  Title / Hazard
                </label>
                <input
                  id="req-title"
                  type="text"
                  placeholder="e.g. Flood blocking main road"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  {...register('title', { required: 'Title is required' })}
                />
                {errors.title && <p className="mt-1 text-red-600">{errors.title.message}</p>}
              </div>

              <div>
                <label
                  htmlFor="req-desc"
                  className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                >
                  Description
                </label>
                <textarea
                  id="req-desc"
                  placeholder="Provide brief details on the situation..."
                  className="h-20 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                  {...register('description', { required: 'Description is required' })}
                />
                {errors.description && (
                  <p className="mt-1 text-red-600">{errors.description.message}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="req-category"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Category
                  </label>
                  <select
                    id="req-category"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    {...register('category')}
                  >
                    <option value="medical">Medical Help</option>
                    <option value="fire">Fire Incident</option>
                    <option value="flood">Flood Danger</option>
                    <option value="earthquake">Earthquake Help</option>
                    <option value="accident">Road Accident</option>
                    <option value="other">Other Hazards</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="req-severity"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Severity
                  </label>
                  <select
                    id="req-severity"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    {...register('severity')}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="req-lat"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Latitude
                  </label>
                  <input
                    id="req-lat"
                    type="text"
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-slate-500 focus:outline-none"
                    {...register('latitude', { required: true })}
                  />
                </div>
                <div>
                  <label
                    htmlFor="req-lng"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Longitude
                  </label>
                  <input
                    id="req-lng"
                    type="text"
                    readOnly
                    className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-slate-500 focus:outline-none"
                    {...register('longitude', { required: true })}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 font-bold text-slate-700 transition hover:bg-slate-100"
              >
                <Compass size={14} className="text-emerald-700" />
                <span>Locate Current Position</span>
              </button>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="req-contact"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Emergency Contact
                  </label>
                  <input
                    id="req-contact"
                    type="text"
                    placeholder="10-digit mobile"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-slate-800 focus:border-emerald-600 focus:bg-white focus:outline-none"
                    {...register('emergencyContact', {
                      required: 'Mobile is required',
                      pattern: { value: /^\d{10}$/, message: '10 digits required' }
                    })}
                  />
                  {errors.emergencyContact && (
                    <p className="mt-1 text-red-600">{errors.emergencyContact.message}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="req-image"
                    className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Photo (Optional)
                  </label>
                  <input
                    id="req-image"
                    type="file"
                    accept="image/*"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-1.5 text-slate-500"
                    {...register('image')}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={actionLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-xs font-extrabold tracking-wide text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
              >
                {actionLoading ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <span>Raise Emergency Request</span>
                )}
              </button>
            </form>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <MapPin size={18} className="text-emerald-700" />
                <span>Incident Marker Pin Drop</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Click anywhere on the map to pin exact hazard coordinates. Latitude and longitude sync automatically with your report.
              </p>
            </div>

            <div className="relative mt-4 h-[480px] overflow-hidden rounded-xl border border-slate-200">
              <MapContainer center={mapPin} zoom={12} scrollWheelZoom>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <Marker position={mapPin}>
                  <Popup>
                    <div className="text-xs text-slate-900">Selected Incident Coordinates</div>
                  </Popup>
                </Marker>
                <MapClickHandler setPosition={setMapPin} />
                <MapCenterController center={mapPin} />
              </MapContainer>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE TRACKING MAP */}
      {activeTab === 'live_map' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Live Responder Tracking Map</h2>
              <p className="text-xs text-slate-500">
                {selectedRequest
                  ? `Tracking: ${selectedRequest.title} (${selectedRequest.status.replace('_', ' ')})`
                  : 'Showing your pinned emergency coordinates'}
              </p>
            </div>
            {selectedRequest?.assignedVolunteer && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Responder: {selectedRequest.assignedVolunteer.name}
              </span>
            )}
          </div>
          {renderTrackingMap(selectedRequest, 'h-[540px]')}
        </div>
      )}

      {/* TAB 4: MY EMERGENCY FEED & LIVE TRACKER */}
      {activeTab === 'requests' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-1">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Incident Feed</h2>
              <button
                type="button"
                onClick={fetchRequests}
                aria-label="Refresh incident feed"
                className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>

            <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {filteredRequests.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">No reports raised yet</p>
              ) : (
                filteredRequests.map((req) => (
                  <button
                    key={req._id}
                    type="button"
                    onClick={() => selectAndSyncRequest(req)}
                    className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                      selectedRequest?._id === req._id
                        ? 'border-emerald-400 bg-emerald-50/60'
                        : 'border-slate-200 bg-slate-50/40 hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getSeverityBadge(
                            req.severity
                          )}`}
                        >
                          {req.severity}
                        </span>
                        <span className="truncate font-bold text-slate-900">{req.title}</span>
                      </div>
                      <p className="truncate capitalize text-slate-500">
                        {req.category} · {new Date(req.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="ml-2 flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(
                          req.status
                        )}`}
                      >
                        {req.status.replace('_', ' ')}
                      </span>
                      <ChevronRight size={14} className="text-slate-400" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-2">
            {selectedRequest ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${getSeverityBadge(
                          selectedRequest.severity
                        )}`}
                      >
                        {selectedRequest.severity}
                      </span>
                      <h2 className="text-lg font-bold text-slate-900">{selectedRequest.title}</h2>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Reported on: {new Date(selectedRequest.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {!['completed', 'confirmed', 'cancelled', 'rejected'].includes(
                    selectedRequest.status
                  ) && (
                    <button
                      type="button"
                      onClick={() =>
                        requestCancelEmergency(selectedRequest._id, selectedRequest.title)
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-100"
                    >
                      <X size={14} /> Cancel Request
                    </button>
                  )}
                </div>

                {/* Status Tracker Progress Bar */}
                <div className="mb-6 grid grid-cols-5 gap-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {[
                    { step: 'pending', label: 'Alerted' },
                    { step: 'assigned', label: 'Dispatched' },
                    { step: 'accepted', label: 'Accepted' },
                    { step: 'reached', label: 'Arrived' },
                    { step: 'completed', label: 'Resolved' }
                  ].map((item) => {
                    const statusOrder = [
                      'pending',
                      'assigned',
                      'accepted',
                      'reached',
                      'in_progress',
                      'completed',
                      'confirmed'
                    ];
                    const currentIdx = statusOrder.indexOf(selectedRequest.status);
                    const stepIdx = statusOrder.indexOf(item.step);
                    const isCompleted =
                      currentIdx >= stepIdx &&
                      !['cancelled', 'rejected'].includes(selectedRequest.status);
                    const isCurrent = selectedRequest.status === item.step;

                    return (
                      <div key={item.step} className="flex flex-col items-center">
                        <div
                          className={`mb-1.5 h-2 w-full rounded-full ${
                            isCompleted
                              ? 'bg-emerald-700'
                              : isCurrent
                                ? 'bg-emerald-500 animate-pulse'
                                : 'bg-slate-200'
                          }`}
                        />
                        <span
                          className={
                            isCompleted
                              ? 'font-extrabold text-emerald-800'
                              : isCurrent
                                ? 'font-extrabold text-emerald-700'
                                : 'text-slate-400'
                          }
                        >
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="space-y-4 text-xs md:col-span-1">
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <h3 className="border-b border-slate-200 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Description
                      </h3>
                      <p className="leading-relaxed text-slate-600">
                        {selectedRequest.description}
                      </p>
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <h3 className="border-b border-slate-200 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Emergency Contact
                      </h3>
                      <div className="flex items-center gap-2 font-mono font-medium text-slate-700">
                        <Phone size={13} className="text-slate-400" />
                        <span>{selectedRequest.emergencyContact}</span>
                      </div>
                    </div>

                    {selectedRequest.assignedVolunteer ? (
                      <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                        <h3 className="flex items-center gap-1.5 border-b border-emerald-200 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                          <span className="h-2 w-2 rounded-full bg-emerald-600" />
                          <span>Assigned Responder</span>
                        </h3>
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {selectedRequest.assignedVolunteer.name}
                          </p>
                          <p className="mt-0.5 font-mono text-slate-600">
                            {selectedRequest.assignedVolunteer.mobile}
                          </p>
                        </div>
                        <p className="text-[11px] font-semibold text-emerald-700">
                          {selectedRequest.assignedVolunteer.isOnline
                            ? 'Online · Live location active'
                            : 'Offline'}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
                        <AlertTriangle size={22} className="mb-1.5 text-amber-500" />
                        <p className="font-bold text-slate-800">Waiting for Dispatch</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Command dispatchers are assigning a responder shortly.
                        </p>
                      </div>
                    )}

                    {['completed', 'confirmed'].includes(selectedRequest.status) && (
                      <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                        <h4 className="flex items-center gap-1.5 font-bold text-emerald-800">
                          <CheckCircle2 size={14} /> Resolution Summary
                        </h4>
                        <p className="leading-relaxed text-slate-700">
                          {selectedRequest.resolutionReport ||
                            'Rescue operation completed successfully.'}
                        </p>
                        {selectedRequest.resolutionImage && (
                          <div className="overflow-hidden rounded-xl border border-emerald-200">
                            <img
                              src={selectedRequest.resolutionImage}
                              alt="Rescue confirmation"
                              className="max-h-44 w-full object-cover"
                            />
                          </div>
                        )}

                        {selectedRequest.rating ? (
                          <div className="mt-2 flex items-center gap-2 border-t border-emerald-200 pt-2.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              Your Rating:
                            </span>
                            <div className="flex text-amber-500">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  size={14}
                                  className={
                                    star <= selectedRequest.rating ? 'fill-current' : 'text-slate-300'
                                  }
                                />
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="mt-2 space-y-2 border-t border-emerald-200 pt-2.5">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                              Rate Responder&apos;s Rescue Work
                            </p>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex gap-1">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <button
                                    key={star}
                                    type="button"
                                    aria-label={`Rate ${star} stars`}
                                    onClick={() => setSelectedRating(star)}
                                    onMouseEnter={() => setHoverRating(star)}
                                    onMouseLeave={() => setHoverRating(0)}
                                    className="p-0.5"
                                  >
                                    <Star
                                      size={18}
                                      className={
                                        star <= (hoverRating || selectedRating)
                                          ? 'fill-current text-amber-500'
                                          : 'text-slate-300 hover:text-amber-400'
                                      }
                                    />
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRateVolunteer(selectedRequest._id, selectedRating)
                                }
                                disabled={selectedRating === 0}
                                className="rounded-xl bg-emerald-700 px-3 py-1.5 text-[10px] font-bold uppercase text-white transition hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-400"
                              >
                                Submit
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="md:col-span-2">{renderTrackingMap(selectedRequest, 'h-[420px]')}</div>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
                <ListChecks size={40} className="text-slate-300" />
                <h2 className="mt-3 text-base font-bold text-slate-800">No Request Selected</h2>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Select an alert from your feed or raise a new emergency request.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PROFILE & TELEMETRY */}
      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Citizen Profile</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Account identity used for emergency reporting and contact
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
            <h2 className="text-base font-bold text-slate-900">Tracking Telemetry &amp; Sync</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Real-time Socket.IO notification and responder tracking diagnostics
            </p>
            <dl className="mt-5 space-y-3 text-xs">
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
                <dt className="font-medium text-slate-500">Unread Alerts</dt>
                <dd className="font-semibold text-slate-900">{unreadCount}</dd>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3">
                <dt className="font-medium text-slate-500">Total Reports</dt>
                <dd className="font-semibold text-slate-900">{requests.length}</dd>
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

export default UserDashboard;

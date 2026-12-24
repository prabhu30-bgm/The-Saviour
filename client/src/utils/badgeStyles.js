export const EMERGENCY_CATEGORIES = ['medical', 'fire', 'flood', 'earthquake', 'accident', 'other'];
export const SEVERITY_LEVELS = ['critical', 'high', 'medium', 'low'];
export const ACTIVE_MISSION_STATUSES = ['assigned', 'accepted', 'reached', 'in_progress'];

export const getInitials = (name = 'User') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'US';

export const getSeverityBadge = (severity) => {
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

export const getStatusBadge = (status) => {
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

export const getNotifIconColor = (type) => {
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

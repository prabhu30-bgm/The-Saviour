import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { MapPin, Radio, Navigation } from 'lucide-react';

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

const AdminOperationsMap = ({ incidents, volunteers, volunteerLocations, onInspectIncident }) => {
  const locatedVolunteersCount = Object.keys(volunteerLocations).length;
  const activeRouteCount = incidents.filter(
    (inc) => inc.assignedVolunteer && volunteerLocations[inc.assignedVolunteer._id]
  ).length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Active Disaster Mapping Grid</h2>
            <p className="text-xs text-slate-500">
              Real-time incident pins, field responder positions, and active dispatch corridors
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-red-700">
              <MapPin size={12} /> {incidents.length} Incidents
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-700">
              <Radio size={12} /> {locatedVolunteersCount} Located Responders
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              <Navigation size={12} /> {activeRouteCount} Active Routes
            </span>
          </div>
        </div>

        <div className="relative h-[540px] overflow-hidden rounded-xl border border-slate-200">
          <MapContainer center={[13.0827, 80.2707]} zoom={12} scrollWheelZoom>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {incidents.map((inc) => {
              const coords = inc.location?.coordinates;
              if (!coords || coords.length < 2) return null;
              return (
                <Marker key={inc._id} position={[coords[1], coords[0]]} icon={userIcon}>
                  <Popup>
                    <div className="space-y-1 text-xs text-slate-900">
                      <p className="border-b border-slate-100 pb-1 font-bold">{inc.title}</p>
                      <p><strong>Category:</strong> <span className="capitalize">{inc.category}</span></p>
                      <p><strong>Severity:</strong> <span className="capitalize">{inc.severity}</span></p>
                      <p><strong>Status:</strong> <span className="capitalize">{inc.status.replace('_', ' ')}</span></p>
                      {inc.assignedVolunteer && (
                        <p className="font-semibold text-emerald-700">
                          <strong>Assigned:</strong> {inc.assignedVolunteer.name}
                        </p>
                      )}
                      {onInspectIncident && (
                        <button
                          type="button"
                          onClick={() => onInspectIncident(inc._id)}
                          className="mt-1.5 w-full rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          Open in Queue
                        </button>
                      )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}

            {volunteers.map((vol) => {
              const loc = volunteerLocations[vol._id];
              if (!loc) return null;
              return (
                <Marker key={vol._id} position={loc} icon={volunteerIcon}>
                  <Popup>
                    <div className="space-y-1 text-xs text-slate-900">
                      <p className="border-b border-slate-100 pb-1 font-bold">{vol.name}</p>
                      <p><strong>Status:</strong> {vol.isOnline ? 'Online — Active Duty' : 'Offline'}</p>
                      <p><strong>Mobile:</strong> {vol.mobile}</p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}

            {incidents.map((inc) => {
              const incidentCoords = inc.location?.coordinates;
              if (!incidentCoords || !inc.assignedVolunteer) return null;
              const volLoc = volunteerLocations[inc.assignedVolunteer._id];
              if (!volLoc) return null;

              return (
                <Polyline
                  key={`route-${inc._id}`}
                  positions={[volLoc, [incidentCoords[1], incidentCoords[0]]]}
                  color="#15803d"
                  dashArray="6, 8"
                />
              );
            })}
          </MapContainer>
        </div>
      </div>
    </div>
  );
};

export default AdminOperationsMap;

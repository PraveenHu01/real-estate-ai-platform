import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { AlertCircle, Bed, Camera, Loader2, MapPin, Maximize2 } from 'lucide-react';
import api from '../services/api';

// Leaflet's CSS is loaded once in index.html, and .leaflet-container is sized
// in index.css — same as FacilityDistanceMap, nothing extra to import here.

// First paint only; FitToPins re-frames the map as soon as pins arrive.
const INITIAL_CENTER = [23.2333, 77.4343];

/** Compact enough to sit inside a map pin: ₹62L, ₹1.2Cr. */
function pinLabel(lakhs) {
  if (!Number.isFinite(lakhs) || lakhs <= 0) return '—';
  return lakhs >= 100 ? `₹${(lakhs / 100).toFixed(1)}Cr` : `₹${Math.round(lakhs)}L`;
}

/** The fuller form used in the popup, matching PropertyCard's wording. */
function fullPrice(lakhs) {
  return lakhs >= 100 ? `₹${(lakhs / 100).toFixed(2)} Cr` : `₹${lakhs} Lakhs`;
}

/**
 * A price-labelled pin.
 *
 * Only the formatted price is interpolated into this HTML, and it comes from a
 * Number the API has already coerced. Listing text — title, location — is never
 * put in here: divIcon html is raw innerHTML, so it is left to the popup, which
 * React renders and escapes.
 */
function priceIcon(lakhs) {
  const label = pinLabel(lakhs);
  return L.divIcon({
    className: 'property-price-pin',
    html: `<div style="
      background: linear-gradient(135deg, #d4af37, #996515); color:#000; font-size:11px; font-weight:800;
      padding:3px 8px; border-radius:9999px; border:2px solid #ffffff;
      box-shadow:0 2px 8px rgba(0,0,0,.6); white-space:nowrap;
    ">${label}</div>`,
    iconSize: [54, 22],
    iconAnchor: [27, 11],
  });
}

/**
 * Frames the map on whatever came back.
 *
 * MapContainer only reads `center`/`zoom` on mount, so re-centring after a
 * filter change has to go through the map instance. Without this, filtering to
 * a city the initial view does not cover leaves the user staring at an empty
 * map that looks broken rather than filtered.
 */
function FitToPins({ pins }) {
  const map = useMap();

  useEffect(() => {
    if (!pins.length) return;
    map.fitBounds(
      L.latLngBounds(pins.map((p) => [p.lat, p.lng])),
      // maxZoom stops a single result from zooming to street level, where there
      // is no context around the pin.
      { padding: [40, 40], maxZoom: 15 },
    );
  }, [pins, map]);

  return null;
}

/**
 * Map view for the listings search. Takes the page's existing filter state and
 * plots every match, rather than the page of results the list view shows.
 */
export default function PropertyMapSearch({ filters }) {
  const [pins, setPins] = useState([]);
  const [capped, setCapped] = useState(false);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const { search, city, bedrooms, furnished, maxPrice } = filters;

  useEffect(() => {
    // Filters can change faster than the requests resolve; without this guard a
    // slow earlier response could land last and repaint the map with pins for
    // filters the user has already moved off.
    let ignore = false;

    setStatus('loading');
    api.get('/properties/map', { params: { search, city, bedrooms, furnished, maxPrice } })
      .then((res) => {
        if (ignore) return;
        setPins(res.data.pins || []);
        setCapped(!!res.data.capped);
        setStatus('ready');
        setError('');
      })
      .catch((err) => {
        if (ignore) return;
        setStatus('error');
        setError(err.response?.data?.message || 'Could not load the map. Please try again.');
      });

    return () => { ignore = true; };
  }, [search, city, bedrooms, furnished, maxPrice]);

  if (status === 'error') {
    return (
      <div className="glass-card rounded-2xl p-12 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
        <h3 className="text-lg font-bold text-white">Could Not Load Map</h3>
        <p className="text-xs text-slate-400">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-slate-400 flex items-center space-x-1.5">
          <MapPin className="w-3.5 h-3.5 text-blue-400" />
          {status === 'loading' ? (
            <span>Loading pins...</span>
          ) : (
            <span>
              <strong className="text-white">{pins.length}</strong> mapped listing{pins.length === 1 ? '' : 's'} · click a pin for details
            </span>
          )}
        </p>
        {/* Says so when the result was clipped, rather than drawing part of it
            and looking complete. */}
        {capped && (
          <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 font-semibold">
            Showing the first {pins.length} — narrow the filters to see the rest
          </span>
        )}
      </div>

      <div className="relative h-[600px] w-full rounded-2xl overflow-hidden border border-slate-800 shadow-inner">
        <MapContainer center={INITIAL_CENTER} zoom={11} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitToPins pins={pins} />

          {pins.map((p) => (
            <Marker key={p.id} position={[p.lat, p.lng]} icon={priceIcon(p.price_lakhs)}>
              <Popup>
                <div className="w-56 space-y-2">
                  {p.thumb ? (
                    <img src={p.thumb} alt={p.title} className="w-full h-28 object-cover rounded-lg" />
                  ) : (
                    <div className="w-full h-28 rounded-lg bg-slate-200 flex flex-col items-center justify-center space-y-1 text-slate-500">
                      <Camera className="w-5 h-5" />
                      <span className="text-[10px] font-semibold">No photo provided</span>
                    </div>
                  )}

                  <div>
                    <p className="text-sm font-bold text-slate-900 leading-snug">{p.title}</p>
                    <p className="text-[11px] text-slate-500">{p.location}, {p.city}</p>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-sm font-black text-blue-700">{fullPrice(p.price_lakhs)}</span>
                    <span className="flex items-center space-x-2 text-[11px] text-slate-600 font-semibold">
                      <span className="flex items-center space-x-1">
                        <Bed className="w-3 h-3" />
                        <span>{p.bedrooms}</span>
                      </span>
                      <span className="flex items-center space-x-1">
                        <Maximize2 className="w-3 h-3" />
                        <span>{p.area_sqft} sqft</span>
                      </span>
                    </span>
                  </div>

                  <Link
                    to={`/property/${p.id}`}
                    className="block w-full text-center py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] transition"
                  >
                    View Property &amp; AI Forecast
                  </Link>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>

        {/* Overlays rather than replaces the map, so panning is not interrupted
            by a spinner every time a filter moves. */}
        {status === 'loading' && (
          <div className="absolute inset-0 z-[400] bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center">
            <Loader2 className="w-7 h-7 text-blue-400 animate-spin" />
          </div>
        )}
      </div>

      {/* A filter can match listings that have no coordinates, so an empty map
          is not the same as an empty result — say which one this is. */}
      {status === 'ready' && pins.length === 0 && (
        <div className="glass-card rounded-2xl p-10 text-center space-y-2">
          <MapPin className="w-9 h-9 text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No mapped listings match these filters</h3>
          <p className="text-xs text-slate-400">
            Listings without GPS coordinates cannot be pinned — switch to List view to see whether any matched.
          </p>
        </div>
      )}
    </div>
  );
}

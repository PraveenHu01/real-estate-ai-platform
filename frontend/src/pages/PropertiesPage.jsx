import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PropertyCard from '../components/PropertyCard';
import PropertyMapSearch from '../components/PropertyMapSearch';
// Map is aliased: the bare lucide name shadows the global Map constructor.
import { Search, Building, AlertCircle, Loader2, LayoutGrid, Map as MapIcon } from 'lucide-react';
import api from '../services/api';

export default function PropertiesPage() {
  const [searchParams] = useSearchParams();
  const [properties, setProperties] = useState([]);
  const [total, setTotal] = useState(0);
  // loading | ready | error — plus `loadingMore` for the append case, so
  // fetching page 2 does not blank out page 1.
  const [status, setStatus] = useState('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [cities, setCities] = useState([]);
  // 'list' | 'map'. Both views read the same filter state below, so switching
  // never silently changes what is being searched.
  const [view, setView] = useState('list');

  // Filters state
  const [search, setSearch] = useState(searchParams.get('search') || '');
  // What the last fetch actually ran with, so typing in the box does not
  // re-query until Search is pressed, and "Load more" keeps the same terms.
  const [appliedSearch, setAppliedSearch] = useState(searchParams.get('search') || '');
  const [city, setCity] = useState('All');
  const [bedrooms, setBedrooms] = useState('All');
  const [furnished, setFurnished] = useState('All');
  const [maxPrice, setMaxPrice] = useState(400);

  // Cities come from whatever is actually in the catalogue, so the filter
  // stays correct as coverage grows instead of hardcoding a list.
  useEffect(() => {
    api.get('/properties/cities')
      .then((res) => setCities(res.data.cities || []))
      .catch(() => setCities([]));
  }, []);

  // One fetch used for both the first page and every page after it.
  //
  // The catch here used to substitute four hardcoded listings — prop-101 to
  // prop-104, with Unsplash photos and invented ROI figures. A buyer whose
  // request had failed saw a full page of properties that do not exist, could
  // open them, and could try to message a seller who was never there.
  const fetchPage = useCallback(async (offset) => {
    const append = offset > 0;
    if (append) setLoadingMore(true); else setStatus('loading');
    try {
      const res = await api.get('/properties', {
        params: {
          search: appliedSearch, city, bedrooms, furnished, maxPrice, offset,
        },
      });
      const rows = res.data.properties || [];
      setProperties((prev) => (append ? [...prev, ...rows] : rows));
      setTotal(res.data.total ?? rows.length);
      setStatus('ready');
      setError('');
    } catch (err) {
      const message = err.response?.data?.message || 'Could not load listings. Please try again.';
      if (append) {
        // Page 1 is still valid and on screen; only the append failed.
        setError(message);
      } else {
        setStatus('error');
        setError(message);
      }
    } finally {
      setLoadingMore(false);
    }
  }, [appliedSearch, city, bedrooms, furnished, maxPrice]);

  // Any filter change starts a fresh first page. Skipped entirely in map view,
  // which fetches its own pins — otherwise every filter move would cost two
  // requests, one of them for a page nobody is looking at.
  useEffect(() => {
    if (view !== 'list') return;
    fetchPage(0);
  }, [fetchPage, view]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setAppliedSearch(search);   // triggers the effect above via fetchPage
  };

  const hasMore = properties.length < total;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="text-3xl font-black text-white">Smart Property Search &amp; Listings</h1>
          <p className="text-xs text-slate-400">Filter by target budget, city, BHK configuration, and furnished status</p>
        </div>
        <div className="flex items-center gap-3">
          {/* The list's paging count is meaningless in map view, which plots the
              whole match set and reports its own total. */}
          {view === 'list' && status === 'ready' && (
            <span className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-semibold text-blue-400">
              {/* The real total from the server, not the length of the current
                  page — those differ as soon as there is more than one page. */}
              Showing {properties.length} of {total} listing{total === 1 ? '' : 's'}
            </span>
          )}

          {/* View switch. Filters live above both views, so this only changes
              how the same result set is drawn. */}
          <div className="flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800" role="group" aria-label="Result view">
            {[
              { key: 'list', label: 'List', Icon: LayoutGrid },
              { key: 'map', label: 'Map', Icon: MapIcon },
            ].map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                aria-pressed={view === key}
                className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  view === key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-card p-5 rounded-2xl space-y-4">

        {/* Top Search Bar */}
        <form onSubmit={handleSearchSubmit} className="flex gap-3">
          <div className="flex-1 flex items-center space-x-2 bg-slate-900 px-4 py-3 rounded-xl border border-slate-800">
            <Search className="w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by location, society, or title (e.g. MP Nagar, Vijay Nagar)..."
              className="bg-transparent text-sm text-white placeholder-slate-400 w-full focus:outline-none"
            />
          </div>
          <button type="submit" className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm transition">
            Search
          </button>
        </form>

        {/* Dropdown Filters */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-medium">

          <div>
            <label className="block text-slate-400 mb-1">Target City</label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none"
            >
              <option value="All">All Cities</option>
              {cities.map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city} ({c.listings})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Bedrooms (BHK)</label>
            <select
              value={bedrooms}
              onChange={(e) => setBedrooms(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none"
            >
              <option value="All">All BHK</option>
              <option value="1">1 BHK</option>
              <option value="2">2 BHK</option>
              <option value="3">3 BHK</option>
              <option value="4">4 BHK</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-400 mb-1">Furnishing</label>
            <select
              value={furnished}
              onChange={(e) => setFurnished(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-white focus:outline-none"
            >
              <option value="All">All Types</option>
              <option value="Fully-Furnished">Fully-Furnished</option>
              <option value="Semi-Furnished">Semi-Furnished</option>
              <option value="Unfurnished">Unfurnished</option>
            </select>
          </div>

          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Max Budget:</span>
              <span className="text-blue-400 font-bold">₹{maxPrice} Lakhs</span>
            </div>
            <input
              type="range" min="20" max="500" step="10"
              value={maxPrice}
              onChange={(e) => setMaxPrice(parseInt(e.target.value, 10))}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
          </div>

        </div>
      </div>

      {/* Results */}
      {view === 'map' ? (
        /* appliedSearch, not search: the map honours the same "press Search to
           apply" rule as the list, so typing in the box does not re-query. */
        <PropertyMapSearch filters={{ search: appliedSearch, city, bedrooms, furnished, maxPrice }} />
      ) : status === 'loading' ? (
        <div className="py-20 text-center space-y-3">
          <Loader2 className="w-7 h-7 text-blue-400 mx-auto animate-spin" />
          <p className="text-xs text-slate-400">Loading listings...</p>
        </div>
      ) : status === 'error' ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h3 className="text-lg font-bold text-white">Could Not Load Listings</h3>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={() => fetchPage(0)}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
          >
            Try Again
          </button>
        </div>
      ) : properties.length > 0 ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {properties.map((prop) => (
              <PropertyCard key={prop.id} property={prop} />
            ))}
          </div>

          {/* A failed "Load more" says so without discarding what loaded. */}
          {error && (
            <p className="text-center text-xs text-red-400">{error}</p>
          )}

          {hasMore && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => fetchPage(properties.length)}
                disabled={loadingMore}
                className="px-8 py-3 rounded-xl bg-slate-900 border border-slate-800 hover:border-blue-600 text-white text-xs font-bold transition disabled:opacity-50"
              >
                {loadingMore ? 'Loading...' : `Load More (${total - properties.length} remaining)`}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <Building className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">No properties match your current filter</h3>
          <p className="text-xs text-slate-400">Try broadening your budget slider or select "All Cities"</p>
        </div>
      )}

    </div>
  );
}

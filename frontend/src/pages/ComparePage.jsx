import React, { useCallback, useEffect, useState } from 'react';
import PropertyComparator from '../components/PropertyComparator';
import { ArrowLeftRight, AlertCircle, Loader2, Building } from 'lucide-react';
import api from '../services/api';

// 60 is the server's MAX_PAGE_SIZE (backend/db/properties.js), so this asks for
// as many as one request can return and says so below rather than implying the
// dropdowns hold everything on the platform.
const PAGE = 60;

export default function ComparePage() {
  const [properties, setProperties] = useState([]);
  const [status, setStatus] = useState('loading');   // loading | ready | error
  const [error, setError] = useState('');
  const [propAId, setPropAId] = useState('');
  const [propBId, setPropBId] = useState('');

  // The catch here was an empty block with the comment "// Fallback", so a
  // failed request left two empty dropdowns and a "select two properties"
  // message — indistinguishable from a platform with no listings, and with no
  // way to retry.
  const fetchProperties = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await api.get('/properties', { params: { limit: PAGE } });
      const list = res.data.properties || [];
      setProperties(list);
      if (list.length >= 2) {
        setPropAId(list[0].id);
        setPropBId(list[1].id);
      }
      setStatus('ready');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load listings to compare.');
      setStatus('error');
    }
  }, []);

  useEffect(() => { fetchProperties(); }, [fetchProperties]);

  const propA = properties.find((p) => p.id === propAId) || null;
  const propB = properties.find((p) => p.id === propBId) || null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

      <div className="text-center space-y-3">
        <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-widest">
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Side-By-Side Comparison Matrix</span>
        </div>
        <h1 className="text-3xl font-black text-white">Compare Properties Side-by-Side</h1>
        <p className="text-xs text-slate-400">
          Select two properties to evaluate price per sq.ft, projected 5-year ROI, crime index, and estimated monthly EMI.
        </p>
      </div>

      {status === 'loading' ? (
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
            onClick={fetchProperties}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
          >
            Try Again
          </button>
        </div>
      ) : properties.length < 2 ? (
        <div className="glass-card rounded-2xl p-12 text-center space-y-3">
          <Building className="w-10 h-10 text-slate-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">Not Enough Listings to Compare</h3>
          <p className="text-xs text-slate-400">
            {properties.length === 0
              ? 'There are no approved listings on the platform yet.'
              : 'There is only one approved listing so far — comparison needs two.'}
          </p>
        </div>
      ) : (
        <>
          {/* Selectors Header */}
          <div className="glass-card p-6 rounded-2xl space-y-3 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Picker label="Select Property A" value={propAId} onChange={setPropAId} options={properties} />
              <Picker label="Select Property B" value={propBId} onChange={setPropBId} options={properties} />
            </div>
            <p className="text-[10px] text-slate-500">
              Showing the {properties.length} most recent approved listings.
            </p>
          </div>

          <PropertyComparator propA={propA} propB={propB} />
        </>
      )}

    </div>
  );
}

const Picker = ({ label, value, onChange, options }) => (
  <div>
    <label className="block text-slate-400 font-bold mb-2">{label}</label>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white font-medium focus:outline-none"
    >
      {options.map((p) => (
        <option key={p.id} value={p.id}>
          {p.title} ({p.city}) - ₹{p.price_lakhs}L
        </option>
      ))}
    </select>
  </div>
);

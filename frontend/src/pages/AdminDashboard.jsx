import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Building, AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import api from '../services/api';

const STATUS_STYLES = {
  Approved: 'bg-emerald-500/10 text-emerald-400',
  Pending: 'bg-amber-500/10 text-amber-400',
  Rejected: 'bg-red-500/10 text-red-400',
  Sold: 'bg-blue-500/10 text-blue-400',
  Rented: 'bg-purple-500/10 text-purple-400',
};

const FILTERS = ['Pending', 'Approved', 'Rejected', 'All'];

export default function AdminDashboard() {
  const [properties, setProperties] = useState([]);
  // No seeded metrics. This used to initialise with 12 listings / 142 users /
  // ₹18.5L revenue and fall back to a two-row invented moderation queue, so an
  // admin whose request had failed would moderate properties that do not exist
  // while reading counts that came from nowhere.
  const [metrics, setMetrics] = useState(null);
  const [status, setStatus] = useState('loading');   // loading | ready | error
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('Pending');
  // id -> true while its PATCH is in flight, so the row's buttons disable.
  const [saving, setSaving] = useState({});
  const [actionError, setActionError] = useState('');

  const fetchAdminData = useCallback(() => {
    setStatus('loading');
    api.get('/admin/dashboard')
      .then((res) => {
        setProperties(res.data.properties || []);
        setMetrics(res.data.metrics || null);
        setStatus('ready');
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Could not load the dashboard.');
        setStatus('error');
      });
  }, []);

  useEffect(fetchAdminData, [fetchAdminData]);

  // The old version applied the new status to local state from inside its catch
  // block, so a rejected or failed moderation still looked like it had worked:
  // the row turned green, the listing stayed hidden, and nobody found out.
  const handleStatusChange = async (id, next) => {
    setActionError('');
    setSaving((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await api.patch(`/admin/property/${id}/status`, { status: next });
      // Trust the row the server sends back, not the value that was requested.
      const saved = res.data.property;
      setProperties((prev) => prev.map((p) => (p.id === id ? (saved || { ...p, status: next }) : p)));
      // Counts moved, so they are no longer what the cards are showing.
      setMetrics((prev) => (prev ? { ...prev, stale: true } : prev));
    } catch (err) {
      setActionError(err.response?.data?.message || `Could not set that listing to ${next}. Nothing was changed.`);
    } finally {
      setSaving((prev) => { const copy = { ...prev }; delete copy[id]; return copy; });
    }
  };

  const visible = filter === 'All' ? properties : properties.filter((p) => p.status === filter);

  if (status === 'loading') {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-blue-400 mx-auto animate-spin" />
        <p className="text-sm text-slate-400">Loading dashboard...</p>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">Dashboard Unavailable</h2>
        <p className="text-xs text-slate-400">{error}</p>
        <button
          type="button"
          onClick={fetchAdminData}
          className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold uppercase mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Administrator Portal</span>
          </div>
          <h1 className="text-3xl font-black text-white">Admin Management Dashboard</h1>
        </div>
        <button
          type="button"
          onClick={fetchAdminData}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-blue-600 text-slate-300 hover:text-white text-xs font-bold transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Metrics Row */}
      {metrics && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Metric label="Total Listings" value={metrics.totalProperties} />
            <Metric label="Pending Approvals" value={metrics.pendingProperties} tone="text-amber-400" />
            <Metric label="Registered Users" value={metrics.totalUsers} tone="text-blue-400" />
            {/* Real settled payments. There is no payment gateway wired up, so
                this is genuinely ₹0 — which is the honest number to show. */}
            <Metric label="Settled Payments" value={`₹${metrics.platformRevenueLakhs} L`} tone="text-emerald-400" />
          </div>
          {metrics.stale && (
            <p className="text-[11px] text-amber-400">
              Counts are from before your last change — refresh to bring them up to date.
            </p>
          )}
        </div>
      )}

      {/* Property Moderation Table */}
      <div className="glass-card p-6 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">Property Verification &amp; Moderation</h3>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition ${
                  filter === f
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {f} ({f === 'All' ? properties.length : properties.filter((p) => p.status === f).length})
              </button>
            ))}
          </div>
        </div>

        {actionError && (
          <div className="flex items-start space-x-2 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <Building className="w-9 h-9 text-slate-600 mx-auto" />
            <p className="text-xs text-slate-400">
              {properties.length === 0
                ? 'No listings have been submitted yet.'
                : `Nothing ${filter === 'All' ? 'to show' : `with status "${filter}"`}.`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-3 px-4">Title &amp; City</th>
                  <th className="py-3 px-4">Price</th>
                  <th className="py-3 px-4">Seller</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Moderation Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visible.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-900/50">
                    <td className="py-3 px-4 font-bold text-white">
                      {p.title} <span className="text-slate-400 font-normal">({p.city})</span>
                    </td>
                    <td className="py-3 px-4 text-emerald-400 font-bold">₹{p.price_lakhs} Lakhs</td>
                    <td className="py-3 px-4 text-slate-300">
                      {/* Curated catalogue rows have no seller account, and
                          saying so beats printing the word "Seller". */}
                      {p.seller?.name || <span className="text-slate-500 italic">No seller account</span>}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${STATUS_STYLES[p.status] || 'bg-slate-800 text-slate-400'}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {saving[p.id] ? (
                        <span className="text-slate-400">Saving...</span>
                      ) : (
                        <>
                          {p.status !== 'Approved' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(p.id, 'Approved')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                            >
                              Approve
                            </button>
                          )}
                          {p.status !== 'Rejected' && (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(p.id, 'Rejected')}
                              className="px-3 py-1.5 rounded-lg bg-red-900/60 hover:bg-red-800 text-red-300 font-bold text-xs"
                            >
                              Reject
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}

const Metric = ({ label, value, tone = 'text-white' }) => (
  <div className="glass-card p-5 rounded-2xl border border-slate-800">
    <span className="text-xs text-slate-400 font-medium">{label}</span>
    <span className={`text-2xl font-black mt-1 block ${tone}`}>{value}</span>
  </div>
);

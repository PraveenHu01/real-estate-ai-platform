import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import {
  ClipboardList, AlertCircle, Loader2, Pencil, Trash2, X, Check,
  Clock, CheckCircle2, XCircle, Home, PlusCircle,
} from 'lucide-react';

// GET /api/properties/mine has existed for a while but nothing called it, so a
// seller who submitted a listing could never see it again — no way to tell
// whether an admin had approved it, correct a typo, or mark it sold. This page
// is that missing half of the listing flow.

const STATUS_STYLE = {
  Pending:  { icon: Clock,        cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',   note: 'Waiting for review — not visible to buyers yet.' },
  Approved: { icon: CheckCircle2, cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', note: 'Live and visible in search.' },
  Rejected: { icon: XCircle,      cls: 'bg-red-500/15 text-red-300 border-red-500/30',         note: 'Not approved. Edit it to resubmit for review.' },
  Sold:     { icon: Home,         cls: 'bg-slate-700/40 text-slate-300 border-slate-600',      note: 'Marked sold by you.' },
  Rented:   { icon: Home,         cls: 'bg-slate-700/40 text-slate-300 border-slate-600',      note: 'Marked rented by you.' },
};

const FURNISHED = ['Unfurnished', 'Semi-Furnished', 'Fully-Furnished'];

function StatusBadge({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE.Pending;
  const Icon = s.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${s.cls}`}>
      <Icon className="w-3 h-3" />
      {status}
    </span>
  );
}

export default function MyListingsPage() {
  const [listings, setListings] = useState([]);
  const [status, setStatus] = useState('loading');   // loading | ready | error
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);      // the listing being edited
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const res = await api.get('/properties/mine', { params: { limit: 100 } });
      setListings(res.data.properties || []);
      setStatus('ready');
    } catch (err) {
      // Say the request failed. An empty list here would read as "you have no
      // listings", which is a different and wrong statement.
      setError(err.response?.data?.message || 'Could not load your listings.');
      setStatus('error');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openEdit = (p) => {
    setFormError('');
    setEditing(p);
    setForm({
      title: p.title ?? '',
      description: p.description ?? '',
      price_lakhs: p.price_lakhs ?? '',
      area_sqft: p.area_sqft ?? '',
      bedrooms: p.bedrooms ?? 1,
      bathrooms: p.bathrooms ?? 1,
      furnished: p.furnished ?? 'Semi-Furnished',
    });
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const res = await api.patch(`/properties/${editing.id}`, {
        ...form,
        price_lakhs: Number(form.price_lakhs),
        area_sqft: Number(form.area_sqft),
        bedrooms: Number(form.bedrooms),
        bathrooms: Number(form.bathrooms),
      });
      // The server resets status to Pending on edit, so take its row rather
      // than merging our own guess of what changed.
      setListings((prev) => prev.map((p) => (p.id === editing.id ? res.data.property : p)));
      setNotice(res.data.message || 'Listing updated.');
      setEditing(null);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Could not save the changes.');
    } finally {
      setSaving(false);
    }
  };

  const markStatus = async (p, next) => {
    setNotice('');
    try {
      const res = await api.patch(`/properties/${p.id}/status`, { status: next });
      setListings((prev) => prev.map((x) => (x.id === p.id ? res.data.property : x)));
      setNotice(res.data.message);
    } catch (err) {
      setNotice(err.response?.data?.message || `Could not mark it ${next}.`);
    }
  };

  const doDelete = async (p) => {
    setNotice('');
    try {
      await api.delete(`/properties/${p.id}`);
      setListings((prev) => prev.filter((x) => x.id !== p.id));
      setNotice('Listing deleted.');
    } catch (err) {
      setNotice(err.response?.data?.message || 'Could not delete the listing.');
    } finally {
      setConfirmDelete(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-white">My Listings</h1>
            <p className="text-xs text-slate-400">
              Every property you have submitted, including those still under review
              {status === 'ready' && ` (${listings.length})`}
            </p>
          </div>
        </div>
        <Link
          to="/add-property"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
        >
          <PlusCircle className="w-4 h-4" />
          <span>List a Property</span>
        </Link>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs flex items-start justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-slate-400 hover:text-white shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {status === 'loading' ? (
        <div className="glass-card rounded-2xl p-16 text-center space-y-4">
          <Loader2 className="w-8 h-8 text-blue-400 mx-auto animate-spin" />
          <p className="text-xs text-slate-400">Loading your listings...</p>
        </div>
      ) : status === 'error' ? (
        <div className="glass-card rounded-2xl p-16 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h3 className="text-lg font-bold text-white">Could Not Load Your Listings</h3>
          <p className="text-xs text-slate-400">{error}</p>
          <button
            type="button"
            onClick={load}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
          >
            Try Again
          </button>
        </div>
      ) : listings.length === 0 ? (
        <div className="glass-card rounded-2xl p-16 text-center space-y-4">
          <ClipboardList className="w-12 h-12 text-slate-600 mx-auto" />
          <h3 className="text-lg font-bold text-white">You Have No Listings Yet</h3>
          <p className="text-xs text-slate-400">Once you submit a property it appears here with its review status.</p>
          <Link to="/add-property" className="inline-block px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition">
            List Your First Property
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {listings.map((p) => {
            const meta = STATUS_STYLE[p.status] || STATUS_STYLE.Pending;
            const closed = p.status === 'Sold' || p.status === 'Rented';
            return (
              <div key={p.id} className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 shrink-0">
                    {p.images?.[0] ? (
                      <img src={p.images[0]} alt={p.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[9px] text-slate-500 text-center px-1">
                        No photo
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-[200px] space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Only an Approved listing has a public page worth linking to. */}
                      {p.status === 'Approved' ? (
                        <Link to={`/property/${p.id}`} className="text-sm font-bold text-white hover:text-blue-400 transition">
                          {p.title}
                        </Link>
                      ) : (
                        <span className="text-sm font-bold text-white">{p.title}</span>
                      )}
                      <StatusBadge status={p.status} />
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {p.location}, {p.city} &middot; {p.bedrooms} BHK &middot; {p.area_sqft} sq.ft
                    </p>
                    <p className="text-xs font-bold text-blue-400">
                      &#8377;{p.price_lakhs} Lakhs
                    </p>
                    <p className="text-[10px] text-slate-500">{meta.note}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-blue-500 text-slate-200 text-[11px] font-semibold transition"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>

                    {!closed && (
                      <>
                        <button
                          type="button"
                          onClick={() => markStatus(p, 'Sold')}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-emerald-500 text-slate-200 text-[11px] font-semibold transition"
                        >
                          Mark Sold
                        </button>
                        <button
                          type="button"
                          onClick={() => markStatus(p, 'Rented')}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-emerald-500 text-slate-200 text-[11px] font-semibold transition"
                        >
                          Mark Rented
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setConfirmDelete(p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-red-500 text-red-400 text-[11px] font-semibold transition"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Deleting a listing cannot be undone, so it is confirmed inline
                    rather than fired straight from the button. */}
                {confirmDelete?.id === p.id && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-2">
                    <p className="text-xs text-red-300">
                      Delete &ldquo;{p.title}&rdquo; permanently? This cannot be undone.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => doDelete(p)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold transition"
                      >
                        Yes, delete it
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit dialog */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form
            onSubmit={saveEdit}
            className="glass-card rounded-2xl border border-slate-700 w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">Edit Listing</h3>
                <p className="text-[11px] text-slate-400">
                  Saving returns the listing to review before the changes go live.
                </p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Title</label>
                <input
                  type="text" required minLength={5} maxLength={150}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description</label>
                <textarea
                  rows={3} maxLength={4000}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition resize-y"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Price (Lakhs)</label>
                  <input
                    type="number" required min="0.01" step="0.01"
                    value={form.price_lakhs}
                    onChange={(e) => setForm({ ...form, price_lakhs: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Area (sq.ft)</label>
                  <input
                    type="number" required min="1" step="1"
                    value={form.area_sqft}
                    onChange={(e) => setForm({ ...form, area_sqft: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Bedrooms</label>
                  <input
                    type="number" min="0" max="50" step="1"
                    value={form.bedrooms}
                    onChange={(e) => setForm({ ...form, bedrooms: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Bathrooms</label>
                  <input
                    type="number" min="0" max="50" step="1"
                    value={form.bathrooms}
                    onChange={(e) => setForm({ ...form, bathrooms: e.target.value })}
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Furnishing</label>
                <select
                  value={form.furnished}
                  onChange={(e) => setForm({ ...form, furnished: e.target.value })}
                  className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-blue-500 transition"
                >
                  {FURNISHED.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-bold transition"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

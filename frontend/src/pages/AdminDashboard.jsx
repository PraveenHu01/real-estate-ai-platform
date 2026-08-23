import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck, Building, AlertCircle, Loader2, RefreshCw, Users,
  PhoneCall, MessageCircle, Settings, CheckCircle2, Sliders, Calendar,
  UserCheck, Briefcase, Mail, Save, ExternalLink, Database,
} from 'lucide-react';
import api from '../services/api';
import { useAgency } from '../context/AgencyContext';
import BulkPropertyUploader from '../components/BulkPropertyUploader';

const PROPERTY_STATUS_STYLES = {
  Approved: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  Pending: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  Rejected: 'bg-red-500/10 text-red-400 border-red-500/30',
  Sold: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
  Rented: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
};

const LEAD_STATUS_STYLES = {
  New: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
  Contacted: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  Visit_Scheduled: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
  Negotiating: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30',
  Closed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  Lost: 'bg-slate-500/10 text-slate-400 border-slate-500/30',
};

const PROPERTY_FILTERS = ['Pending', 'Approved', 'Rejected', 'All'];
const LEAD_FILTERS = ['All', 'New', 'Contacted', 'Visit_Scheduled', 'Negotiating', 'Closed', 'Lost'];

export default function AdminDashboard() {
  const { agency, updateAgency } = useAgency();
  const [activeTab, setActiveTab] = useState('properties'); // 'properties' | 'leads' | 'team' | 'branding'

  // Data states
  const [properties, setProperties] = useState([]);
  const [agents, setAgents] = useState([]);
  const [leads, setLeads] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [leadMetrics, setLeadMetrics] = useState({ total: 0, new: 0, scheduled: 0, closed: 0 });

  // Status & loading
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [propertyFilter, setPropertyFilter] = useState('Pending');
  const [leadFilter, setLeadFilter] = useState('All');
  const [saving, setSaving] = useState({});
  const [actionNotice, setActionNotice] = useState('');

  // Branding Form State
  const [brandingForm, setBrandingForm] = useState({
    agencyName: '',
    tagline: '',
    logoUrl: '',
    primaryColor: '#2563eb',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    licenseNumber: '',
  });
  const [savingBranding, setSavingBranding] = useState(false);

  // Sync agency context to form
  useEffect(() => {
    if (agency) {
      setBrandingForm({
        agencyName: agency.agencyName || '',
        tagline: agency.tagline || '',
        logoUrl: agency.logoUrl || '',
        primaryColor: agency.primaryColor || '#2563eb',
        phone: agency.phone || '',
        whatsapp: agency.whatsapp || '',
        email: agency.email || '',
        address: agency.address || '',
        licenseNumber: agency.licenseNumber || '',
      });
    }
  }, [agency]);

  // Fetch all dashboard data
  const fetchData = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const [dashRes, leadsRes] = await Promise.all([
        api.get('/admin/dashboard'),
        api.get('/leads'),
      ]);

      setProperties(dashRes.data.properties || []);
      setMetrics(dashRes.data.metrics || null);
      setAgents(dashRes.data.agents || []);
      setLeads(leadsRes.data.leads || []);
      if (leadsRes.data.metrics) {
        setLeadMetrics(leadsRes.data.metrics);
      }
      setStatus('ready');
    } catch (err) {
      console.error('[AdminDashboard]', err);
      setError(err.response?.data?.message || 'Could not load admin dashboard data.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle Property Status Change
  const handlePropertyStatusChange = async (id, nextStatus) => {
    setActionNotice('');
    setSaving((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await api.patch(`/admin/property/${id}/status`, { status: nextStatus });
      const saved = res.data.property;
      setProperties((prev) => prev.map((p) => (p.id === id ? (saved || { ...p, status: nextStatus }) : p)));
      setActionNotice(`Property status set to ${nextStatus}`);
    } catch (err) {
      setActionNotice(err.response?.data?.message || 'Failed to update property status');
    } finally {
      setSaving((prev) => { const copy = { ...prev }; delete copy[id]; return copy; });
    }
  };

  // Handle Assigning Agent to Property
  const handleAssignAgent = async (propertyId, agentId) => {
    try {
      await api.patch(`/admin/property/${propertyId}/agent`, { agentId });
      setProperties((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, assignedAgentId: agentId } : p))
      );
      setActionNotice('Agent assigned successfully');
    } catch (err) {
      setActionNotice('Failed to assign agent');
    }
  };

  // Handle Lead Status Change
  const handleLeadStatusChange = async (leadId, nextStatus) => {
    try {
      await api.patch(`/leads/${leadId}/status`, { status: nextStatus });
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, status: nextStatus } : l))
      );
      setActionNotice(`Lead status updated to ${nextStatus.replace('_', ' ')}`);
    } catch (err) {
      setActionNotice('Failed to update lead');
    }
  };

  // Handle Saving Agency Branding
  const handleSaveBranding = async (e) => {
    e.preventDefault();
    setSavingBranding(true);
    setActionNotice('');
    try {
      await updateAgency(brandingForm);
      setActionNotice('Agency branding & settings updated successfully!');
    } catch (err) {
      setActionNotice(err.response?.data?.message || 'Failed to save branding');
    } finally {
      setSavingBranding(false);
    }
  };

  const filteredProperties = propertyFilter === 'All'
    ? properties
    : properties.filter((p) => p.status === propertyFilter);

  const filteredLeads = leadFilter === 'All'
    ? leads
    : leads.filter((l) => l.status === leadFilter);

  if (status === 'loading') {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-blue-400 mx-auto animate-spin" />
        <p className="text-sm text-slate-400">Loading Brokerage CRM...</p>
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
          onClick={fetchData}
          className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      
      {/* Header & Agency Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase mb-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Brokerage Management Hub</span>
          </div>
          <h1 className="text-3xl font-black text-white">{agency?.agencyName || 'Agency'} Administration</h1>
          <p className="text-xs text-slate-400 mt-1">
            CRM Leads Pipeline, Listing Approvals, Team Routing & White-Label Customization
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchData}
            className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-blue-600 text-slate-300 hover:text-white text-xs font-bold transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Hub</span>
          </button>
        </div>
      </div>

      {/* Global Action Feedback Banner */}
      {actionNotice && (
        <div className="p-3.5 rounded-xl bg-blue-950/50 border border-blue-500/30 text-xs text-blue-300 flex items-center justify-between animate-fadeIn">
          <span>{actionNotice}</span>
          <button onClick={() => setActionNotice('')} className="text-blue-400 hover:text-white font-bold ml-2">✕</button>
        </div>
      )}

      {/* High-Level Business Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Active Inquiries / Leads" value={leadMetrics.total || leads.length} tone="text-blue-400" icon="📩" />
        <MetricCard label="New Uncontacted Leads" value={leadMetrics.new} tone="text-amber-400" icon="⚡" />
        <MetricCard label="Pending Property Approvals" value={metrics?.pendingProperties || 0} tone="text-purple-400" icon="🏢" />
        <MetricCard label="Brokerage Agents" value={agents.length} tone="text-emerald-400" icon="👥" />
      </div>

      {/* Tab Navigation */}
      <div className="flex border-b border-slate-800 space-x-2 overflow-x-auto pb-1">
        <TabButton
          id="properties"
          label="Property Moderation"
          badge={properties.filter(p => p.status === 'Pending').length}
          active={activeTab === 'properties'}
          onClick={setActiveTab}
          icon={Building}
        />
        <TabButton
          id="leads"
          label="Leads & Inquiries CRM"
          badge={leads.filter(l => l.status === 'New').length}
          active={activeTab === 'leads'}
          onClick={setActiveTab}
          icon={PhoneCall}
        />
        <TabButton
          id="team"
          label="Agents & Team"
          badge={agents.length}
          active={activeTab === 'team'}
          onClick={setActiveTab}
          icon={Users}
        />
        <TabButton
          id="branding"
          label="Agency White-Label & Settings"
          active={activeTab === 'branding'}
          onClick={setActiveTab}
          icon={Settings}
        />
        <TabButton
          id="bulk_upload"
          label="Bulk CSV / Data Ingestion"
          active={activeTab === 'bulk_upload'}
          onClick={setActiveTab}
          icon={Database}
        />
      </div>

      {/* ================= TAB 1: PROPERTIES ================= */}
      {activeTab === 'properties' && (
        <div className="glass-card p-6 rounded-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Property Review & Agent Assignment</h3>
              <p className="text-xs text-slate-400">Review submissions and assign to responsible agents</p>
            </div>
            
            <div className="flex flex-wrap gap-1.5">
              {PROPERTY_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPropertyFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    propertyFilter === f
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f} ({f === 'All' ? properties.length : properties.filter((p) => p.status === f).length})
                </button>
              ))}
            </div>
          </div>

          {filteredProperties.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <Building className="w-9 h-9 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">No properties matching filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-3 px-4">Property</th>
                    <th className="py-3 px-4">Price</th>
                    <th className="py-3 px-4">Assigned Agent</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Moderation Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredProperties.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-900/50">
                      <td className="py-3 px-4">
                        <span className="font-bold text-white block">{p.title}</span>
                        <span className="text-slate-400 text-[11px]">{p.location}, {p.city}</span>
                      </td>
                      <td className="py-3 px-4 text-emerald-400 font-bold">
                        ₹{p.price_lakhs} Lakhs
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={p.assignedAgentId || ''}
                          onChange={(e) => handleAssignAgent(p.id, e.target.value || null)}
                          className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500"
                        >
                          <option value="">Unassigned</option>
                          {agents.map((ag) => (
                            <option key={ag.id} value={ag.id}>
                              {ag.name} ({ag.role})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] border ${PROPERTY_STATUS_STYLES[p.status] || 'bg-slate-800 text-slate-400'}`}>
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
                                onClick={() => handlePropertyStatusChange(p.id, 'Approved')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                              >
                                Approve
                              </button>
                            )}
                            {p.status !== 'Rejected' && (
                              <button
                                type="button"
                                onClick={() => handlePropertyStatusChange(p.id, 'Rejected')}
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
      )}

      {/* ================= TAB 2: LEADS CRM ================= */}
      {activeTab === 'leads' && (
        <div className="glass-card p-6 rounded-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Lead Generation &amp; Inquiries CRM</h3>
              <p className="text-xs text-slate-400">Follow up with prospective buyers and site visit bookings</p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LEAD_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setLeadFilter(f)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    leadFilter === f
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.replace('_', ' ')} ({f === 'All' ? leads.length : leads.filter((l) => l.status === f).length})
                </button>
              ))}
            </div>
          </div>

          {filteredLeads.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <PhoneCall className="w-9 h-9 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">No client leads matching current filter.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-3 px-4">Lead Contact</th>
                    <th className="py-3 px-4">Property / Purpose</th>
                    <th className="py-3 px-4">Visit Date / Notes</th>
                    <th className="py-3 px-4">Pipeline Status</th>
                    <th className="py-3 px-4 text-right">Quick Contact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredLeads.map((lead) => {
                    const cleanPhone = (lead.phone || '').replace(/[^0-9]/g, '');
                    const waText = encodeURIComponent(
                      `Hello ${lead.name}, thank you for your interest in ${lead.propertyTitle || 'our property'}. I am reaching out from ${agency?.agencyName || 'Apex Realty'} to assist you.`
                    );

                    return (
                      <tr key={lead.id} className="hover:bg-slate-900/50">
                        <td className="py-3 px-4">
                          <span className="font-bold text-white block text-sm">{lead.name}</span>
                          <span className="text-slate-400 font-mono text-[11px] block">{lead.phone}</span>
                          {lead.email && <span className="text-slate-500 text-[10px]">{lead.email}</span>}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-blue-300 block">{lead.propertyTitle || 'General Inquiry'}</span>
                          <span className="text-slate-400 text-[10px] uppercase font-bold">{lead.inquiryType?.replace('_', ' ')}</span>
                        </td>
                        <td className="py-3 px-4 text-slate-300">
                          {lead.preferredDate ? (
                            <div className="flex items-center gap-1 text-emerald-400 font-medium">
                              <Calendar className="w-3 h-3" />
                              <span>{lead.preferredDate}</span>
                            </div>
                          ) : (
                            <span className="text-slate-500">Flexible</span>
                          )}
                          {lead.message && (
                            <p className="text-[11px] text-slate-400 mt-1 italic line-clamp-2">
                              "{lead.message}"
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={lead.status}
                            onChange={(e) => handleLeadStatusChange(lead.id, e.target.value)}
                            className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2.5 py-1.5 outline-none focus:border-blue-500"
                          >
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Visit_Scheduled">Visit Scheduled</option>
                            <option value="Negotiating">Negotiating</option>
                            <option value="Closed">Closed / Deal Won</option>
                            <option value="Lost">Lost</option>
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {cleanPhone && (
                            <>
                              <a
                                href={`https://wa.me/${cleanPhone}?text=${waText}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white font-bold transition"
                                title="Chat on WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>WhatsApp</span>
                              </a>
                              <a
                                href={`tel:${cleanPhone}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600 border border-blue-500/40 text-blue-300 hover:text-white font-bold transition"
                                title="Call Buyer"
                              >
                                <PhoneCall className="w-3.5 h-3.5" />
                                <span>Call</span>
                              </a>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: AGENTS & TEAM ================= */}
      {activeTab === 'team' && (
        <div className="glass-card p-6 rounded-2xl space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white">Agency Team &amp; Listing Specialists</h3>
              <p className="text-xs text-slate-400">Team members eligible for property assignment and lead routing</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {agents.map((ag) => {
              const assignedCount = properties.filter((p) => p.assignedAgentId === ag.id).length;
              return (
                <div key={ag.id} className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white text-lg shadow-md">
                      {ag.name ? ag.name[0] : 'A'}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">{ag.name}</h4>
                      <span className="text-xs text-blue-400 font-medium px-2 py-0.5 rounded-full bg-blue-950/60 border border-blue-800/40">
                        {ag.role}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-400 space-y-1 pt-2 border-t border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-500" />
                      <span className="truncate">{ag.email}</span>
                    </div>
                    {ag.phone && (
                      <div className="flex items-center gap-2">
                        <PhoneCall className="w-3.5 h-3.5 text-slate-500" />
                        <span>{ag.phone}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-400">Assigned Listings</span>
                    <span className="font-bold text-emerald-400 px-2 py-0.5 rounded bg-emerald-950/40 border border-emerald-800/40">
                      {assignedCount} Properties
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 4: BRANDING & SETTINGS ================= */}
      {activeTab === 'branding' && (
        <div className="glass-card p-6 rounded-2xl space-y-6">
          <div>
            <h3 className="text-base font-bold text-white">White-Label Agency Branding &amp; Profile</h3>
            <p className="text-xs text-slate-400">
              Customize your brokerage identity. Changes reflect across website header, footer, brochures, and lead forms.
            </p>
          </div>

          <form onSubmit={handleSaveBranding} className="space-y-5 max-w-3xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Agency / Brokerage Name *
                </label>
                <input
                  type="text"
                  required
                  value={brandingForm.agencyName}
                  onChange={(e) => setBrandingForm({ ...brandingForm, agencyName: e.target.value })}
                  placeholder="e.g. Apex Realty Advisory"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Tagline / Subtitle
                </label>
                <input
                  type="text"
                  value={brandingForm.tagline}
                  onChange={(e) => setBrandingForm({ ...brandingForm, tagline: e.target.value })}
                  placeholder="e.g. AI-Powered Premier Property & Investment Consulting"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Direct WhatsApp Number (with country code) *
                </label>
                <input
                  type="text"
                  required
                  value={brandingForm.whatsapp}
                  onChange={(e) => setBrandingForm({ ...brandingForm, whatsapp: e.target.value })}
                  placeholder="e.g. 919876543210"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
                <span className="text-[10px] text-slate-500">Used for 1-click buyer WhatsApp inquiries</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Hotline Phone Number
                </label>
                <input
                  type="text"
                  value={brandingForm.phone}
                  onChange={(e) => setBrandingForm({ ...brandingForm, phone: e.target.value })}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Public Contact Email
                </label>
                <input
                  type="email"
                  value={brandingForm.email}
                  onChange={(e) => setBrandingForm({ ...brandingForm, email: e.target.value })}
                  placeholder="e.g. contact@apexrealty.com"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  RERA / Broker License Number
                </label>
                <input
                  type="text"
                  value={brandingForm.licenseNumber}
                  onChange={(e) => setBrandingForm({ ...brandingForm, licenseNumber: e.target.value })}
                  placeholder="e.g. RERA-HR-2024-8849"
                  className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Office / Headquarter Address
              </label>
              <input
                type="text"
                value={brandingForm.address}
                onChange={(e) => setBrandingForm({ ...brandingForm, address: e.target.value })}
                placeholder="e.g. Floor 4, Cyber City Skyline, Sector 29, Gurugram, India"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Logo Image URL (Optional)
              </label>
              <input
                type="text"
                value={brandingForm.logoUrl}
                onChange={(e) => setBrandingForm({ ...brandingForm, logoUrl: e.target.value })}
                placeholder="https://example.com/logo.png"
                className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 text-white rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={savingBranding}
                className="px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-blue-500/25 flex items-center gap-2 transition disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>{savingBranding ? 'Saving Settings...' : 'Save Branding & Agency Settings'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================= TAB 5: BULK DATA INGESTION ================= */}
      {activeTab === 'bulk_upload' && (
        <div className="glass-card p-6 rounded-2xl space-y-6">
          <BulkPropertyUploader onUploadComplete={() => fetchData()} />
        </div>
      )}

    </div>
  );
}

const MetricCard = ({ label, value, tone = 'text-white', icon = '' }) => (
  <div className="glass-card p-5 rounded-2xl border border-slate-800 flex items-center justify-between">
    <div>
      <span className="text-xs text-slate-400 font-medium block">{label}</span>
      <span className={`text-2xl font-black mt-1 block ${tone}`}>{value}</span>
    </div>
    {icon && <span className="text-2xl">{icon}</span>}
  </div>
);

const TabButton = ({ id, label, badge, active, onClick, icon: Icon }) => (
  <button
    type="button"
    onClick={() => onClick(id)}
    className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition whitespace-nowrap ${
      active
        ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
        : 'text-slate-400 hover:text-white hover:bg-slate-900/60'
    }`}
  >
    {Icon && <Icon className="w-4 h-4" />}
    <span>{label}</span>
    {badge !== undefined && badge > 0 && (
      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
        active ? 'bg-white text-blue-600' : 'bg-blue-600/30 text-blue-300'
      }`}>
        {badge}
      </span>
    )}
  </button>
);

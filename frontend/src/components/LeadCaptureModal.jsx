import React, { useState } from 'react';
import api from '../services/api';
import { useAgency } from '../context/AgencyContext';

export default function LeadCaptureModal({ isOpen, onClose, property }) {
  const { agency } = useAgency();
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    preferredDate: '',
    inquiryType: 'Site_Visit',
    message: '',
    budgetRange: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) {
      setError('Please provide your name and phone number.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await api.post('/leads', {
        name: formData.name,
        phone: formData.phone,
        email: formData.email,
        preferredDate: formData.preferredDate,
        inquiryType: formData.inquiryType,
        message: formData.message,
        budgetRange: formData.budgetRange,
        propertyId: property?.id,
        propertyTitle: property?.title,
        assignedAgentId: property?.assignedAgentId || null,
      });
      setSubmitted(true);
    } catch (err) {
      console.error('[LeadCaptureModal]', err);
      setError(err.response?.data?.message || 'Could not submit inquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const openWhatsAppDirect = () => {
    const rawNumber = agency?.whatsapp || '919876543210';
    const cleanNumber = rawNumber.replace(/[^0-9]/g, '');
    const text = encodeURIComponent(
      `Hello ${agency?.agencyName || 'Apex Realty'}, I am interested in "${property?.title || 'Property'}" (Price: ₹${property?.price_lakhs} Lakhs, Location: ${property?.location}, ${property?.city}). My name is ${formData.name || 'a home buyer'}. Please share more details or schedule a visit.`
    );
    window.open(`https://wa.me/${cleanNumber}?text=${text}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-6 py-4 text-white flex items-center justify-between">
          <div>
            <span className="text-xs uppercase tracking-wider text-blue-200 font-semibold">
              {agency?.agencyName || 'Apex Realty Advisory'} • VIP Client Desk
            </span>
            <h3 className="text-lg font-bold">Schedule Private Tour / Inquire</h3>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {submitted ? (
            <div className="text-center py-6">
              <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
                ✓
              </div>
              <h4 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                Inquiry Received!
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
                Our property specialist will review your request for{' '}
                <strong className="text-slate-800 dark:text-slate-200">{property?.title}</strong> and connect with you shortly.
              </p>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={openWhatsAppDirect}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition"
                >
                  <span>💬</span> Continue on WhatsApp for Instant Response
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium rounded-xl transition"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Property snippet */}
              {property && (
                <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200/60 dark:border-slate-800">
                  {property.images?.[0] ? (
                    <img
                      src={property.images[0]}
                      alt={property.title}
                      className="w-14 h-14 rounded-lg object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600 text-xl font-bold flex-shrink-0">
                      🏢
                    </div>
                  )}
                  <div className="min-w-0">
                    <h5 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {property.title}
                    </h5>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ₹{property.price_lakhs} Lakhs • {property.location}, {property.city}
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 rounded-xl text-xs">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Sharma"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. +91 9876543210"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="rahul@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Preferred Visit Date
                  </label>
                  <input
                    type="date"
                    value={formData.preferredDate}
                    onChange={(e) => setFormData({ ...formData, preferredDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Inquiry Purpose
                </label>
                <select
                  value={formData.inquiryType}
                  onChange={(e) => setFormData({ ...formData, inquiryType: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none dark:text-white"
                >
                  <option value="Site_Visit">Schedule On-site Property Visit</option>
                  <option value="Price_Quote">Request Negotiated Price / Payment Plan</option>
                  <option value="Brochure_Request">Request Full Brochure & AI Report</option>
                  <option value="General_Inquiry">General Inquiry / Talk to Advisor</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Specific Questions or Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Can we arrange a site visit this Saturday morning?"
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none dark:text-white resize-none"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-semibold text-sm rounded-xl shadow-lg shadow-blue-500/20 disabled:opacity-50 transition"
                >
                  {submitting ? 'Submitting...' : 'Request VIP Callback / Tour'}
                </button>
                <button
                  type="button"
                  onClick={openWhatsAppDirect}
                  title="Direct WhatsApp Chat"
                  className="p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold flex items-center justify-center transition"
                >
                  💬
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

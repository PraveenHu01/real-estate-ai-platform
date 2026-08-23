import React, { useCallback, useEffect, useState, useContext } from 'react';
import { useParams, Link } from 'react-router-dom';
import FacilityDistanceMap from '../components/FacilityDistanceMap';
import CrimeHeatMap from '../components/CrimeHeatMap';
import EMICalculator from '../components/EMICalculator';
import ChatModal from '../components/ChatModal';
import LeadCaptureModal from '../components/LeadCaptureModal';
import BrochureGenerator from '../components/BrochureGenerator';
import { WishlistContext } from '../context/WishlistContext';
import { useAgency } from '../context/AgencyContext';
import {
  MapPin, Bed, Bath, Maximize2, Calendar, TrendingUp,
  FileText, MessageSquare, Phone, Mail, Bookmark, CheckCircle2, ArrowLeft,
  ExternalLink, Camera, AlertCircle, Loader2, Download, MessageCircle,
} from 'lucide-react';
import api from '../services/api';

export default function PropertyDetailsPage() {
  const { id } = useParams();
  const { agency } = useAgency();
  const [property, setProperty] = useState(null);
  const [status, setStatus] = useState('loading');   // loading | ready | missing | error
  const [error, setError] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [brochureOpen, setBrochureOpen] = useState(false);
  const [mainImg, setMainImg] = useState('');
  const [secondaryImg, setSecondaryImg] = useState('');
  const { toggleWishlist, isSaved } = useContext(WishlistContext);

  const fetchPropertyDetails = useCallback(() => {
    setStatus('loading');
    api.get(`/properties/${id}`)
      .then((res) => {
        const data = res.data;
        setProperty(data);
        setMainImg(data.images?.[0] || '');
        setSecondaryImg(data.images?.[1] || '');
        setStatus('ready');
      })
      .catch((err) => {
        if (err.response?.status === 404) return setStatus('missing');
        setError(err.response?.data?.message || 'Could not load this property.');
        setStatus('error');
      });
  }, [id]);

  useEffect(fetchPropertyDetails, [fetchPropertyDetails]);

  if (status === 'loading') {
    return (
      <div className="max-w-7xl mx-auto px-4 py-24 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-blue-400 mx-auto animate-spin" />
        <p className="text-sm text-slate-400">Loading details...</p>
      </div>
    );
  }

  if (status !== 'ready') {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
        <h2 className="text-xl font-bold text-white">
          {status === 'missing' ? 'Property Not Found' : 'Could Not Load Property'}
        </h2>
        <p className="text-xs text-slate-400">
          {status === 'missing'
            ? 'This listing may have been removed by its seller, or the link is wrong.'
            : error}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          {status === 'error' && (
            <button
              type="button"
              onClick={fetchPropertyDetails}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
            >
              Try Again
            </button>
          )}
          <Link
            to="/properties"
            className="px-6 py-2.5 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-white text-xs font-bold transition"
          >
            Browse Listings
          </Link>
        </div>
      </div>
    );
  }

  const saved = isSaved(property.id);
  const mapQuery = property.lat && property.lng
    ? `${property.lat},${property.lng}`
    : encodeURIComponent(property.address || `${property.location}, ${property.city}`);
  const googleMapsUrl = property.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  const openWhatsApp = () => {
    const rawNumber = agency?.whatsapp || '919876543210';
    const cleanNumber = rawNumber.replace(/[^0-9]/g, '');
    const text = encodeURIComponent(
      `Hello ${agency?.agencyName || 'Apex Realty'}, I am inquiring about "${property.title}" (Price: ₹${property.price_lakhs} Lakhs, Location: ${property.location}, ${property.city}). Please share more details and arrange a visit.`
    );
    window.open(`https://wa.me/${cleanNumber}?text=${text}`, '_blank');
  };

  return (
    <>
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      
      {/* Top Navigation Back Button & Brochure Button */}
      <div className="flex items-center justify-between">
        <Link to="/properties" className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-400 hover:text-white transition">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Property Listings</span>
        </Link>
        
        <button
          onClick={() => setBrochureOpen(true)}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 hover:text-white transition shadow-sm"
        >
          <Download className="w-4 h-4 text-blue-400" />
          <span>Download Investment Flyer (PDF)</span>
        </button>
      </div>

      {/* Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-600/90 text-white">
              {property.city}
            </span>
            {property.ai_rating != null && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 border border-purple-500/30 text-purple-300">
                AI Rating {property.ai_rating} / 10
              </span>
            )}
            {property.images?.length > 0 && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-300 flex items-center space-x-1 border border-slate-700">
                <Camera className="w-3 h-3" />
                <span>{property.images.length} photo{property.images.length === 1 ? '' : 's'}</span>
              </span>
            )}
          </div>
          <h1 className="text-3xl font-extrabold text-white">{property.title}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <p className="text-xs text-slate-400 flex items-center space-x-1">
              <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
              <span>{property.address}</span>
            </p>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-300 hover:text-white text-xs font-semibold transition"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Open in Google Maps</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* Price & Wishlist CTA */}
        <div className="flex items-center space-x-4">
          <div>
            <span className="text-xs text-slate-400 block">List Price</span>
            <span className="text-3xl font-black text-white">₹{property.price_lakhs} Lakhs</span>
          </div>
          <button
            onClick={() => toggleWishlist(property.id)}
            title={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-pressed={saved}
            className={`p-3 rounded-2xl border transition ${saved ? 'bg-blue-600 border-blue-500 text-white' : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'}`}
          >
            <Bookmark className={`w-6 h-6 ${saved ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      {/* Image Gallery */}
      <div className="space-y-3">
        {mainImg ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`${secondaryImg ? 'md:col-span-2' : 'md:col-span-3'} h-96 rounded-2xl overflow-hidden bg-slate-900 relative`}>
              <img
                src={mainImg}
                alt={property.title}
                onError={() => setMainImg('')}
                className="w-full h-full object-cover"
              />
            </div>
            {secondaryImg && (
              <div className="h-96 rounded-2xl overflow-hidden bg-slate-900 hidden md:block relative">
                <img
                  src={secondaryImg}
                  alt={`${property.title} — second view`}
                  onError={() => setSecondaryImg('')}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="h-64 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col items-center justify-center space-y-2">
            <Camera className="w-8 h-8 text-slate-600" />
            <p className="text-xs text-slate-500">No photos provided for this listing</p>
          </div>
        )}
      </div>

      {/* Specs Grid */}
      <div className="glass-card rounded-2xl p-6 grid grid-cols-2 sm:grid-cols-4 gap-6 text-slate-200">
        <div>
          <span className="text-xs text-slate-400 block">Bedrooms</span>
          <span className="text-lg font-bold flex items-center space-x-2 mt-1">
            <Bed className="w-5 h-5 text-blue-400" />
            <span>{property.bedrooms} BHK</span>
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 block">Bathrooms</span>
          <span className="text-lg font-bold flex items-center space-x-2 mt-1">
            <Bath className="w-5 h-5 text-blue-400" />
            <span>{property.bathrooms} Baths</span>
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 block">Super Built-up Area</span>
          <span className="text-lg font-bold flex items-center space-x-2 mt-1">
            <Maximize2 className="w-5 h-5 text-blue-400" />
            <span>{property.area_sqft} sq.ft.</span>
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 block">Property Age</span>
          <span className="text-lg font-bold flex items-center space-x-2 mt-1">
            <Calendar className="w-5 h-5 text-blue-400" />
            <span>{property.age_years === 0 ? 'Brand New' : `${property.age_years} yrs old`}</span>
          </span>
        </div>
      </div>

      {/* Main Content Layout (2 Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">

        {/* Left 2 Cols: Details, Amenities, Maps */}
        <div className="lg:col-span-2 space-y-8">
          
          <div className="glass-card rounded-2xl p-6 space-y-6">
            <h3 className="text-lg font-bold text-white">Property Overview</h3>
            <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-line">
              {property.description || 'No detailed description was provided for this property.'}
            </p>

            {property.amenities?.length > 0 && (
              <>
                <h4 className="text-sm font-bold text-white pt-4">Amenities & Features</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {property.amenities.map((item, idx) => (
                    <div key={idx} className="flex items-center space-x-2 text-xs text-slate-300 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="truncate">{item}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* AI Investment Highlight */}
            {property.roi_5y_pct != null && (
              <div className="p-4 rounded-xl bg-gradient-to-r from-blue-900/30 to-indigo-900/30 border border-blue-500/30 flex items-center justify-between">
                <div>
                  <span className="text-xs text-blue-300 font-semibold block">AI 5-Year Capital Growth Forecast</span>
                  <span className="text-lg font-extrabold text-emerald-400">+{property.roi_5y_pct}% Expected ROI</span>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Predicted 5Y Value: ₹{property.predicted_price_5y ? `${property.predicted_price_5y} Lakhs` : 'Strong Growth'}
                  </p>
                </div>
                <button
                  onClick={() => setBrochureOpen(true)}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition"
                >
                  View Full ROI Report
                </button>
              </div>
            )}

            {property.documents?.length > 0 && (
              <>
                <h4 className="text-sm font-bold text-white pt-4">Seller-Provided Documents</h4>
                <div className="flex flex-wrap gap-3">
                  {property.documents.map((doc, idx) => (
                    <div key={idx} className="flex items-center space-x-2 bg-blue-950/40 border border-blue-500/30 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-400">
                      <FileText className="w-4 h-4" />
                      <span>{doc.name || doc}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          <FacilityDistanceMap lat={property.lat} lng={property.lng} title={property.title} facilities={property.nearby_facilities} />
          <CrimeHeatMap crimeScore={property.crime_score} city={property.city} location={property.location} />

        </div>

        {/* Right Sidebar: Agency & Agent Lead Desk */}
        <div className="space-y-6">
          
          {/* VIP Booking & Inquiry Desk */}
          <div className="glass-card rounded-2xl p-6 space-y-4 border border-blue-500/30 bg-gradient-to-b from-blue-950/20 to-slate-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                {agency?.agencyName || 'Agency'} Consultation Desk
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            </div>

            <h3 className="text-base font-bold text-white">Interested in this property?</h3>
            <p className="text-xs text-slate-300">
              Schedule a verified private site tour or connect directly with our assigned property advisor.
            </p>

            <div className="space-y-2.5 pt-2">
              <button
                onClick={() => setLeadModalOpen(true)}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-blue-500/25 transition flex items-center justify-center space-x-2"
              >
                <Calendar className="w-4 h-4" />
                <span>Schedule Private Site Tour</span>
              </button>

              <button
                onClick={openWhatsApp}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 transition flex items-center justify-center space-x-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat Instantly on WhatsApp</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800">
              <button
                onClick={() => setBrochureOpen(true)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-semibold text-xs transition flex items-center justify-center space-x-2"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" />
                <span>Export PDF Investment Brochure</span>
              </button>
            </div>
          </div>

          {/* Assigned Advisor / Seller Information Card */}
          <div className="glass-card rounded-2xl p-6 space-y-4 border border-slate-800">
            <h3 className="text-base font-bold text-white">Assigned Property Advisor</h3>

            <div className="flex items-center space-x-3 pt-1">
              <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white text-lg shadow-md">
                {(property.seller?.name || agency?.agencyName || 'A')[0]}
              </div>
              <div>
                <span className="block font-bold text-white text-sm">
                  {property.seller?.name || `${agency?.agencyName || 'Apex'} Senior Specialist`}
                </span>
                <span className="block text-xs text-blue-400 font-medium">Verified Property Consultant</span>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
              <a
                href={`tel:${property.seller?.phone || agency?.phone || '+919876543210'}`}
                className="flex items-center space-x-2 hover:text-white transition p-2 rounded-lg bg-slate-900/60 border border-slate-800"
              >
                <Phone className="w-4 h-4 text-blue-400" />
                <span>{property.seller?.phone || agency?.phone || '+91 98765 43210'}</span>
              </a>

              <a
                href={`mailto:${property.seller?.email || agency?.email || 'contact@apexrealty.com'}`}
                className="flex items-center space-x-2 hover:text-white transition p-2 rounded-lg bg-slate-900/60 border border-slate-800 break-all"
              >
                <Mail className="w-4 h-4 text-blue-400 shrink-0" />
                <span>{property.seller?.email || agency?.email || 'contact@apexrealty.com'}</span>
              </a>
            </div>

            {property.sellerId && (
              <button
                onClick={() => setChatOpen(true)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition flex items-center justify-center space-x-2"
              >
                <MessageSquare className="w-4 h-4 text-blue-400" />
                <span>Send Platform Message</span>
              </button>
            )}
          </div>

          <EMICalculator defaultPropertyPriceLakhs={property.price_lakhs} />
        </div>

      </div>

    </div>

    {/* Lead Capture Modal */}
    <LeadCaptureModal
      isOpen={leadModalOpen}
      onClose={() => setLeadModalOpen(false)}
      property={property}
    />

    {/* Branded Investment Brochure Generator / Print View */}
    <BrochureGenerator
      isOpen={brochureOpen}
      onClose={() => setBrochureOpen(false)}
      property={property}
    />

    {/* Chat Modal */}
    {chatOpen && (
      <ChatModal property={property} onClose={() => setChatOpen(false)} />
    )}
    </>
  );
}

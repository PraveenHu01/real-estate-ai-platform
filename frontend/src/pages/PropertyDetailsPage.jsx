import React, { useCallback, useEffect, useState, useContext } from 'react';
import { useParams, Link } from 'react-router-dom';
import FacilityDistanceMap from '../components/FacilityDistanceMap';
import CrimeHeatMap from '../components/CrimeHeatMap';
import EMICalculator from '../components/EMICalculator';
import ChatModal from '../components/ChatModal';
import { WishlistContext } from '../context/WishlistContext';
import {
  MapPin, Bed, Bath, Maximize2, Calendar, TrendingUp,
  FileText, MessageSquare, Phone, Mail, Bookmark, CheckCircle2, ArrowLeft,
  ExternalLink, Camera, AlertCircle, Loader2,
} from 'lucide-react';
import api from '../services/api';

// Photos are whatever the seller uploaded. Two stock Unsplash apartments used
// to stand in when a listing had none — and again whenever an image failed to
// load — so an unrelated flat was shown as this property, captioned "Verified
// Real Listing Photos".

export default function PropertyDetailsPage() {
  const { id } = useParams();
  const [property, setProperty] = useState(null);
  const [status, setStatus] = useState('loading');   // loading | ready | missing | error
  const [error, setError] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const [mainImg, setMainImg] = useState('');
  const [secondaryImg, setSecondaryImg] = useState('');
  const { toggleWishlist, isSaved } = useContext(WishlistContext);

  // A failed or missing lookup used to render a complete invented listing —
  // 2BHK in MP Nagar, ₹58.5 lakhs, "Rajesh Sharma" as the verified owner, two
  // named ownership documents. Someone following a dead link was shown a
  // property with contact details and could try to buy it.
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

  return (
    <>
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      
      {/* Top Navigation Back Button */}
      <Link to="/properties" className="inline-flex items-center space-x-2 text-xs font-semibold text-slate-400 hover:text-white transition">
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Property Listings</span>
      </Link>

      {/* Hero Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-600/90 text-white">
              {property.city}
            </span>
            {/* Both of these only appear when there is something behind them.
                The rating used to fall back to a literal 9.1, and the photo
                badge claimed the images were "verified" no matter what — it was
                shown even when the photos were the stock stand-ins. */}
            {property.ai_rating != null && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/20 border border-purple-500/30 text-purple-300">
                AI Rating {property.ai_rating} / 10
              </span>
            )}
            {property.images?.length > 0 && (
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-800 text-slate-300 flex items-center space-x-1 border border-slate-700">
                <Camera className="w-3 h-3" />
                <span>{property.images.length} seller photo{property.images.length === 1 ? '' : 's'}</span>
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

      {/* Image Gallery. An empty state where there is no photo, rather than
          somebody else's apartment. onError blanks the slot for the same
          reason — a broken URL used to be replaced with a stock photo and
          relabelled an "AI render". */}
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
          <span className="text-xs text-slate-400 block">Area</span>
          <span className="text-lg font-bold flex items-center space-x-2 mt-1">
            <Maximize2 className="w-5 h-5 text-blue-400" />
            <span>{property.area_sqft} sq.ft</span>
          </span>
        </div>
        <div>
          <span className="text-xs text-slate-400 block">Property Age</span>
          <span className="text-lg font-bold flex items-center space-x-2 mt-1">
            <Calendar className="w-5 h-5 text-blue-400" />
            <span>{property.age_years} Years</span>
          </span>
        </div>
      </div>

      {/* AI Investment Analysis Card */}
      <div className="glass-card rounded-2xl p-6 space-y-4 border-l-4 border-l-emerald-500">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">AI 5-Year Investment &amp; ROI Forecast</h3>
            <p className="text-xs text-slate-400">Scikit-Learn Machine Learning Capital Growth Model</p>
          </div>
        </div>

        {/* Projections exist only when the ML service has actually scored this
            listing. The three cards below used to invent them: predicted value
            fell back to price × 1.45, ROI to a literal +44.4%, and the risk
            rating was the hardcoded string "Low Risk" for every property on the
            platform regardless of anything. */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2">
          <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400">Asking Price</span>
            <span className="block text-xl font-bold text-white mt-1">₹{property.price_lakhs} Lakhs</span>
          </div>
          <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400">Projected (5 Years)</span>
            <span className={`block text-xl font-bold mt-1 ${property.predicted_price_5y != null ? 'text-emerald-400' : 'text-slate-500'}`}>
              {property.predicted_price_5y != null ? `₹${property.predicted_price_5y} Lakhs` : 'Not yet scored'}
            </span>
          </div>
          <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400">Projected ROI</span>
            <span className={`block text-xl font-bold mt-1 ${property.roi_5y_pct != null ? 'text-emerald-400' : 'text-slate-500'}`}>
              {property.roi_5y_pct != null ? `+${property.roi_5y_pct}%` : 'Not yet scored'}
            </span>
          </div>
          <div className="bg-slate-900/90 p-4 rounded-xl border border-slate-800">
            <span className="text-xs text-slate-400">Neighbourhood Crime Score</span>
            <span className={`block text-xl font-bold mt-1 ${property.crime_score != null ? 'text-blue-400' : 'text-slate-500'}`}>
              {property.crime_score != null ? `${property.crime_score} / 10` : 'Not available'}
            </span>
          </div>
        </div>
      </div>

      {/* Description & Amenities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        <div className="lg:col-span-2 space-y-8">
          
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">Property Overview</h3>
            <p className="text-sm text-slate-300 leading-relaxed">{property.description}</p>
            
            {property.amenities?.length > 0 && (
              <>
                <h4 className="text-sm font-bold text-white pt-4">Amenities &amp; Facilities</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs text-slate-300">
                  {property.amenities.map((amenity) => (
                    <div key={amenity} className="flex items-center space-x-2 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{amenity}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Documents are uploaded by the seller and nobody on this platform
                checks them, so the heading no longer says "Verified". The
                section is hidden entirely when none were provided, instead of
                leaving a heading over empty space. */}
            {property.documents?.length > 0 && (
              <>
                <h4 className="text-sm font-bold text-white pt-4">Seller-Provided Documents</h4>
                <p className="text-[10px] text-slate-500">Uploaded by the seller and not independently verified.</p>
                <div className="flex flex-wrap gap-3">
                  {property.documents.map((doc, idx) => (
                    <div key={idx} className="flex items-center space-x-2 bg-blue-950/40 border border-blue-500/30 px-3.5 py-2 rounded-xl text-xs font-semibold text-blue-400">
                      <FileText className="w-4 h-4" />
                      <span>{doc}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Map & Facility Radius */}
          <FacilityDistanceMap lat={property.lat} lng={property.lng} title={property.title} facilities={property.nearby_facilities} />

          {/* Crime & Safety Analysis */}
          <CrimeHeatMap crimeScore={property.crime_score} city={property.city} location={property.location} />

        </div>

        {/* Seller Info Sidebar */}
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-6 space-y-4 border border-slate-800">
            <h3 className="text-base font-bold text-white">Seller Information</h3>

            {/* Nothing here is invented any more. The name used to fall back to
                "Rajesh Sharma", the phone to +91 98930 12345, the email to
                seller@realestateai.com — and every seller was labelled a
                "Verified Property Owner" without any verification existing. */}
            {property.seller?.name ? (
              <>
                <div className="flex items-center space-x-3 pt-2">
                  <div className="w-12 h-12 rounded-full bg-blue-600 flex items-center justify-center font-bold text-white text-lg">
                    {property.seller.name[0]}
                  </div>
                  <div>
                    <span className="block font-bold text-white text-sm">{property.seller.name}</span>
                    <span className="block text-xs text-slate-400">Listed this property</span>
                  </div>
                </div>

                {(property.seller.phone || property.seller.email) && (
                  <div className="space-y-2 text-xs text-slate-300 pt-2 border-t border-slate-800">
                    {property.seller.phone && (
                      <a href={`tel:${property.seller.phone}`} className="flex items-center space-x-2 hover:text-white transition">
                        <Phone className="w-4 h-4 text-slate-400" />
                        <span>{property.seller.phone}</span>
                      </a>
                    )}
                    {property.seller.email && (
                      <a href={`mailto:${property.seller.email}`} className="flex items-center space-x-2 hover:text-white transition break-all">
                        <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{property.seller.email}</span>
                      </a>
                    )}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-400 pt-1">
                This listing is part of the curated catalogue and has no seller account attached,
                so there are no contact details to show.
              </p>
            )}

            {/* Only offered when there is somebody on the other end — the API
                rejects a message to a listing with no seller account. */}
            {property.sellerId && (
              <button
                onClick={() => setChatOpen(true)}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg glow-blue transition flex items-center justify-center space-x-2"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Message Seller</span>
              </button>
            )}
          </div>

          <EMICalculator defaultPropertyPriceLakhs={property.price_lakhs} />
        </div>

      </div>

    </div>

    {/* Chat Modal */}
    {chatOpen && (
      <ChatModal property={property} onClose={() => setChatOpen(false)} />
    )}
    </>
  );
}

import React, { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { WishlistContext } from '../context/WishlistContext';
import { safetyBand } from './CrimeHeatMap';
import { Bookmark, MapPin, Bed, Bath, Maximize2, TrendingUp, Star, Sparkles, ExternalLink, Camera } from 'lucide-react';

export default function PropertyCard({ property }) {
  const { toggleWishlist, isSaved } = useContext(WishlistContext);
  // A listing with no photo shows a placeholder, not a stock apartment. This
  // used to fall back to a fixed Unsplash flat, and onError swapped in a second
  // one and relabelled the card "AI Concept" — so an unrelated building was
  // presented as this property, under a badge reading "Real Photos".
  const [imgSrc, setImgSrc] = useState(property.images?.[0] || '');

  const saved = isSaved(property.id);
  const band = safetyBand(property.crime_score);

  const priceDisplay = property.price_lakhs >= 100
    ? `₹${(property.price_lakhs / 100).toFixed(2)} Cr`
    : `₹${property.price_lakhs} Lakhs`;

  // Guarded: area_sqft of 0 or missing used to render "₹Infinity / sq.ft".
  const perSqft = property.area_sqft > 0
    ? Math.round((property.price_lakhs * 100000) / property.area_sqft)
    : null;

  const mapQuery = property.lat && property.lng
    ? `${property.lat},${property.lng}`
    : encodeURIComponent(property.address || `${property.location}, ${property.city}`);
  const googleMapsUrl = property.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${mapQuery}`;

  return (
    <div className="glass-card rounded-2xl overflow-hidden group hover:border-slate-700 transition-all duration-300 flex flex-col justify-between hover:-translate-y-1">
      <div>
        {/* Card Header Image */}
        <div className="relative h-52 overflow-hidden bg-slate-900">
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={property.title}
              onError={() => setImgSrc('')}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center space-y-1.5 text-slate-600">
              <Camera className="w-7 h-7" />
              <span className="text-[10px] font-semibold">No photo provided</span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-black/30 pointer-events-none" />

          {/* Badges Overlay */}
          <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-600/90 text-white backdrop-blur-md">
              {property.city}
            </span>
            {/* `modelled` is a real flag set by the recommendation engine for
                markets with no live inventory. The badge it replaces was driven
                by `image_type`, which the listings API does not return at all,
                so every card unconditionally claimed "Real Photos". */}
            {property.modelled && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-600 text-white backdrop-blur-md flex items-center space-x-1 border border-purple-400/40">
                <Sparkles className="w-2.5 h-2.5" />
                <span>Modelled estimate</span>
              </span>
            )}
            {property.isFeatured && (
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-amber-700 to-orange-700 text-white backdrop-blur-md flex items-center space-x-1">
                <Star className="w-3 h-3 fill-current" />
                <span>Featured</span>
              </span>
            )}
          </div>

          {/* Wishlist Button */}
          <button
            onClick={(e) => { e.preventDefault(); toggleWishlist(property.id); }}
            title={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-pressed={saved}
            className={`absolute top-3 right-3 p-2 rounded-full backdrop-blur-md transition ${saved ? 'bg-blue-600 text-white' : 'bg-slate-900/60 text-slate-300 hover:text-white'}`}
          >
            <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
          </button>

          {/* Price Tag Overlay */}
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
            <div className="rounded-lg bg-slate-900/90 px-2.5 py-1">
              <span className="text-xl font-black text-white">{priceDisplay}</span>
              {perSqft && (
                <span className="block text-[11px] text-slate-300 font-medium">₹{perSqft} / sq.ft</span>
              )}
            </div>
            {/* `!= null` rather than a truthy check, so a genuine 0% ROI shows
                as 0% instead of vanishing. */}
            {property.roi_5y_pct != null && (
              <div className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950 border border-emerald-500/40 text-emerald-400 font-bold text-xs flex items-center space-x-1 backdrop-blur-md">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>{property.roi_5y_pct > 0 ? '+' : ''}{property.roi_5y_pct}% (5Y)</span>
              </div>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-3">
          <Link to={`/property/${property.id}`} className="block">
            <h3 className="text-base font-bold text-white group-hover:text-blue-400 transition line-clamp-1">
              {property.title}
            </h3>
          </Link>

          <div className="flex items-center justify-between text-xs text-slate-400">
            <p className="flex items-center space-x-1 truncate max-w-[75%]">
              <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span className="truncate">{property.location}, {property.city}</span>
            </p>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center space-x-1 text-[11px] font-semibold text-blue-400 hover:text-blue-300 hover:underline shrink-0"
              title="Open location in Google Maps"
            >
              <span>Map</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {/* Specs */}
          <div className="grid grid-cols-3 gap-2 py-2 border-y border-slate-800/80 text-xs text-slate-300">
            <div className="flex items-center space-x-1.5">
              <Bed className="w-4 h-4 text-slate-400" />
              <span>{property.bedrooms} Beds</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <Bath className="w-4 h-4 text-slate-400" />
              <span>{property.bathrooms} Baths</span>
            </div>
            <div className="flex items-center space-x-1.5">
              <Maximize2 className="w-4 h-4 text-slate-400" />
              <span>{property.area_sqft} sqft</span>
            </div>
          </div>

          {/* AI Metrics Bar. Both halves only appear when there is a real figure
              behind them.
              The safety label used to read `crime_score ? 'High' : 'Safe'`,
              which is wrong in both branches: it said "Safe" precisely when
              there was no data, and "High" for every scored listing no matter
              how bad the score was. Lower crime_score means safer, so the band
              now comes from the same thresholds CrimeHeatMap uses.
              The rating used to fall back to a literal 9.1 out of 10. */}
          {(band || property.ai_rating != null) && (
            <div className="flex items-center justify-between text-xs pt-1">
              {band ? (
                <div className={`flex items-center space-x-1 ${band.color}`}>
                  <band.Icon className="w-4 h-4" />
                  <span className="text-slate-400">
                    Safety: <strong className={band.color}>{band.label}</strong>
                  </span>
                </div>
              ) : <span />}
              {property.ai_rating != null && (
                <div className="px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/30 text-purple-300 font-bold text-[11px]">
                  AI Rating {property.ai_rating}/10
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Card Action Footer */}
      <div className="p-4 pt-0 border-t border-slate-800/40">
        <Link
          to={`/property/${property.id}`}
          className="w-full py-2.5 rounded-xl bg-slate-800/80 hover:bg-blue-600 text-slate-200 hover:text-white font-semibold text-xs transition flex items-center justify-center space-x-2"
        >
          <span>View Property &amp; AI Forecast</span>
        </Link>
      </div>
    </div>
  );
}

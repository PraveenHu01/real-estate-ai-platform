import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PropertyCard from '../components/PropertyCard';
import EMICalculator from '../components/EMICalculator';
import {
  Sparkles, TrendingUp, ShieldCheck, Search, ArrowRight,
  MapPin, BarChart3, AlertCircle, Loader2, Building,
} from 'lucide-react';
import api from '../services/api';

const FEATURED_COUNT = 6;

export default function Home() {
  const [properties, setProperties] = useState([]);
  const [status, setStatus] = useState('loading');   // loading | ready | error
  const [selectedCity, setSelectedCity] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  // Cities that actually have listings, so a pill never leads to an empty
  // grid. This was a hardcoded array of six city names.
  const [cities, setCities] = useState(['All']);

  useEffect(() => {
    api.get('/properties/cities')
      .then((res) => setCities(['All', ...(res.data.cities || []).map((c) => c.city)]))
      .catch(() => setCities(['All']));
  }, []);

  // The catch here used to substitute three invented listings with Unsplash
  // photos and made-up ROI figures, so a failed request looked like a working
  // homepage advertising properties that do not exist.
  const fetchProperties = useCallback(() => {
    setStatus('loading');
    // Ask for six, rather than fetching a whole page and slicing it here.
    api.get('/properties', { params: { city: selectedCity, limit: FEATURED_COUNT } })
      .then((res) => { setProperties(res.data.properties || []); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, [selectedCity]);

  useEffect(fetchProperties, [fetchProperties]);

  return (
    <div className="space-y-20 pb-16 max-w-full overflow-x-hidden">
      
      {/* Hero Section */}
      <section className="relative pt-12 pb-20 overflow-hidden">
        {/* Glowing Ambient Background Orbs */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-blue-600/20 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 right-10 w-[400px] h-[300px] bg-purple-600/15 rounded-full blur-[100px] pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 text-center space-y-8">
          
          {/* Badge */}
          <div className="inline-flex items-center space-x-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-widest backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Real Estate Investment Engine 2026</span>
          </div>

          {/* Headline */}
          <h1 className="text-4xl sm:text-6xl font-black text-white tracking-tight leading-tight max-w-4xl mx-auto">
            Invest Smarter with <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">AI Price Prediction</span> &amp; ROI Analytics
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Predict property prices using Scikit-Learn Random Forest models, analyze 5-year expected returns, evaluate neighborhood crime scores, and discover high-yielding properties in Bhopal, Indore, Bengaluru, Mumbai, &amp; Delhi.
          </p>

          {/* Search Bar Widget */}
          <div className="max-w-3xl mx-auto glass-card p-3 rounded-2xl shadow-2xl border border-slate-700/80">
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="flex-1 flex items-center space-x-2 bg-slate-900/90 px-4 py-3 rounded-xl border border-slate-800 w-full">
                <Search className="w-5 h-5 text-slate-400" />
                <input 
                  type="text" 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search locality, city, or society (e.g. MP Nagar Bhopal)..."
                  className="bg-transparent text-sm text-white placeholder-slate-400 w-full focus:outline-none"
                />
              </div>

              <Link
                to={`/properties?search=${encodeURIComponent(searchQuery)}`}
                className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-sm shadow-lg glow-blue transition flex items-center justify-center space-x-2"
              >
                <span>Search Properties</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Quick City Selector Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <span className="text-xs font-semibold text-slate-400 mr-2 flex items-center">
              <MapPin className="w-3.5 h-3.5 mr-1 text-blue-400" /> Select City:
            </span>
            {cities.map((city) => (
              <button
                key={city}
                onClick={() => setSelectedCity(city)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition ${
                  selectedCity === city
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                {city}
              </button>
            ))}
          </div>

        </div>
      </section>

      {/* Feature Highlights Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          <div className="glass-card rounded-2xl p-6 space-y-3 border-l-4 border-l-blue-500">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">AI Price Prediction ⭐⭐⭐⭐⭐</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Trained on Indian city metrics using Random Forest regression. Estimates realistic property market values based on location, area, floor, age, and parking.
            </p>
            <Link to="/price-predictor" className="inline-flex items-center space-x-1 text-xs font-bold text-blue-400 hover:text-blue-300">
              <span>Try Price Predictor</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-3 border-l-4 border-l-emerald-500">
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-400">
              <BarChart3 className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Investment ROI Forecast</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Calculate projected property value growth across 1-year, 3-year, and 5-year horizons with expected compound ROI % and AI risk scoring.
            </p>
            <Link to="/investment-analysis" className="inline-flex items-center space-x-1 text-xs font-bold text-emerald-400 hover:text-emerald-300">
              <span>Analyze Growth</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-3 border-l-4 border-l-purple-500">
            <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white">Crime &amp; Facility Radius</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Auto-calculate exact walking/driving distance to schools, metro stations, hospitals, and check localized safety index scores.
            </p>
            <Link to="/ai-recommendations" className="inline-flex items-center space-x-1 text-xs font-bold text-purple-400 hover:text-purple-300">
              <span>Smart Recommend</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

        </div>
      </section>

      {/* Featured Properties Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            {/* Says what the query actually does. This was "Top Investment
                Properties ... rated highest for capital appreciation &
                neighborhood safety", but the listings come back newest-first —
                no ranking of any kind was applied. */}
            <h2 className="text-2xl font-bold text-white">
              Latest Listings{selectedCity !== 'All' && ` in ${selectedCity}`}
            </h2>
            <p className="text-xs text-slate-400">The most recently approved properties on the platform</p>
          </div>
          <Link to="/properties" className="text-sm font-semibold text-blue-400 hover:text-blue-300 flex items-center space-x-1">
            <span>View All Listings</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {status === 'loading' ? (
          <div className="py-16 text-center space-y-3">
            <Loader2 className="w-7 h-7 text-blue-400 mx-auto animate-spin" />
            <p className="text-xs text-slate-400">Loading listings...</p>
          </div>
        ) : status === 'error' ? (
          <div className="glass-card rounded-2xl p-12 text-center space-y-4">
            <AlertCircle className="w-9 h-9 text-red-400 mx-auto" />
            <h3 className="text-base font-bold text-white">Could Not Load Listings</h3>
            <p className="text-xs text-slate-400">Something went wrong reaching the catalogue.</p>
            <button
              type="button"
              onClick={fetchProperties}
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition"
            >
              Try Again
            </button>
          </div>
        ) : properties.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center space-y-3">
            <Building className="w-10 h-10 text-slate-600 mx-auto" />
            <h3 className="text-base font-bold text-white">
              No listings {selectedCity === 'All' ? 'yet' : `in ${selectedCity} yet`}
            </h3>
            <p className="text-xs text-slate-400">
              {selectedCity === 'All'
                ? 'Approved listings appear here as sellers post them.'
                : 'Try another city, or browse all listings.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {properties.map((prop) => (
              <PropertyCard key={prop.id} property={prop} />
            ))}
          </div>
        )}
      </section>

      {/* Mortgage & EMI Tool embedded */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <EMICalculator defaultPropertyPriceLakhs={65} />
      </section>

    </div>
  );
}

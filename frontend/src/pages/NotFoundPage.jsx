import React from 'react';
import { Link } from 'react-router-dom';
import { Compass, Home, Building2, Search } from 'lucide-react';

// Without a catch-all route, any typo'd or stale URL rendered an empty <main>
// between the navbar and footer — no message, no way back, and indistinguishable
// from a page that failed to load.
export default function NotFoundPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center space-y-6">
      <div className="w-16 h-16 rounded-2xl bg-blue-600/20 text-blue-400 flex items-center justify-center mx-auto">
        <Compass className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <p className="text-5xl font-black text-white">404</p>
        <h1 className="text-xl font-bold text-white">We couldn&apos;t find that page</h1>
        <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          The link may be out of date, or the property listing it pointed to may have been
          removed. Everything below still works.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg transition"
        >
          <Home className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
        <Link
          to="/properties"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-blue-500 text-slate-200 text-xs font-bold transition"
        >
          <Search className="w-4 h-4" />
          <span>Browse Properties</span>
        </Link>
        <Link
          to="/price-predictor"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-blue-500 text-slate-200 text-xs font-bold transition"
        >
          <Building2 className="w-4 h-4" />
          <span>Price Predictor</span>
        </Link>
      </div>
    </div>
  );
}

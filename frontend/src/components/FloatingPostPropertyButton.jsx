import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PlusCircle, Building } from 'lucide-react';

export default function FloatingPostPropertyButton() {
  const location = useLocation();

  // Hide the floating button if already on the Add Property creation page
  if (location.pathname === '/add-property') {
    return null;
  }

  return (
    <div className="fixed bottom-6 right-6 z-40">
      <Link
        to="/add-property"
        className="group px-5 py-3.5 rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-2xl hover:shadow-blue-500/40 hover:scale-105 active:scale-95 transition-all duration-200 flex items-center space-x-2.5 border border-blue-400/30 glow-blue backdrop-blur-sm"
        title="Post your property for free with AI valuation"
        aria-label="Post Property"
      >
        <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center group-hover:rotate-90 transition-transform duration-300">
          <PlusCircle className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-bold tracking-tight text-white pr-1">
          Post Property
        </span>
      </Link>
    </div>
  );
}

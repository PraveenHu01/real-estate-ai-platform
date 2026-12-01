import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, Sparkles, Shield, Cpu, ExternalLink, Phone, Mail, MapPin, PlusCircle, ArrowRight, UploadCloud } from 'lucide-react';
import { useAgency } from '../context/AgencyContext';

export default function Footer() {
  const { agency } = useAgency();

  return (
    <footer className="border-t border-slate-800/80 bg-slate-950 text-slate-400 mt-20">
      {/* Top Action Banner: Post Property CTA */}
      <div className="border-b border-slate-800/60 bg-gradient-to-r from-blue-950/40 via-slate-900/60 to-indigo-950/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-1 text-center md:text-left">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-[11px] font-bold text-blue-400">
                <Sparkles className="w-3 h-3 text-blue-400" />
                <span>Zero Listing Fees • Instant AI Valuation</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                Want to Sell or Rent Your Property?
              </h3>
              <p className="text-xs text-slate-400 max-w-xl">
                List your residential or commercial property on InvestAI. Reach thousands of verified buyers with automated 5-year ROI forecasts and price analytics.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <Link
                to="/add-property"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-lg shadow-blue-500/25 transition-all transform hover:-translate-y-0.5"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Post Property Free</span>
                <ArrowRight className="w-3.5 h-3.5 ml-0.5" />
              </Link>
              <Link
                to="/my-listings"
                className="inline-flex items-center gap-1.5 px-4 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-bold transition"
              >
                <span>My Listings</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden shadow-lg border border-blue-500/30">
                <img src="/logo.png" alt="InvestAI Logo" className="w-full h-full object-cover" />
              </div>
              <span className="text-xl font-bold tracking-tight whitespace-nowrap"><span className="text-black dark:text-white">Invest</span><span className="text-[#92400e] dark:text-[#facc15]">AI</span></span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Next-generation AI-powered real estate investment platform delivering machine learning price predictions, 5-year ROI forecasts, and verified property advisory.
            </p>
            {agency?.licenseNumber && (
              <div className="text-[11px] font-semibold text-blue-400 bg-blue-950/40 border border-blue-900/50 px-2.5 py-1 rounded-md inline-block">
                Registered: {agency.licenseNumber}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Agency Desk</h4>
            <ul className="space-y-2.5 text-xs">
              <li className="flex items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <a href={`tel:${agency?.phone || '+91 98765 43210'}`} className="hover:text-white transition">
                  {agency?.phone || '+91 98765 43210'}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <a href={`mailto:${agency?.email || 'contact@apexrealty.com'}`} className="hover:text-white transition break-all">
                  {agency?.email || 'contact@apexrealty.com'}
                </a>
              </li>
              <li className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <span>{agency?.address || 'Gurugram & National Network'}</span>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Quick Links</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/add-property" className="text-blue-400 hover:text-blue-300 font-semibold transition flex items-center gap-1.5"><PlusCircle className="w-3 h-3" /> Post New Property</Link></li>
              <li><Link to="/my-listings" className="hover:text-white transition">My Listed Properties</Link></li>
              <li><Link to="/price-predictor" className="hover:text-blue-400 transition">Random Forest Price Predictor</Link></li>
              <li><Link to="/investment-analysis" className="hover:text-emerald-400 transition">5-Year CAGR & ROI Forecast</Link></li>
              <li><Link to="/ai-recommendations" className="hover:text-purple-400 transition">Lifestyle Proximity Matcher</Link></li>
              <li><Link to="/compare" className="hover:text-blue-400 transition">Side-by-Side Property Comparator</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Supported Markets</h4>
            <ul className="space-y-2 text-xs">
              <li><span className="text-slate-300 font-medium">Bhopal</span> (MP Nagar, Arera Colony, Kolar)</li>
              <li><span className="text-slate-300 font-medium">Indore</span> (Vijay Nagar, Palasia, AB Road)</li>
              <li><span className="text-slate-300 font-medium">Bengaluru</span> (Indiranagar, Whitefield, HSR)</li>
              <li><span className="text-slate-300 font-medium">Mumbai</span> (Bandra West, Powai, Andheri)</li>
              <li><span className="text-slate-300 font-medium">Gurugram / NCR</span> (Cyber City, Golf Course)</li>
            </ul>
          </div>

        </div>

        <div className="border-t border-slate-900 mt-10 pt-6 flex flex-col md:flex-row items-center justify-between text-xs text-slate-500">
          <p>© 2026 {agency?.agencyName || 'InvestAI'}. AI Real Estate Platform Suite.</p>
          <div className="flex space-x-4 mt-4 md:mt-0">
            <span className="flex items-center space-x-1 text-slate-400">
              <Cpu className="w-3.5 h-3.5 text-blue-500" />
              <span>Brokerage Management Active</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}


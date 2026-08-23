import React from 'react';
import { Building2, Sparkles, Shield, Cpu, ExternalLink, Phone, Mail, MapPin } from 'lucide-react';
import { useAgency } from '../context/AgencyContext';

export default function Footer() {
  const { agency } = useAgency();

  return (
    <footer className="border-t border-slate-800/80 bg-slate-950 text-slate-400 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          
          <div className="space-y-4 md:col-span-1">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden shadow-lg border border-blue-500/30 bg-blue-600 flex items-center justify-center text-white font-bold text-lg">
                {agency?.logoUrl ? (
                  <img src={agency.logoUrl} alt={agency.agencyName} className="w-full h-full object-cover" />
                ) : (
                  '🏢'
                )}
              </div>
              <span className="text-xl font-bold text-white tracking-tight">
                {agency?.agencyName || 'InvestAI'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              {agency?.tagline || 'Next-generation AI-powered real estate investment platform delivering machine learning price predictions, 5-year ROI forecasts, and verified property advisory.'}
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
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">AI Features</h4>
            <ul className="space-y-2 text-xs">
              <li><a href="/price-predictor" className="hover:text-blue-400 transition">Random Forest Price Predictor</a></li>
              <li><a href="/investment-analysis" className="hover:text-emerald-400 transition">5-Year CAGR & ROI Forecast</a></li>
              <li><a href="/ai-recommendations" className="hover:text-purple-400 transition">Lifestyle Proximity Matcher</a></li>
              <li><a href="/compare" className="hover:text-blue-400 transition">Side-by-Side Property Comparator</a></li>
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


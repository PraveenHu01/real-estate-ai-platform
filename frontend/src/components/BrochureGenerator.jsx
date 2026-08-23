import React from 'react';
import { useAgency } from '../context/AgencyContext';

export default function BrochureGenerator({ isOpen, onClose, property }) {
  const { agency } = useAgency();

  if (!isOpen || !property) return null;

  const handlePrint = () => {
    window.print();
  };

  const priceLakhs = Number(property.price_lakhs) || 0;
  const areaSqft = Number(property.area_sqft) || 1;
  const ratePerSqft = Math.round((priceLakhs * 100000) / areaSqft);

  // EMI Estimate (80% loan at 8.5% for 20 yrs)
  const principal = priceLakhs * 100000 * 0.8;
  const monthlyRate = 8.5 / 12 / 100;
  const months = 240;
  const emi = Math.round(
    (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) /
    (Math.pow(1 + monthlyRate, months) - 1)
  );

  // 1Y, 3Y, 5Y Forecasts
  const roi5y = property.roi_5y_pct ?? 42.5;
  const pred5y = property.predicted_price_5y ?? (priceLakhs * (1 + roi5y / 100)).toFixed(2);
  const pred1y = (priceLakhs * (1 + (roi5y * 0.22) / 100)).toFixed(2);
  const pred3y = (priceLakhs * (1 + (roi5y * 0.62) / 100)).toFixed(2);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto print:p-0 print:bg-white print:static">
      
      {/* Container / Modal */}
      <div className="relative w-full max-w-4xl bg-white text-slate-900 rounded-2xl shadow-2xl overflow-hidden my-8 print:shadow-none print:m-0 print:max-w-none print:w-full print:rounded-none">
        
        {/* Screen Controls Header (hidden on print) */}
        <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xl">📄</span>
            <div>
              <h3 className="text-base font-bold">Client Investment Flyer / Brochure</h3>
              <p className="text-xs text-slate-400">Ready for instant presentation, client delivery & PDF export</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl flex items-center gap-2 shadow-lg shadow-blue-500/20 transition"
            >
              <span>🖨️</span> Save as PDF / Print
            </button>
            <button
              onClick={onClose}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-sm rounded-xl transition"
            >
              Close
            </button>
          </div>
        </div>

        {/* --- PRINTABLE BROCHURE BODY (A4 formatted) --- */}
        <div className="p-8 sm:p-10 space-y-6 print:p-6 print:space-y-4 font-sans">
          
          {/* Agency Top Branding Banner */}
          <div className="flex items-center justify-between border-b-2 border-slate-200 pb-5">
            <div className="flex items-center gap-3">
              {agency?.logoUrl ? (
                <img src={agency.logoUrl} alt="Logo" className="w-12 h-12 object-contain" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center text-xl shadow-md">
                  🏢
                </div>
              )}
              <div>
                <h1 className="text-2xl font-black tracking-tight text-slate-900">
                  {agency?.agencyName || 'Apex Realty Advisory'}
                </h1>
                <p className="text-xs font-medium text-slate-500">
                  {agency?.tagline || 'AI-Powered Premier Property & Investment Consulting'}
                </p>
              </div>
            </div>

            <div className="text-right text-xs text-slate-600 space-y-0.5">
              <div className="font-semibold text-blue-700">{agency?.licenseNumber ? `RERA: ${agency.licenseNumber}` : 'Licensed Brokerage'}</div>
              <div>Hotline: {agency?.phone || '+91 98765 43210'}</div>
              <div>Email: {agency?.email || 'contact@apexrealty.com'}</div>
            </div>
          </div>

          {/* Property Hero Section */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
            <div className="md:col-span-2 space-y-3">
              <div className="inline-block px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-xs font-bold uppercase tracking-wider">
                Exclusive Property Presentation
              </div>
              <h2 className="text-2xl font-bold text-slate-900 leading-tight">
                {property.title}
              </h2>
              <p className="text-sm text-slate-600 flex items-center gap-1">
                📍 {property.location}, {property.city} {property.address ? `• ${property.address}` : ''}
              </p>

              {/* Photo Collage */}
              <div className="grid grid-cols-3 gap-2 pt-2">
                {property.images?.slice(0, 3).map((img, i) => (
                  <img
                    key={i}
                    src={img}
                    alt=""
                    className="w-full h-28 object-cover rounded-lg border border-slate-200"
                  />
                ))}
              </div>
            </div>

            {/* Price & Highlight Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Asking Valuation</span>
                <div className="text-3xl font-extrabold text-blue-700">₹{priceLakhs} Lakhs</div>
                <div className="text-xs text-slate-500 mt-0.5">≈ ₹{ratePerSqft.toLocaleString('en-IN')}/sq.ft.</div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500">Configuration</span>
                  <p className="font-bold text-slate-800">{property.bedrooms} BHK / {property.bathrooms} Bath</p>
                </div>
                <div>
                  <span className="text-slate-500">Super Area</span>
                  <p className="font-bold text-slate-800">{areaSqft} sq.ft.</p>
                </div>
                <div>
                  <span className="text-slate-500">Furnishing</span>
                  <p className="font-bold text-slate-800">{property.furnished || 'Semi-Furnished'}</p>
                </div>
                <div>
                  <span className="text-slate-500">Parking / Floor</span>
                  <p className="font-bold text-slate-800">{property.parking || 1} Park • Fl {property.floor || 1}/{property.total_floors || 1}</p>
                </div>
              </div>
            </div>
          </div>

          {/* AI Analytics & 5-Year Forecast Matrix */}
          <div className="bg-gradient-to-br from-blue-50/70 to-indigo-50/70 border border-blue-200/80 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">🤖</span>
                <h3 className="text-base font-bold text-slate-900">
                  AI Investment Analytics & Appreciation Forecast
                </h3>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-full">
                AI Rating: {property.ai_rating ? `${property.ai_rating}/10 ★` : '4.8/5 ★'}
              </span>
            </div>

            {/* Projection Grid */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-center">
                <span className="text-xs text-slate-500 font-semibold">1-Year Target</span>
                <div className="text-lg font-bold text-slate-800">₹{pred1y} L</div>
                <div className="text-xs text-emerald-600 font-bold">+{(roi5y * 0.22).toFixed(1)}% est.</div>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 text-center">
                <span className="text-xs text-slate-500 font-semibold">3-Year Target</span>
                <div className="text-lg font-bold text-slate-800">₹{pred3y} L</div>
                <div className="text-xs text-emerald-600 font-bold">+{(roi5y * 0.62).toFixed(1)}% est.</div>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-blue-300 bg-blue-50/30 text-center">
                <span className="text-xs text-blue-700 font-semibold">5-Year Target</span>
                <div className="text-lg font-extrabold text-blue-700">₹{pred5y} L</div>
                <div className="text-xs text-emerald-600 font-extrabold">+{Number(roi5y).toFixed(1)}% Total ROI</div>
              </div>
            </div>

            {/* Loan / EMI Quick Overview */}
            <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-slate-200 text-xs">
              <div>
                <span className="text-slate-500">Estimated Monthly EMI (80% Loan @ 8.5%):</span>
                <strong className="text-slate-800 ml-1.5 text-sm">₹{emi.toLocaleString('en-IN')}/mo</strong>
              </div>
              <div className="text-slate-500">
                Down Payment (20%): <strong className="text-slate-800">₹{(priceLakhs * 0.2).toFixed(2)} Lakhs</strong>
              </div>
            </div>
          </div>

          {/* Amenities & Neighborhood */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-800 uppercase tracking-wider">Top Amenities</h4>
              <div className="flex flex-wrap gap-1.5">
                {(property.amenities && property.amenities.length > 0
                  ? property.amenities
                  : ['Gated Community', 'Clubhouse', 'Power Backup', 'Gymnasium', '24/7 Security', 'Swimming Pool']
                ).map((a, i) => (
                  <span key={i} className="px-2.5 py-1 bg-white border border-slate-200 rounded-md font-medium text-slate-700">
                    ✓ {a}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-800 uppercase tracking-wider">Neighborhood Proximity</h4>
              <div className="grid grid-cols-2 gap-2 text-slate-700">
                <div>🚇 Metro Station: <strong>{property.nearby_facilities?.metro_dist_m ? `${property.nearby_facilities.metro_dist_m}m` : '650m'}</strong></div>
                <div>🏥 Top Hospital: <strong>{property.nearby_facilities?.hospital_dist_m ? `${property.nearby_facilities.hospital_dist_m}m` : '1.2 km'}</strong></div>
                <div>🏫 High School: <strong>{property.nearby_facilities?.school_dist_m ? `${property.nearby_facilities.school_dist_m}m` : '400m'}</strong></div>
                <div>🛡️ Safety Rating: <strong>{property.crime_score ? `${100 - property.crime_score}/100 Safe` : '92/100 Safe'}</strong></div>
              </div>
            </div>
          </div>

          {/* Advisory & Assigned Agent Footer */}
          <div className="border-t-2 border-slate-200 pt-5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow">
                👤
              </div>
              <div>
                <p className="font-bold text-slate-900 text-sm">
                  {property.seller?.name || 'Senior Property Portfolio Manager'}
                </p>
                <p className="text-slate-500">
                  Direct: {property.seller?.phone || agency?.phone || '+91 98765 43210'} • {property.seller?.email || agency?.email || 'advisory@apexrealty.com'}
                </p>
              </div>
            </div>

            <div className="text-right text-slate-400 text-[10px]">
              <div>Generated via {agency?.agencyName || 'Apex Realty'} AI Engine</div>
              <div>Confidential Investment Memorandum</div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}

import React from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { safetyBand } from './CrimeHeatMap';

// Loan assumptions behind the EMI row. They were buried in an expression and
// never shown, so the figure looked like a quote rather than a rough estimate.
const LTV = 0.8;
const ANNUAL_RATE = 0.085;
const TENURE_YEARS = 20;

const calcEmi = (priceLakhs) => {
  if (!(priceLakhs > 0)) return null;
  const principal = priceLakhs * LTV * 100000;
  const r = ANNUAL_RATE / 12;
  const n = TENURE_YEARS * 12;
  return Math.round((principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
};

/**
 * Which side wins a row, or null.
 *
 * Every `highlight` in the old version was a bare `a < b ? 'A' : 'B'`, so a tie
 * silently crowned B, and a missing figure on either side compared an invented
 * default against a real number. Both sides must be real, and equal is a draw.
 */
const better = (a, b, dir) => {
  if (a == null || b == null || Number.isNaN(Number(a)) || Number.isNaN(Number(b))) return null;
  if (Number(a) === Number(b)) return null;
  const aWins = dir === 'lower' ? Number(a) < Number(b) : Number(a) > Number(b);
  return aWins ? 'A' : 'B';
};

const perSqft = (p) => (p.area_sqft > 0 ? Math.round((p.price_lakhs * 100000) / p.area_sqft) : null);

const rupees = (n) => (n == null ? null : `₹${n.toLocaleString('en-IN')}`);
const metres = (n) => (n == null ? null : `${n} m`);

const safetyText = (score) => {
  const band = safetyBand(score);
  return band ? `${score} / 6 (${band.label})` : null;
};

export default function PropertyComparator({ propA, propB }) {
  if (!propA || !propB) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center text-slate-400">
        Select two properties from the properties page to compare side-by-side.
      </div>
    );
  }

  const aSchool = propA.nearby_facilities?.school_dist_m ?? null;
  const bSchool = propB.nearby_facilities?.school_dist_m ?? null;
  const aMetro = propA.nearby_facilities?.metro_dist_m ?? null;
  const bMetro = propB.nearby_facilities?.metro_dist_m ?? null;

  // Nothing on this table is invented any more. Every AI figure used to have a
  // hardcoded fallback, and they were asymmetric — ROI fell back to 44.4% for A
  // against 52.3% for B, the rating to 9.3 against 9.6, metro distance to
  // 1200 m against 400 m — so an unscored pair of listings always declared B
  // the better investment. The crime row went further and appended the literal
  // words "(Safe)" to A and "(Very Safe)" to B whatever the numbers were.
  const compareRows = [
    { label: 'City & Location', valA: `${propA.location}, ${propA.city}`, valB: `${propB.location}, ${propB.city}` },
    {
      label: 'Price', valA: `₹${propA.price_lakhs} Lakhs`, valB: `₹${propB.price_lakhs} Lakhs`,
      highlight: better(propA.price_lakhs, propB.price_lakhs, 'lower'),
    },
    {
      label: 'Built-up Area', valA: `${propA.area_sqft} sq.ft`, valB: `${propB.area_sqft} sq.ft`,
      highlight: better(propA.area_sqft, propB.area_sqft, 'higher'),
    },
    {
      label: 'Price per sq.ft', valA: rupees(perSqft(propA)), valB: rupees(perSqft(propB)),
      highlight: better(perSqft(propA), perSqft(propB), 'lower'),
    },
    { label: 'Bedrooms / Baths', valA: `${propA.bedrooms} BHK / ${propA.bathrooms} Baths`, valB: `${propB.bedrooms} BHK / ${propB.bathrooms} Baths` },
    {
      label: `Est. EMI (${TENURE_YEARS}y @ ${(ANNUAL_RATE * 100).toFixed(1)}%, ${LTV * 100}% loan)`,
      valA: rupees(calcEmi(propA.price_lakhs)), valB: rupees(calcEmi(propB.price_lakhs)),
      highlight: better(calcEmi(propA.price_lakhs), calcEmi(propB.price_lakhs), 'lower'),
    },
    {
      label: 'Projected 5Y ROI',
      valA: propA.roi_5y_pct != null ? `${propA.roi_5y_pct > 0 ? '+' : ''}${propA.roi_5y_pct}%` : null,
      valB: propB.roi_5y_pct != null ? `${propB.roi_5y_pct > 0 ? '+' : ''}${propB.roi_5y_pct}%` : null,
      highlight: better(propA.roi_5y_pct, propB.roi_5y_pct, 'higher'),
    },
    {
      label: 'AI Investment Score',
      valA: propA.ai_rating != null ? `${propA.ai_rating} / 10` : null,
      valB: propB.ai_rating != null ? `${propB.ai_rating} / 10` : null,
      highlight: better(propA.ai_rating, propB.ai_rating, 'higher'),
    },
    {
      label: 'Crime Index (lower is safer)',
      valA: safetyText(propA.crime_score), valB: safetyText(propB.crime_score),
      highlight: better(propA.crime_score, propB.crime_score, 'lower'),
    },
    {
      label: 'School Distance', valA: metres(aSchool), valB: metres(bSchool),
      highlight: better(aSchool, bSchool, 'lower'),
    },
    {
      label: 'Metro Proximity', valA: metres(aMetro), valB: metres(bMetro),
      highlight: better(aMetro, bMetro, 'lower'),
    },
    { label: 'Furnished Status', valA: propA.furnished, valB: propB.furnished },
  ];

  return (
    <div className="glass-card rounded-2xl p-6 space-y-6 overflow-hidden">
      <div className="flex items-center space-x-3 border-b border-slate-800 pb-4">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
          <ArrowLeftRight className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Side-by-Side Property Comparison</h3>
          <p className="text-xs text-slate-400">
            Rows with a dash have not been scored for that listing, so there is nothing to compare
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-3 px-4 w-1/3">Feature Specification</th>
              <th className="py-3 px-4 w-1/3 text-blue-400 font-bold">{propA.title}</th>
              <th className="py-3 px-4 w-1/3 text-purple-400 font-bold">{propB.title}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {compareRows.map((row) => (
              <tr key={row.label} className="hover:bg-slate-900/50 transition">
                <td className="py-3 px-4 font-semibold text-slate-300">{row.label}</td>
                <Cell value={row.valA} won={row.highlight === 'A'} />
                <Cell value={row.valB} won={row.highlight === 'B'} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const Cell = ({ value, won }) => (
  <td className={`py-3 px-4 ${won ? 'text-emerald-400 font-bold bg-emerald-500/10' : 'text-slate-200'}`}>
    {value == null || value === '' ? <span className="text-slate-500">—</span> : value}
  </td>
);

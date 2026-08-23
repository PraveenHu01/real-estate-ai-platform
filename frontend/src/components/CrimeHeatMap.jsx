import React from 'react';
import { ShieldCheck, ShieldAlert, ShieldQuestion, Info } from 'lucide-react';

// crime_score is a *city-level* assumption, not a measurement of this street.
// It comes from backend/utils/cityProfiles.js, which documents the scale as
// "1.0 safest .. 6.0 least safe" — so the old "/ 10" labels and the
// crimeScore/10 progress bar were both scaled against the wrong maximum.
const SCALE_MIN = 1;
const SCALE_MAX = 6;

/**
 * Shared safety band for a crime score. Exported so the card, the comparison
 * table and anywhere else all read the same thresholds off one definition
 * instead of each inventing its own.
 *
 * Returns null when there is no score — callers must render "unknown" rather
 * than guessing a band.
 */
export function safetyBand(score) {
  const n = Number(score);
  if (score == null || Number.isNaN(n)) return null;
  if (n > 4.0) return { label: 'Higher Risk', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30', Icon: ShieldAlert };
  if (n > 3.0) return { label: 'Moderate', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30', Icon: ShieldCheck };
  return { label: 'Safer', color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30', Icon: ShieldCheck };
}

// No default props any more. This component used to default to crimeScore 2.2
// in "MP Nagar, Bhopal", so a listing with no safety data at all rendered a
// specific, confident, invented score for somebody else's neighbourhood.
export default function CrimeHeatMap({ crimeScore, city, location }) {
  const band = safetyBand(crimeScore);

  if (!band) {
    return (
      <div className="glass-card rounded-2xl p-6 space-y-3">
        <h3 className="text-lg font-bold text-white flex items-center space-x-2">
          <ShieldQuestion className="w-5 h-5 text-slate-400" />
          <span>Neighbourhood Safety</span>
        </h3>
        <p className="text-xs text-slate-400">
          No safety score has been calculated for this listing yet, so there is nothing to show here.
        </p>
      </div>
    );
  }

  const score = Number(crimeScore);
  // Position on the 1..6 scale, not score/10.
  const fill = Math.min(100, Math.max(0, ((score - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100));
  const area = [location, city].filter(Boolean).join(', ');

  return (
    <div className="glass-card rounded-2xl p-6 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center space-x-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${band.bg} ${band.color}`}>
            <band.Icon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Neighbourhood Safety Estimate</h3>
            {/* Says where the number is actually from. The old subtitle claimed
                it was an "AI Safety Rating based on localized municipal crime
                index & patrol density" — there is no municipal data source and
                no patrol data anywhere in this platform. */}
            <p className="text-xs text-slate-400">
              City-level estimate used by the pricing model{city ? ` for ${city}` : ''}
            </p>
          </div>
        </div>

        <div className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${band.bg} ${band.color}`}>
          {band.label}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Score */}
        <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-2">
          <span className="text-xs text-slate-400 font-medium">Crime Index Score</span>
          <div className="text-2xl font-black text-white">
            {score} <span className="text-xs font-normal text-slate-400">/ {SCALE_MAX}</span>
          </div>
          <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
            <div style={{ width: `${fill}%` }} className="bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500 h-full" />
          </div>
          <span className="text-[11px] text-slate-400 block pt-1">
            {SCALE_MIN} is safest, {SCALE_MAX} is least safe — lower is better
          </span>
        </div>

        {/* Provenance. The card this replaces listed "Gated Society Patrol",
            "Low Theft Index Area" and "Emergency Response < 8 mins" with green
            ticks on every single property on the platform, none of it checked
            against anything, alongside an invented second "AI Safety Score". */}
        <div className="bg-slate-900/90 rounded-xl p-4 border border-slate-800 space-y-2">
          <span className="text-xs text-slate-400 font-medium flex items-center space-x-1.5">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>How to read this</span>
          </span>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            This is a broad estimate for {city || 'the city'} as a whole and one of the inputs to the
            price model{area ? <> — it is not a measurement of {area} specifically</> : null}. It is not
            official crime data, so check the area yourself before you buy.
          </p>
        </div>
      </div>
    </div>
  );
}

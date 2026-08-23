import React, { useEffect, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend,
} from 'recharts';
import { BarChart3, TrendingUp, MapPin, Users, Building, AlertCircle, Loader2 } from 'lucide-react';
import api from '../services/api';

// Line colours, applied in order to whichever cities the API returns. The chart
// used to hardcode Bhopal/Indore/Bengaluru as dataKeys, so it drew flat empty
// lines for cities with no listings and hid every other city that had them.
const SERIES_COLORS = ['#3b82f6', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444'];
const AXIS = { stroke: '#64748b', fontSize: 12 };
const TOOLTIP = {
  contentStyle: { backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.5rem', color: '#fff' },
};

export default function AnalyticsPage() {
  // No seeded numbers. This page used to initialise state with five years of
  // invented price history and a made-up user-growth curve, then quietly keep
  // showing them whenever the API failed — so the charts were labelled
  // "real-time market trends" and were nothing of the kind.
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const load = () => {
    setStatus('loading');
    api.get('/analytics')
      .then((res) => { setData(res.data); setStatus('ready'); })
      .catch((err) => {
        setError(err.response?.data?.message || 'Could not load analytics.');
        setStatus('error');
      });
  };

  useEffect(load, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">

      <div className="flex items-center space-x-3 border-b border-slate-800 pb-6">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center">
          <BarChart3 className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-3xl font-black text-white">Platform &amp; Market Analytics</h1>
          <p className="text-xs text-slate-400">
            Computed from live listings on this platform
            {data?.generatedAt && <> &middot; updated {new Date(data.generatedAt).toLocaleString()}</>}
          </p>
        </div>
      </div>

      {status === 'loading' ? (
        <Panel>
          <Loader2 className="w-7 h-7 text-blue-400 mx-auto animate-spin" />
          <p className="text-xs text-slate-400">Crunching the numbers...</p>
        </Panel>
      ) : status === 'error' ? (
        <Panel>
          <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
          <h3 className="text-base font-bold text-white">Analytics Unavailable</h3>
          <p className="text-xs text-slate-400">{error}</p>
          <button type="button" onClick={load} className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition">
            Try Again
          </button>
        </Panel>
      ) : !data.propertiesByCity?.length ? (
        <Panel>
          <Building className="w-9 h-9 text-slate-600 mx-auto" />
          <h3 className="text-base font-bold text-white">No Listings Yet</h3>
          <p className="text-xs text-slate-400">
            These charts fill in as properties are listed and approved.
          </p>
        </Panel>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

          {/* Listings per city */}
          <Card icon={<Building className="w-4 h-4 text-blue-400" />} title="Listings by City">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.propertiesByCity}>
                <XAxis dataKey="city" {...AXIS} />
                <YAxis {...AXIS} allowDecimals={false} />
                <Tooltip {...TOOLTIP} />
                <Bar dataKey="count" name="Listings" fill="#3b82f6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Asking-price trend. Needs at least two years to be a trend at all;
              until then it says so instead of drawing a single dot. */}
          <Card
            icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
            title="Avg Asking Price (₹ Lakhs)"
            note={data.priceTrendBasis}
          >
            {(data.priceTrendsYearly?.length || 0) < 2 ? (
              <Empty>Not enough history yet — this needs listings from more than one year.</Empty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.priceTrendsYearly}>
                  <XAxis dataKey="year" {...AXIS} />
                  <YAxis {...AXIS} />
                  <Tooltip {...TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {(data.trendCities || []).map((city, i) => (
                    <Line
                      key={city}
                      type="monotone"
                      dataKey={city}
                      stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
                      strokeWidth={3}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>

          {/* Configuration mix */}
          <Card icon={<BarChart3 className="w-4 h-4 text-amber-400" />} title="Configuration Mix">
            {!data.propertyCategories?.length ? (
              <Empty>No approved listings to break down yet.</Empty>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.propertyCategories} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {data.propertyCategories.map((entry, i) => (
                      <Cell key={entry.name} fill={SERIES_COLORS[i % SERIES_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip {...TOOLTIP} formatter={(v, n) => [`${v}%`, n]} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Card>

          {/* Localities by listing count — deliberately not called "most
              searched", because nothing on this platform counts searches. */}
          <Card icon={<MapPin className="w-4 h-4 text-purple-400" />} title="Localities with the Most Listings">
            {!data.topLocalities?.length ? (
              <Empty>No localities to rank yet.</Empty>
            ) : (
              <ul className="h-full overflow-y-auto space-y-2 pr-1">
                {data.topLocalities.map((l) => (
                  <li key={l.location} className="flex items-center justify-between text-xs border-b border-slate-800/60 pb-1.5">
                    <span className="text-slate-300 truncate pr-3">{l.location}</span>
                    <span className="text-slate-400 font-semibold shrink-0">{l.count}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Admin only — the API omits this series for everyone else. */}
          {data.userRegistrationsMonthly && (
            <Card icon={<Users className="w-4 h-4 text-purple-400" />} title="Sign-ups (Last 12 Months)">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.userRegistrationsMonthly}>
                  <XAxis dataKey="month" {...AXIS} />
                  <YAxis {...AXIS} allowDecimals={false} />
                  <Tooltip {...TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="buyers" name="Buyers" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="sellers" name="Sellers" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}

        </div>
      )}

    </div>
  );
}

const Panel = ({ children }) => (
  <div className="glass-card rounded-2xl p-16 text-center space-y-4">{children}</div>
);

const Card = ({ icon, title, note, children }) => (
  <div className="glass-card p-6 rounded-2xl space-y-3">
    <div>
      <h3 className="text-sm font-bold text-white flex items-center space-x-2">
        {icon}<span>{title}</span>
      </h3>
      {note && <p className="text-[10px] text-slate-500 pt-1">{note}</p>}
    </div>
    <div className="h-64 w-full">{children}</div>
  </div>
);

const Empty = ({ children }) => (
  <div className="h-full flex items-center justify-center text-center px-6">
    <p className="text-xs text-slate-500">{children}</p>
  </div>
);

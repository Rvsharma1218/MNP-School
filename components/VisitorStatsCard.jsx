'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Globe, Eye, Users, TrendingUp, RefreshCw, ExternalLink } from 'lucide-react';

export default function VisitorStatsCard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch('/api/site-visits', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json?.success) setData(json);
      }
    } catch (_) {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadStats(false);
  }, [loadStats]);

  const series = data?.last7DaysSeries || [];
  const maxBar = Math.max(1, ...series.map(d => Math.max(d.visits || 0, d.pageViews || 0)));

  return (
    <div className="bg-white rounded-2xl border border-[#c8c4d5]/60 shadow-2xs p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-[#1f108e] flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-[#0b1c30]">
                Website Visitors & Traffic
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200">
                GA4 + Vercel Active
              </span>
            </div>
            <p className="text-[11px] text-[#777584] font-medium">
              Live public visitor counter · Measurement ID <span className="font-bold text-[#0b1c30]">G-QEDYFV1K5R</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => loadStats(true)}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <a
            href="https://analytics.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-[#1f108e] text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <span>Google Analytics</span>
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="https://vercel.com/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <span>Vercel Analytics</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-20 rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-blue-50/70 border border-blue-200/70 p-3">
              <div className="flex items-center justify-between text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                <span>Today Visitors</span>
                <Users className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl sm:text-2xl font-black text-[#0b1c30] mt-1">
                {(data?.todayVisits || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-medium text-[#464553]">
                {(data?.todayPageViews || 0).toLocaleString('en-IN')} page views today
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                <span>Yesterday</span>
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl sm:text-2xl font-black text-[#0b1c30] mt-1">
                {(data?.yesterdayVisits || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-medium text-[#464553]">
                {(data?.yesterdayPageViews || 0).toLocaleString('en-IN')} page views
              </div>
            </div>

            <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-3">
              <div className="flex items-center justify-between text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
                <span>Last 7 Days</span>
                <Globe className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl sm:text-2xl font-black text-[#0b1c30] mt-1">
                {(data?.last7DaysVisits || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-medium text-[#464553]">
                {(data?.last7DaysPageViews || 0).toLocaleString('en-IN')} views (7d)
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3">
              <div className="flex items-center justify-between text-[10px] font-bold text-amber-700 uppercase tracking-wider">
                <span>Total All-Time</span>
                <Eye className="w-3.5 h-3.5" />
              </div>
              <div className="text-xl sm:text-2xl font-black text-[#0b1c30] mt-1">
                {(data?.totalVisits || 0).toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] font-medium text-[#464553]">
                {(data?.totalPageViews || 0).toLocaleString('en-IN')} total page views
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {/* Last 7 Days Bar Chart */}
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-[#0b1c30]">Last 7 Days Visitors (IST)</span>
                <span className="text-[10px] font-semibold text-[#777584]">Sessions vs Views</span>
              </div>
              <div className="flex items-end justify-between gap-2 h-24 pt-2">
                {series.map(item => {
                  const vPct = Math.max(6, Math.round(((item.visits || 0) / maxBar) * 100));
                  const pPct = Math.max(6, Math.round(((item.pageViews || 0) / maxBar) * 100));
                  return (
                    <div
                      key={item.date}
                      title={`${item.date}: ${item.visits} visitors, ${item.pageViews} views`}
                      className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                    >
                      <div className="w-full flex items-end justify-center gap-1 h-16">
                        <div
                          className="w-2.5 sm:w-3 rounded-t bg-[#1f108e] transition-all"
                          style={{ height: `${item.visits > 0 ? vPct : 4}%`, opacity: item.visits > 0 ? 1 : 0.25 }}
                        />
                        <div
                          className="w-2.5 sm:w-3 rounded-t bg-amber-400 transition-all"
                          style={{ height: `${item.pageViews > 0 ? pPct : 4}%`, opacity: item.pageViews > 0 ? 1 : 0.25 }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-[#464553]">{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Most Visited Pages */}
            <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 p-3 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-[#0b1c30]">Top Visited Public Pages</span>
                <span className="text-[10px] font-semibold text-[#777584]">All-time hits</span>
              </div>
              {data?.topPages?.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {data.topPages.map(p => (
                    <div
                      key={p.page}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#0b1c30] flex items-center gap-2"
                    >
                      <span>{p.label}</span>
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-[#1f108e] text-[10px] font-black">
                        {p.count.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#777584] py-4">
                  Public page visits will populate here automatically as parents & visitors browse the website.
                </p>
              )}
              <p className="text-[10px] text-[#777584] mt-2">
                Note: Bots and internal teacher/admin dashboard clicks are excluded automatically.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

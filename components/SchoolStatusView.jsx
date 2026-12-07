'use client';

import React, { useMemo } from 'react';
import {
  Activity,
  Users,
  GraduationCap,
  CalendarCheck,
  IndianRupee,
  AlertCircle,
  CheckCircle2,
  Printer,
  Bus,
  Globe,
  FileSpreadsheet,
  ArrowRight,
} from 'lucide-react';
import { calculateStudentFeeMetrics, useSchoolStore } from '../lib/store';

export default function SchoolStatusView() {
  const {
    students,
    teachers,
    payments,
    attendance,
    teacherAttendance,
    settings,
    stats,
    navigate,
  } = useSchoolStore();

  const todayKey = new Date().toISOString().split('T')[0];

  const statusMetrics = useMemo(() => {
    const todayAtt = attendance?.[todayKey] || {};
    let presentStudents = 0;
    let absentStudents = 0;
    Object.values(todayAtt).forEach((val) => {
      if (val === 'present') presentStudents++;
      else if (val === 'absent') absentStudents++;
    });

    const tAttToday = teacherAttendance?.[todayKey] || {};
    const activeTeachers = (teachers || []).filter((t) => t.active !== false);
    const presentTeachers = Object.values(tAttToday).filter((v) => v === 'present' || v === 'P').length || activeTeachers.length;

    let todayCollection = 0;
    let totalCollected = 0;
    (payments || []).forEach((p) => {
      const amt = Number(p.amount) || 0;
      totalCollected += amt;
      const d = String(p.paymentDate || p.createdAt || '');
      if (d.startsWith(todayKey)) todayCollection += amt;
    });

    let totalDue = 0;
    let totalExpected = 0;
    let defaulters = 0;
    (students || []).forEach((s) => {
      const m = calculateStudentFeeMetrics(s, payments);
      totalExpected += Number(m.setTotalFees) || 0;
      const due = Number(m.currentDue) || 0;
      totalDue += due;
      if (due > 0) defaulters++;
    });

    const attPct = students.length > 0 ? Math.round((presentStudents / students.length) * 100) : 0;
    const colRatio = totalExpected > 0 ? Math.min(100, Math.round((totalCollected / totalExpected) * 100)) : 0;

    return {
      presentStudents,
      absentStudents,
      attPct,
      totalTeachers: (teachers || []).length,
      activeTeachers: activeTeachers.length,
      presentTeachers,
      todayCollection,
      totalCollected,
      totalDue,
      defaulters,
      colRatio,
    };
  }, [students, teachers, payments, attendance, teacherAttendance, todayKey]);

  return (
    <div className="space-y-6">
      {/* Live Operational Header */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-[#0c2340] via-[#1f108e] to-[#1e293b] text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>LIVE CAMPUS OPERATIONAL STATUS</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black">
            {settings?.instituteName || settings?.schoolName || 'School Daily Status'}
          </h1>
          <p className="text-xs text-indigo-200">
            Date: {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} • Session {settings?.currentSession || '2026-27'} • Sync Active
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-2 shadow-md cursor-pointer self-start sm:self-auto"
        >
          <Printer className="w-4 h-4" />
          <span>Print Daily Status</span>
        </button>
      </div>

      {/* Campus KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-text-secondary">
            <span>Total Students</span>
            <Users className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-black text-text">{stats?.totalStudents ?? students.length}</div>
          <div className="text-[11px] text-emerald-600 font-semibold">
            {statusMetrics.presentStudents} Present • {statusMetrics.absentStudents} Absent today
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-text-secondary">
            <span>Today&apos;s Attendance</span>
            <CalendarCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-600">{statusMetrics.attPct}%</div>
          <div className="w-full h-1.5 bg-surface2 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${statusMetrics.attPct}%` }} />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-text-secondary">
            <span>Teachers / Staff</span>
            <GraduationCap className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-text">{statusMetrics.activeTeachers} / {statusMetrics.totalTeachers}</div>
          <div className="text-[11px] text-text-secondary font-semibold">
            {statusMetrics.presentTeachers} active in portal today
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-card border border-border space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-text-secondary">
            <span>Today&apos;s Collection</span>
            <IndianRupee className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-600">₹{statusMetrics.todayCollection.toLocaleString('en-IN')}</div>
          <div className="text-[11px] text-text-secondary font-semibold">
            All-Time: ₹{statusMetrics.totalCollected.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Financial Health Card */}
      <div className="p-5 rounded-2xl bg-card border border-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-text flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            <span>Academic &amp; Fee Collection Progress</span>
          </h3>
          <span className="text-xs font-black text-primary">{statusMetrics.colRatio}% Collected</span>
        </div>
        <div className="w-full h-2.5 bg-surface2 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-primary to-emerald-500 rounded-full" style={{ width: `${statusMetrics.colRatio}%` }} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
            <span className="font-bold text-emerald-700 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Collected</span>
            <span className="font-black text-emerald-700">₹{statusMetrics.totalCollected.toLocaleString('en-IN')}</span>
          </div>
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-between">
            <span className="font-bold text-rose-700 flex items-center gap-1.5"><AlertCircle className="w-4 h-4" /> Pending Dues</span>
            <span className="font-black text-rose-700">₹{statusMetrics.totalDue.toLocaleString('en-IN')}</span>
          </div>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between">
            <span className="font-bold text-amber-700">Fee Defaulters</span>
            <span className="font-black text-amber-700">{statusMetrics.defaulters} Students</span>
          </div>
        </div>
      </div>

      {/* Quick Module Shortcuts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Transport & Bus Routes', desc: 'Manage stops, drivers & bus fees', route: '/transport', icon: Bus, color: 'text-teal-600 bg-teal-500/10' },
          { label: 'Live Website CMS', desc: 'Edit homepage banners, gallery & staff', route: '/website-cms', icon: Globe, color: 'text-amber-600 bg-amber-500/10' },
          { label: 'Reports & Backup Hub', desc: 'Full Excel/PDF reports & data backup', route: '/reports', icon: FileSpreadsheet, color: 'text-primary bg-primary/10' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.route}
              type="button"
              onClick={() => navigate(card.route)}
              className="p-4 rounded-2xl bg-card border border-border hover:border-primary/40 text-left flex items-center gap-3 cursor-pointer transition-all"
            >
              <div className={`p-2.5 rounded-xl ${card.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-bold text-xs text-text">{card.label}</div>
                <div className="text-[11px] text-text-secondary truncate">{card.desc}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-text-muted" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

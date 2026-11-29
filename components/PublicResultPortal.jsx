'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Award, Search, Download, Printer, FileText, CheckCircle2, AlertCircle,
  Phone, Hash, GraduationCap, ExternalLink, RefreshCw, Sparkles, BookOpen,
  ShieldCheck, Lock, Calendar
} from 'lucide-react';
import {
  createSingleResultPDFDoc,
  exportSingleResultPDF,
  printSingleResultPDF,
  createSingleAdmitCardPDFDoc,
  exportSingleAdmitCardPDF,
  printSingleAdmitCardPDF,
  isPrePrimaryClass,
  parseCleanClassAndSection
} from '../lib/exportUtils';
import { PageBanner } from './PublicPages';

const DEFAULT_RELEASED = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const ALL_SCHOOL_CLASSES = ['Nursery', 'LKG', 'UKG', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export default function PublicResultPortal({
  mode = 'result', // 'result' | 'admit-card'
  isHi = false,
  schoolName = 'Mission Navodaya Public School',
  primaryPhone = '8603481865',
  schoolId = 'SCHOOL_007'
}) {
  const isAdmitMode = mode === 'admit-card';
  const [releasedClasses, setReleasedClasses] = useState(DEFAULT_RELEASED);
  const [availableExams, setAvailableExams] = useState([]);

  const [className, setClassName] = useState(isAdmitMode ? 'Nursery' : '1st');
  const [rollNumber, setRollNumber] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [selectedExamFilter, setSelectedExamFilter] = useState('all');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [foundData, setFoundData] = useState(null);
  const [activeResultIdx, setActiveResultIdx] = useState(0);

  const [pdfBlobUrl, setPdfBlobUrl] = useState('');
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const prevUrlRef = useRef('');

  useEffect(() => {
    let mounted = true;
    const endpoint = isAdmitMode
      ? `/api/public-admit-card?schoolId=${encodeURIComponent(schoolId)}`
      : `/api/public-result?schoolId=${encodeURIComponent(schoolId)}`;

    fetch(endpoint)
      .then(r => r.json())
      .then(data => {
        if (!mounted || !data?.success) return;
        if (!isAdmitMode && Array.isArray(data.releasedClasses) && data.releasedClasses.length > 0) {
          setReleasedClasses(data.releasedClasses);
          setClassName(prev => data.releasedClasses.includes(prev) ? prev : data.releasedClasses[0]);
        }
        if (Array.isArray(data.exams)) {
          setAvailableExams(
            data.exams.map(ex => (typeof ex === 'string' ? ex : ex?.title)).filter(Boolean)
          );
        }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [schoolId, isAdmitMode]);

  useEffect(() => {
    return () => {
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
    };
  }, []);

  const buildPdfPreview = async (payload, idx) => {
    setPdfGenerating(true);
    try {
      let doc;
      if (isAdmitMode) {
        doc = await createSingleAdmitCardPDFDoc(
          payload.student,
          payload.settings,
          payload.timetable,
          payload.examTitle
        );
      } else {
        const res = payload.results[idx] || payload.results[0];
        doc = await createSingleResultPDFDoc(res, payload.student, payload.settings);
      }
      const blob = doc.output('blob');
      const nextUrl = URL.createObjectURL(blob);
      if (prevUrlRef.current) URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = nextUrl;
      setPdfBlobUrl(nextUrl);
    } catch (e) {
      console.error('PDF preview generation error:', e);
      setPdfBlobUrl('');
    } finally {
      setPdfGenerating(false);
    }
  };

  useEffect(() => {
    if (!foundData) return;
    if (!isAdmitMode && !foundData.results?.length) return;
    buildPdfPreview(foundData, activeResultIdx);
  }, [foundData, activeResultIdx, isAdmitMode]);

  const isClassAllowed = (cls) => {
    if (isAdmitMode) return true;
    return releasedClasses.some(c => c.toLowerCase() === String(cls || '').toLowerCase());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!isClassAllowed(className)) {
      setErrorMsg(
        isHi
          ? `कक्षा ${className} का परीक्षा परिणाम अभी जारी नहीं हुआ है। अभी केवल कक्षा ${releasedClasses.join(', ')} का परिणाम जारी किया गया है।`
          : `Results for Class ${className} are not released yet. Currently released: Classes ${releasedClasses.join(', ')}.`
      );
      return;
    }

    const cleanPhone = phoneNumber.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      setErrorMsg(isHi ? 'कृपया 10 अंकों का पंजीकृत मोबाइल नंबर दर्ज करें।' : 'Please enter a valid 10-digit registered mobile number.');
      return;
    }
    if (!rollNumber.trim()) {
      setErrorMsg(isHi ? 'कृपया विद्यार्थी का रोल नंबर दर्ज करें।' : 'Please enter student roll number.');
      return;
    }

    setLoading(true);
    try {
      const apiPath = isAdmitMode ? '/api/public-admit-card' : '/api/public-result';
      const resp = await fetch(apiPath, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId,
          className,
          rollNumber: rollNumber.trim(),
          phoneNumber: cleanPhone,
          examName: selectedExamFilter,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.success) {
        setErrorMsg(data?.error || (isHi ? 'रिकॉर्ड नहीं मिला। कृपया विवरण जांचें।' : 'Record not found. Please check your details.'));
        setFoundData(null);
        return;
      }
      setFoundData(data);
      setActiveResultIdx(0);
    } catch (err) {
      setErrorMsg(isHi ? 'सर्वर से जुड़ने में समस्या हुई। कृपया पुनः प्रयास करें।' : 'Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFoundData(null);
    setErrorMsg('');
    if (prevUrlRef.current) {
      URL.revokeObjectURL(prevUrlRef.current);
      prevUrlRef.current = '';
    }
    setPdfBlobUrl('');
  };

  const activeResult = !isAdmitMode ? (foundData?.results?.[activeResultIdx] || foundData?.results?.[0]) : null;

  const handleDownloadPdf = () => {
    if (!foundData) return;
    if (isAdmitMode) {
      exportSingleAdmitCardPDF(foundData.student, foundData.settings, foundData.timetable, foundData.examTitle);
    } else if (activeResult) {
      exportSingleResultPDF(activeResult, foundData.student, foundData.settings);
    }
  };

  const handlePrintPdf = () => {
    if (!foundData) return;
    if (isAdmitMode) {
      printSingleAdmitCardPDF(foundData.student, foundData.settings, foundData.timetable, foundData.examTitle);
    } else if (activeResult) {
      printSingleResultPDF(activeResult, foundData.student, foundData.settings);
    }
  };

  return (
    <div className="w-full space-y-8 sm:space-y-12 pb-16">
      <PageBanner
        title={
          isAdmitMode
            ? (isHi ? 'प्रवेश पत्र (Admit Card) डाउनलोड पोर्टल' : 'Official Exam Admit Card Portal')
            : (isHi ? 'ऑनलाइन परीक्षा परिणाम पोर्टल (2026)' : 'Official Online Exam Result Portal')
        }
        subtitle={
          isAdmitMode
            ? (isHi
                ? 'विद्यार्थी की कक्षा, रोल नंबर और पंजीकृत मोबाइल नंबर भरकर मूल प्रवेश पत्र (Admit Card) PDF देखें और डाउनलोड करें।'
                : 'Enter Class, Roll Number & Registered Phone Number to view and download the official stamped Exam Admit Card PDF.')
            : (isHi
                ? `कक्षा ${releasedClasses.join(', ')} के परीक्षा परिणाम घोषित हो चुके हैं। अपनी कक्षा, रोल नंबर और मोबाइल नंबर भरकर मूल मार्कशीट PDF देखें और डाउनलोड करें।`
                : `Results for Classes ${releasedClasses.join(', ')} have been released! Enter Class, Roll Number & Registered Phone to view and download the official Marksheet PDF.`)
        }
        breadcrumb={isAdmitMode ? (isHi ? 'प्रवेश पत्र डाउनलोड' : 'Admit Card') : (isHi ? 'परीक्षा परिणाम' : 'Check Result')}
        isHi={isHi}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">

        {/* Live Released Strip — Shown ONLY for Results (never for Admit Card) */}
        {!isAdmitMode && (
          <div className="rounded-2xl bg-gradient-to-r from-[#091A32] via-[#102747] to-[#1E3A8A] p-4 sm:p-5 text-white border border-amber-400/30 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F4B323] text-[#091A32] flex items-center justify-center shrink-0 shadow-md">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-black tracking-wide flex flex-wrap items-center gap-2">
                  <span>{isHi ? 'परिणाम घोषित: कक्षा 1 से 6 तक' : 'RESULT RELEASED: CLASSES 1st TO 6th'}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-black uppercase animate-pulse">
                    LIVE NOW
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 mt-1">
                  {isHi
                    ? 'अन्य कक्षाओं (Nursery–UKG, 7th–8th) के परिणाम तैयार होते ही इसी पोर्टल पर उपलब्ध होंगे।'
                    : 'Remaining classes (Nursery–UKG & 7th–8th) will unlock here automatically once published.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {releasedClasses.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => { setClassName(c); setErrorMsg(''); }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                    className === c && !foundData
                      ? 'bg-[#F4B323] text-[#091A32] shadow-sm'
                      : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                  }`}
                >
                  {c} ✓
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 1: Verification Form OR Step 2: Original PDF Preview & Download */}
        {!foundData ? (
          <div className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-6 py-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {isAdmitMode ? <FileText className="w-5 h-5 text-[#1F108E]" /> : <Award className="w-5 h-5 text-[#1F108E]" />}
                <div>
                  <h2 className="text-base font-black text-[#0c2340]">
                    {isAdmitMode
                      ? (isHi ? 'अपना प्रवेश पत्र (Admit Card) डाउनलोड करें' : 'Download Admit Card PDF')
                      : (isHi ? 'अपना परीक्षा परिणाम खोजें' : 'Verify Student Details')}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {isHi ? 'क्लास, रोल नंबर और स्कूल में दर्ज मोबाइल नंबर भरें' : 'Enter Class, Roll Number & Registered Phone Number'}
                  </p>
                </div>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-red-800 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#14243B] mb-1.5">
                  {isHi ? 'कक्षा चुनें (Class) *' : 'Select Class *'}
                </label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <select
                    value={className}
                    onChange={(e) => { setClassName(e.target.value); setErrorMsg(''); }}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-[#14243B] focus:outline-none focus:ring-2 focus:ring-[#1F108E]/20 focus:border-[#1F108E] cursor-pointer"
                  >
                    {ALL_SCHOOL_CLASSES.map(c => {
                      const allowed = isClassAllowed(c);
                      return (
                        <option key={c} value={c}>
                          Class {c} {!isAdmitMode ? (allowed ? '— (Result Released ✓)' : '— (Coming Soon)') : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {!isAdmitMode && !isClassAllowed(className) && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2 text-amber-900 text-xs font-semibold">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {isHi
                      ? `Class ${className} का परिणाम अभी जारी नहीं हुआ है। ऊपर से 1st–6th चुनें।`
                      : `Class ${className} result is coming soon. Select 1st to 6th to view released results.`}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#14243B] mb-1.5">
                  {isHi ? 'रोल नंबर (Roll Number) *' : 'Roll Number *'}
                </label>
                <div className="relative">
                  <Hash className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder={isHi ? 'उदाहरण: 1 या 12' : 'e.g. 1 or 12'}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#14243B] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1F108E]/20 focus:border-[#1F108E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#14243B] mb-1.5">
                  {isHi ? 'पंजीकृत मोबाइल नंबर (Registered Mobile) *' : 'Registered Phone Number *'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    maxLength={14}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder={isHi ? '10 अंकों का मोबाइल नंबर' : '10-digit parent / student mobile'}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-[#14243B] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1F108E]/20 focus:border-[#1F108E]"
                  />
                </div>
              </div>

              {!isAdmitMode && availableExams.length > 1 && (
                <div>
                  <label className="block text-xs font-bold text-[#14243B] mb-1.5">
                    {isHi ? 'परीक्षा चुनें (Exam)' : 'Select Exam'}
                  </label>
                  <select
                    value={selectedExamFilter}
                    onChange={(e) => setSelectedExamFilter(e.target.value)}
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-[#14243B]"
                  >
                    <option value="all">{isHi ? 'सभी परीक्षा परिणाम (All Exams)' : 'All Released Exams'}</option>
                    {availableExams.map(ex => (
                      <option key={ex} value={ex}>{ex}</option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !isClassAllowed(className)}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#0c2340] to-[#1F108E] hover:brightness-110 disabled:opacity-50 text-white font-black text-xs sm:text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{isHi ? 'खोजा जा रहा है...' : 'Verifying Details...'}</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4 text-[#F4B323]" />
                    <span>
                      {isAdmitMode
                        ? (isHi ? 'मूल प्रवेश पत्र PDF देखें और डाउनलोड करें' : 'View Original Admit Card PDF')
                        : (isHi ? 'मूल मार्कशीट PDF देखें और डाउनलोड करें' : 'View Original Marksheet PDF')}
                    </span>
                  </>
                )}
              </button>

              <p className="text-[11px] text-slate-500 text-center pt-2">
                {isHi ? 'सहायता के लिए स्कूल हेल्पलाइन:' : 'Need help? Contact school office:'}{' '}
                <a href={`tel:${primaryPhone}`} className="font-bold text-[#1F108E] hover:underline">+91 {primaryPhone}</a>
              </p>
            </form>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Student Verified Header & Actions Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {foundData.student.photoUrl ? (
                  <img
                    src={foundData.student.photoUrl}
                    alt={foundData.student.name}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-[#1F108E]/20 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[#1F108E]/10 text-[#1F108E] flex items-center justify-center font-black text-xl shrink-0">
                    {(foundData.student.name || 'S')[0].toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-black text-[#0c2340]">{foundData.student.name}</h2>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                      <CheckCircle2 className="w-3 h-3" /> VERIFIED
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 font-medium mt-0.5">
                    Class <span className="font-bold">{foundData.student.className}</span>
                    {foundData.student.section ? ` (${foundData.student.section})` : ''} · Roll No:{' '}
                    <span className="font-bold">{foundData.student.rollNumber}</span> · Father:{' '}
                    <span className="font-bold">{foundData.student.fatherName || '-'}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="px-4 py-2.5 rounded-xl bg-[#F4B323] hover:bg-amber-400 text-[#0c2340] font-black text-xs shadow-md flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Download className="w-4 h-4" />
                  <span>{isHi ? 'मूल PDF डाउनलोड करें' : 'Download Original PDF'}</span>
                </button>
                {pdfBlobUrl && (
                  <a
                    href={pdfBlobUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3.5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-[#1F108E] border border-indigo-200 font-bold text-xs flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isHi ? 'PDF खोलें' : 'Open PDF'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isHi ? 'प्रिंट' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isHi ? 'दूसरा खोजें' : 'Check Another'}</span>
                </button>
              </div>
            </div>

            {!isAdmitMode && foundData.results?.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-2xl border border-slate-200">
                <span className="text-xs font-bold text-slate-600 px-1 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#1F108E]" />
                  {isHi ? 'उपलब्ध परीक्षा परिणाम:' : 'Published Exams:'}
                </span>
                {foundData.results.map((r, i) => (
                  <button
                    key={r.id || i}
                    type="button"
                    onClick={() => setActiveResultIdx(i)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeResultIdx === i
                        ? 'bg-[#1F108E] text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {r.examName || `Exam ${i + 1}`}
                  </button>
                ))}
              </div>
            )}

            {/* Live Original PDF Viewer (Desktop) + Summary Fallback Card (Mobile & Universal) */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
              <div className="px-5 py-3 bg-[#091A32] text-white flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold">
                  <FileText className="w-4 h-4 text-[#F4B323]" />
                  <span>
                    {isAdmitMode
                      ? `Official Admit Card Preview — ${foundData.examTitle || 'ANNUAL EXAMINATION 2026'}`
                      : `Official Marksheet Preview — ${activeResult?.examName || 'Examination Result'}`}
                  </span>
                </div>
                {pdfGenerating && (
                  <span className="text-[11px] text-amber-300 font-semibold animate-pulse">Generating Original PDF...</span>
                )}
              </div>

              {pdfBlobUrl && (
                <div className="hidden md:block w-full bg-slate-800">
                  <iframe
                    src={`${pdfBlobUrl}#toolbar=1&navpanes=0`}
                    title="Official Document PDF Preview"
                    className="w-full h-[840px] border-0"
                  />
                </div>
              )}

              {/* Mobile View Breakdown */}
              {isAdmitMode ? (
                <div className="md:hidden p-4 space-y-4">
                  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0c2340]">
                      {isHi ? 'मूल प्रवेश पत्र PDF सेव करने के लिए टैप करें:' : 'Tap Download for the printable A4 Admit Card:'}
                    </span>
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      className="px-3 py-1.5 rounded-lg bg-[#1F108E] text-white text-[11px] font-black shrink-0"
                    >
                      Download PDF
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 text-slate-700 font-bold">
                        <tr>
                          <th className="px-3 py-2 flex items-center gap-1"><Calendar className="w-3 h-3" /> Date</th>
                          <th className="px-3 py-2">Subject</th>
                          <th className="px-3 py-2">Timing</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(foundData.timetable || []).map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-semibold text-slate-700">{row.day}</td>
                            <td className="px-3 py-2 font-bold text-[#0c2340]">{row.subject}</td>
                            <td className="px-3 py-2 text-slate-600">{row.timing}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : activeResult && (() => {
                const rawSubs = Array.isArray(activeResult.subjects) && activeResult.subjects.length > 0
                  ? activeResult.subjects
                  : [{ subjectName: activeResult.subject || 'General', totalMarks: activeResult.totalMarks || 100, marks: activeResult.marks || 0 }];
                const tMax = rawSubs.reduce((sum, s) => sum + (Number(s.totalMarks || s.fullMarks) || 0), 0) || Number(activeResult.totalMarks) || 100;
                const tObt = rawSubs.reduce((sum, s) => sum + (Number(s.marks || s.obtainedMarks) || 0), 0) || Number(activeResult.obtainedMarks || activeResult.marks) || 0;
                const pct = tMax > 0 ? ((tObt / tMax) * 100).toFixed(1) : '0.0';
                const isPrePri = isPrePrimaryClass(foundData.student.className || activeResult.className);
                const parsedCls = parseCleanClassAndSection(foundData.student.className || activeResult.className, foundData.student.section || activeResult.section);

                return (
                  <div className="md:hidden p-4 space-y-4">
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0c2340]">
                        {isHi ? 'मूल PDF देखने या सेव करने के लिए नीचे बटन दबाएं:' : 'Tap Download for the printable A4 PDF:'}
                      </span>
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="px-3 py-1.5 rounded-lg bg-[#1F108E] text-white text-[11px] font-black shrink-0"
                      >
                        Download PDF
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">CLASS</div>
                        <div className="text-xs font-black text-[#0c2340]">{parsedCls.displayClass}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="text-[10px] text-slate-500 font-bold">MARKS</div>
                        <div className="text-xs font-black text-[#0c2340]">{tObt} / {tMax}</div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <div className="text-[10px] text-emerald-700 font-bold">PERCENTAGE</div>
                        <div className="text-xs font-black text-emerald-800">{pct}% {isPrePri ? '(Promoted)' : ''}</div>
                      </div>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-100 text-slate-700 font-bold">
                          <tr>
                            <th className="px-3 py-2">Subject</th>
                            <th className="px-3 py-2 text-center">Max</th>
                            <th className="px-3 py-2 text-center">Obtained</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {rawSubs.map((s, idx) => (
                            <tr key={idx}>
                              <td className="px-3 py-2 font-semibold text-slate-800">{s.subjectName || s.name || `Subject ${idx + 1}`}</td>
                              <td className="px-3 py-2 text-center text-slate-600">{s.totalMarks || s.fullMarks || 100}</td>
                              <td className="px-3 py-2 text-center font-black text-[#1F108E]">{s.marks ?? s.obtainedMarks ?? 0}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

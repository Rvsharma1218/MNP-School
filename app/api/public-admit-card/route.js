import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../lib/firebaseAdmin';
import {
  normalizeClass,
  verifyStudentByClassRollPhone,
  sanitizeStudentForPublicPdf,
  sanitizeSettingsForPublicPdf
} from '../../../lib/studentLookupServer';

const DEFAULT_ADMIT_TIMETABLE = [
  { day: '15/03/2026', subject: 'Mathematics', timing: '09:30 AM - 12:30 PM' },
  { day: '17/03/2026', subject: 'Science', timing: '09:30 AM - 12:30 PM' },
  { day: '19/03/2026', subject: 'Social Studies', timing: '09:30 AM - 12:30 PM' },
  { day: '21/03/2026', subject: 'English', timing: '09:30 AM - 12:30 PM' },
  { day: '23/03/2026', subject: 'Hindi', timing: '09:30 AM - 12:30 PM' },
  { day: '25/03/2026', subject: 'Computer', timing: '09:30 AM - 12:30 PM' },
];

function buildTimetableFromExamDoc(examDoc = {}) {
  const subjects = Array.isArray(examDoc.subjects) ? examDoc.subjects : [];
  if (subjects.length === 0) return DEFAULT_ADMIT_TIMETABLE;
  const fallbackDate = examDoc.examDate ? String(examDoc.examDate).slice(0, 10) : 'As Scheduled';
  return subjects.map((s, idx) => ({
    day: s.date || s.examDate || s.day || (idx < DEFAULT_ADMIT_TIMETABLE.length ? DEFAULT_ADMIT_TIMETABLE[idx].day : fallbackDate),
    subject: s.subjectName || s.name || s.subject || `Subject ${idx + 1}`,
    timing: s.timing || s.time || '09:30 AM - 12:30 PM',
  }));
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const schoolId = (searchParams.get('schoolId') || 'SCHOOL_007').trim() || 'SCHOOL_007';
    const db = getAdminDb();
    const examsSnap = await db.collection('schools').doc(schoolId).collection('exams').get();
    const exams = examsSnap.docs.map(d => {
      const data = d.data() || {};
      return {
        id: d.id,
        title: String(data.name || data.examName || data.title || 'ANNUAL EXAMINATION 2026').trim(),
      };
    });
    return NextResponse.json({ success: true, schoolId, exams });
  } catch (err) {
    console.error('[public-admit-card GET]:', err);
    return NextResponse.json({ success: false, error: 'Could not load exams.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const schoolId = String(body.schoolId || 'SCHOOL_007').trim() || 'SCHOOL_007';
    const requestedExamTitle = String(body.examTitle || body.examName || '').trim();

    const verification = await verifyStudentByClassRollPhone({
      schoolId,
      className: body.className,
      rollNumber: body.rollNumber,
      phoneNumber: body.phoneNumber,
    });

    if (!verification.ok) {
      return NextResponse.json(
        { success: false, code: verification.code, error: verification.error },
        { status: verification.status }
      );
    }

    const { db, schoolRef, normCls, matchedStudent } = verification;
    const [examsSnap, settingsConfigSnap, settingsSchoolSnap, webCfgSnap] = await Promise.all([
      schoolRef.collection('exams').get(),
      schoolRef.collection('settings').doc('config').get(),
      schoolRef.collection('settings').doc('school').get(),
      db.collection('schoolDirectory').doc('website_config').get(),
    ]);

    const mergedSettings = {
      ...(settingsSchoolSnap.exists ? settingsSchoolSnap.data() : {}),
      ...(settingsConfigSnap.exists ? settingsConfigSnap.data() : {}),
    };

    const webCfg = webCfgSnap.exists ? webCfgSnap.data() : {};
    const examsDocs = examsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const matchingExam = examsDocs.find(ex => {
      const exTitle = String(ex.name || ex.examName || ex.title || '').trim();
      const clsMatch = !ex.className || normalizeClass(ex.className).toLowerCase() === normCls.toLowerCase();
      if (requestedExamTitle && requestedExamTitle !== 'all') {
        return exTitle.toLowerCase() === requestedExamTitle.toLowerCase() && clsMatch;
      }
      return clsMatch;
    }) || examsDocs[0] || {};

    const customClassSchedules = webCfg?.admitCardSchedules || {};
    const classTimetable = customClassSchedules[normCls] || customClassSchedules[normCls.toLowerCase()] || null;
    const timetable = Array.isArray(classTimetable) && classTimetable.length > 0
      ? classTimetable
      : buildTimetableFromExamDoc(matchingExam);

    const examTitle = requestedExamTitle && requestedExamTitle !== 'all'
      ? requestedExamTitle.toUpperCase()
      : String(webCfg?.admitCardTitle || matchingExam.name || matchingExam.examName || 'ANNUAL EXAMINATION 2026').toUpperCase();

    return NextResponse.json({
      success: true,
      student: sanitizeStudentForPublicPdf(matchedStudent, {}, { maskAadhaar: true }),
      settings: sanitizeSettingsForPublicPdf(mergedSettings),
      timetable,
      examTitle,
    });
  } catch (err) {
    console.error('[public-admit-card POST]:', err);
    return NextResponse.json(
      { success: false, error: 'Server error while loading Admit Card. Please try again.' },
      { status: 500 }
    );
  }
}

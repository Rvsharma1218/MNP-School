import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../lib/firebaseAdmin';
import {
  normalizeClass,
  normalizeRoll,
  verifyStudentByClassRollPhone,
  sanitizeStudentForPublicPdf,
  sanitizeSettingsForPublicPdf
} from '../../../lib/studentLookupServer';

const DEFAULT_RELEASED_CLASSES = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

async function getReleasedClassesConfig(db) {
  try {
    const cfgSnap = await db.collection('schoolDirectory').doc('website_config').get();
    if (cfgSnap.exists) {
      const data = cfgSnap.data() || {};
      if (Array.isArray(data.releasedClasses) && data.releasedClasses.length > 0) {
        return data.releasedClasses.map(normalizeClass).filter(Boolean);
      }
    }
  } catch (_) {}
  return DEFAULT_RELEASED_CLASSES;
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const schoolId = (searchParams.get('schoolId') || 'SCHOOL_007').trim() || 'SCHOOL_007';
    const db = getAdminDb();

    const [releasedClasses, resSnap, examsSnap] = await Promise.all([
      getReleasedClassesConfig(db),
      db.collection('schools').doc(schoolId).collection('results').get(),
      db.collection('schools').doc(schoolId).collection('exams').get(),
    ]);

    const releasedSet = new Set(releasedClasses.map(c => c.toLowerCase()));
    const examNames = new Set();
    const classResultCounts = {};

    resSnap.docs.forEach(d => {
      const r = d.data() || {};
      const cls = normalizeClass(r.className || r.class || r.studentClass || '');
      if (cls && releasedSet.has(cls.toLowerCase())) {
        classResultCounts[cls] = (classResultCounts[cls] || 0) + 1;
        if (r.examName) examNames.add(String(r.examName).trim());
      }
    });

    examsSnap.docs.forEach(d => {
      const ex = d.data() || {};
      if (ex.name || ex.examName) {
        examNames.add(String(ex.name || ex.examName).trim());
      }
    });

    return NextResponse.json({
      success: true,
      schoolId,
      releasedClasses,
      classResultCounts,
      exams: Array.from(examNames),
    });
  } catch (err) {
    console.error('[public-result GET]:', err);
    return NextResponse.json(
      { success: false, error: 'Could not load result configuration.' },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const schoolId = String(body.schoolId || 'SCHOOL_007').trim() || 'SCHOOL_007';
    const filterExam = String(body.examName || '').trim();
    const normClsInput = normalizeClass(body.className);

    if (!normClsInput) {
      return NextResponse.json(
        { success: false, code: 'MISSING_CLASS', error: 'Please select student class.' },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const releasedClasses = await getReleasedClassesConfig(db);
    const releasedSet = new Set(releasedClasses.map(c => c.toLowerCase()));

    if (!releasedSet.has(normClsInput.toLowerCase())) {
      return NextResponse.json(
        {
          success: false,
          code: 'CLASS_NOT_RELEASED',
          releasedClasses,
          error: `Results for Class ${normClsInput} have not been released yet. Currently released: Classes ${releasedClasses.join(', ')}.`,
        },
        { status: 403 }
      );
    }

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

    const { schoolRef, normCls, normR, matchedStudent } = verification;
    const [resultsSnap, teachersSnap, settingsConfigSnap, settingsSchoolSnap] = await Promise.all([
      schoolRef.collection('results').get(),
      schoolRef.collection('teachers').get(),
      schoolRef.collection('settings').doc('config').get(),
      schoolRef.collection('settings').doc('school').get(),
    ]);

    const allResults = resultsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const sId = String(matchedStudent.id || '').trim().toLowerCase();
    const sStuId = String(matchedStudent.studentId || '').trim().toLowerCase();
    const sAdm = String(matchedStudent.admissionNumber || matchedStudent.admissionNo || '').trim().toLowerCase();
    const sName = String(matchedStudent.name || '').trim().toLowerCase();

    const matchedResults = allResults.filter(r => {
      const rCls = normalizeClass(r.className || r.class || r.studentClass || '');
      if (rCls && rCls.toLowerCase() !== normCls.toLowerCase()) return false;

      if (filterExam && filterExam !== 'all' && String(r.examName || '').trim().toLowerCase() !== filterExam.toLowerCase()) {
        return false;
      }

      const rDocId = String(r.studentDocId || '').trim().toLowerCase();
      const rStuId = String(r.studentId || '').trim().toLowerCase();
      const rAdm = String(r.admissionNumber || '').trim().toLowerCase();
      const rRoll = normalizeRoll(r.rollNumber || '');
      const rName = String(r.studentName || '').trim().toLowerCase();

      if (rDocId && (rDocId === sId || (sStuId && rDocId === sStuId))) return true;
      if (rStuId && (rStuId === sId || (sStuId && rStuId === sStuId) || (sAdm && rStuId === sAdm))) return true;
      if (rAdm && sAdm && rAdm === sAdm) return true;
      if (rRoll === normR && rName && sName && rName === sName) return true;
      return false;
    });

    if (matchedResults.length === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'RESULT_NOT_FOUND',
          error: `Verified student (${matchedStudent.name}), but exam result marks have not been uploaded yet.`,
        },
        { status: 404 }
      );
    }

    const mergedSettings = {
      ...(settingsSchoolSnap.exists ? settingsSchoolSnap.data() : {}),
      ...(settingsConfigSnap.exists ? settingsConfigSnap.data() : {}),
    };

    const allTeachers = teachersSnap.docs.map(d => d.data() || {});
    const stuSec = String(matchedStudent.section || '').trim().toLowerCase();
    const classTeacher = allTeachers.find(t => {
      if (!t.assignedClass || t.assignedClass === 'none') return false;
      if (normalizeClass(t.assignedClass).toLowerCase() !== normCls.toLowerCase()) return false;
      if (stuSec && t.assignedSection) {
        return String(t.assignedSection).trim().toLowerCase() === stuSec;
      }
      return true;
    }) || allTeachers.find(t => t.assignedClass && normalizeClass(t.assignedClass).toLowerCase() === normCls.toLowerCase());

    return NextResponse.json({
      success: true,
      student: sanitizeStudentForPublicPdf(matchedStudent, matchedResults[0], { maskAadhaar: true }),
      results: matchedResults,
      settings: sanitizeSettingsForPublicPdf(mergedSettings, classTeacher),
      releasedClasses,
    });
  } catch (err) {
    console.error('[public-result POST]:', err);
    return NextResponse.json(
      { success: false, error: 'Server error while fetching result. Please try again.' },
      { status: 500 }
    );
  }
}

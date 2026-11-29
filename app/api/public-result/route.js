import { NextResponse } from 'next/server';
import { getAdminDb } from '../../../lib/firebaseAdmin';

// Classes currently published on the public result portal
const DEFAULT_RELEASED_CLASSES = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

const CLASS_ALIASES = {
  '1': '1st', '1st': '1st', 'first': '1st', 'i': '1st',
  '2': '2nd', '2nd': '2nd', 'second': '2nd', 'ii': '2nd',
  '3': '3rd', '3rd': '3rd', 'third': '3rd', 'iii': '3rd',
  '4': '4th', '4th': '4th', 'fourth': '4th', 'iv': '4th',
  '5': '5th', '5th': '5th', 'fifth': '5th', 'v': '5th',
  '6': '6th', '6th': '6th', 'sixth': '6th', 'vi': '6th',
  '7': '7th', '7th': '7th', 'seventh': '7th', 'vii': '7th',
  '8': '8th', '8th': '8th', 'eighth': '8th', 'viii': '8th',
  'nursery': 'Nursery', 'nur': 'Nursery',
  'lkg': 'LKG', 'l.k.g': 'LKG',
  'ukg': 'UKG', 'u.k.g': 'UKG',
};

function normalizeClass(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^class\s*/i, '')
    .replace(/\s*-\s*[a-z]$/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  return CLASS_ALIASES[cleaned] || String(raw || '').trim();
}

function normalizeRoll(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';
  if (/^\d+$/.test(s)) {
    return String(parseInt(s, 10));
  }
  return s;
}

function extractPhoneLast10(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

function getStudentPhoneSet(student = {}, fallbackResult = {}) {
  const candidates = [
    student.mobile,
    student.alternateMobile,
    student.parentMobile,
    student.phone,
    student.whatsapp,
    fallbackResult.mobile,
    fallbackResult.phone,
  ];
  const set = new Set();
  for (const c of candidates) {
    const p10 = extractPhoneLast10(c);
    if (p10) set.add(p10);
  }
  return set;
}

function sanitizeStudentForMarksheet(s = {}, r = {}) {
  return {
    id: s.id || r.studentDocId || r.studentId || '',
    studentId: s.studentId || r.studentId || s.id || '',
    admissionNumber: s.admissionNumber || s.admissionNo || r.admissionNumber || '',
    name: s.name || r.studentName || '',
    fatherName: s.fatherName || r.fatherName || '',
    motherName: s.motherName || r.motherName || '',
    dob: s.dob || '',
    className: s.className || r.className || r.class || '',
    section: s.section || r.section || '',
    rollNumber: s.rollNumber || r.rollNumber || '',
    studentType: s.studentType || 'school',
    course: s.course || r.course || '',
    photoPath: s.photoPath || s.photoUrl || '',
    photoUrl: s.photoUrl || s.photoPath || '',
  };
}

function sanitizeSettingsForMarksheet(settings = {}, classTeacher = null) {
  return {
    instituteName: settings.instituteName || settings.schoolName || 'MISSION NAVODAYA PUBLIC SCHOOL',
    schoolName: settings.schoolName || settings.instituteName || 'MISSION NAVODAYA PUBLIC SCHOOL',
    tagline: settings.tagline || '',
    address: settings.address || '',
    mobile: settings.mobile || '',
    email: settings.email || '',
    affiliationNumber: settings.affiliationNumber || '',
    principalName: settings.principalName || '',
    currentSession: settings.currentSession || '2026-27',
    logoUrl: settings.logoUrl || settings.logoPath || settings.logo || '/logo.png',
    logoPath: settings.logoPath || settings.logoUrl || settings.logo || '/logo.png',
    principalSignature: settings.principalSignature || settings.signatureUrl || settings.signaturePath || settings.signature || '',
    schoolStamp: settings.schoolStamp || settings.schoolSeal || settings.stampUrl || settings.sealUrl || settings.stampPath || '',
    classTeacherSignature: classTeacher?.signatureUrl || classTeacher?.teacherSignature || classTeacher?.signature || '',
    classTeacherName: classTeacher?.name || '',
  };
}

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
    const rawClass = String(body.className || '').trim();
    const rawRoll = String(body.rollNumber || '').trim();
    const rawPhone = String(body.phoneNumber || '').trim();
    const filterExam = String(body.examName || '').trim();

    const normCls = normalizeClass(rawClass);
    const normR = normalizeRoll(rawRoll);
    const phone10 = extractPhoneLast10(rawPhone);

    if (!normCls) {
      return NextResponse.json(
        { success: false, code: 'MISSING_CLASS', error: 'Please select student class.' },
        { status: 400 }
      );
    }
    if (!normR) {
      return NextResponse.json(
        { success: false, code: 'MISSING_ROLL', error: 'Please enter roll number.' },
        { status: 400 }
      );
    }
    if (!phone10) {
      return NextResponse.json(
        { success: false, code: 'INVALID_PHONE', error: 'Please enter a valid 10-digit registered mobile number.' },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    const releasedClasses = await getReleasedClassesConfig(db);
    const releasedSet = new Set(releasedClasses.map(c => c.toLowerCase()));

    if (!releasedSet.has(normCls.toLowerCase())) {
      return NextResponse.json(
        {
          success: false,
          code: 'CLASS_NOT_RELEASED',
          releasedClasses,
          error: `Results for Class ${normCls} have not been released yet. Currently released: Classes ${releasedClasses.join(', ')}.`,
        },
        { status: 403 }
      );
    }

    const schoolRef = db.collection('schools').doc(schoolId);
    const [studentsSnap, resultsSnap, teachersSnap, settingsConfigSnap, settingsSchoolSnap] = await Promise.all([
      schoolRef.collection('students').get(),
      schoolRef.collection('results').get(),
      schoolRef.collection('teachers').get(),
      schoolRef.collection('settings').doc('config').get(),
      schoolRef.collection('settings').doc('school').get(),
    ]);

    const allStudents = studentsSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(s => s.active !== false && s.status !== 'deleted');

    const allResults = resultsSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    // 1. Find candidate students matching Class + Roll Number
    const rollMatches = allStudents.filter(s => {
      const sCls = normalizeClass(s.className || s.class || s.course || '');
      const sRoll = normalizeRoll(s.rollNumber || s.rollNo || '');
      return sCls.toLowerCase() === normCls.toLowerCase() && sRoll === normR;
    });

    if (rollMatches.length === 0) {
      return NextResponse.json(
        {
          success: false,
          code: 'STUDENT_NOT_FOUND',
          error: `No student found for Class ${normCls}, Roll No ${rawRoll}. Please check Class and Roll Number.`,
        },
        { status: 404 }
      );
    }

    // 2. Verify registered phone number (and disambiguate duplicate roll numbers by phone)
    let matchedStudent = null;
    let anyCandidateHadPhone = false;

    for (const candidate of rollMatches) {
      const phoneSet = getStudentPhoneSet(candidate);
      if (phoneSet.size > 0) anyCandidateHadPhone = true;
      if (phoneSet.has(phone10)) {
        matchedStudent = candidate;
        break;
      }
    }

    if (!matchedStudent) {
      if (!anyCandidateHadPhone) {
        return NextResponse.json(
          {
            success: false,
            code: 'PHONE_NOT_REGISTERED',
            error: 'Mobile number is not registered in school records for this Roll Number. Please contact the school helpline to update your mobile number.',
          },
          { status: 422 }
        );
      }
      return NextResponse.json(
        {
          success: false,
          code: 'PHONE_MISMATCH',
          error: `Registered mobile number did not match Class ${normCls}, Roll No ${rawRoll}. Please check your 10-digit mobile number.`,
        },
        { status: 401 }
      );
    }

    // 3. Gather all published results for this verified student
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

    // 4. Resolve safe branding + Class Teacher signature for original marksheet PDF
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

    const safeStudent = sanitizeStudentForMarksheet(matchedStudent, matchedResults[0]);
    const safeSettings = sanitizeSettingsForMarksheet(mergedSettings, classTeacher);

    return NextResponse.json({
      success: true,
      student: safeStudent,
      results: matchedResults,
      settings: safeSettings,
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

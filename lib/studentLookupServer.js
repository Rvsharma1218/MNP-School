import { getAdminDb } from './firebaseAdmin';

export const CLASS_ALIASES = {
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

export function normalizeClass(raw) {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^class\s*/i, '')
    .replace(/\s*-\s*[a-z]$/i, '')
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  return CLASS_ALIASES[cleaned] || String(raw || '').trim();
}

export function normalizeRoll(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return '';
  if (/^\d+$/.test(s)) {
    return String(parseInt(s, 10));
  }
  return s;
}

export function extractPhoneLast10(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

export function getStudentPhoneSet(student = {}, extra = {}) {
  const candidates = [
    student.mobile,
    student.alternateMobile,
    student.parentMobile,
    student.phone,
    student.whatsapp,
    extra.mobile,
    extra.phone,
  ];
  const set = new Set();
  for (const c of candidates) {
    const p10 = extractPhoneLast10(c);
    if (p10) set.add(p10);
  }
  return set;
}

export function sanitizeStudentForPublicPdf(s = {}, r = {}, { maskAadhaar = true } = {}) {
  const rawAadhaar = String(s.aadhaarNumber || s.aadharNumber || s.aadhaar || '').replace(/\D/g, '');
  const aadhaarDisplay = maskAadhaar
    ? (rawAadhaar.length >= 4 ? `XXXX-XXXX-${rawAadhaar.slice(-4)}` : 'VERIFIED')
    : rawAadhaar;

  return {
    id: s.id || r.studentDocId || r.studentId || '',
    studentId: s.studentId || r.studentId || s.id || '',
    admissionNumber: s.admissionNumber || s.admissionNo || r.admissionNumber || '',
    name: s.name || r.studentName || '',
    fatherName: s.fatherName || r.fatherName || '',
    motherName: s.motherName || r.motherName || '',
    dob: s.dob || '',
    gender: s.gender || '',
    aadhaarNumber: aadhaarDisplay,
    className: s.className || r.className || r.class || '',
    section: s.section || r.section || '',
    rollNumber: s.rollNumber || r.rollNumber || '',
    studentType: s.studentType || 'school',
    course: s.course || r.course || '',
    photoPath: s.photoPath || s.photoUrl || '',
    photoUrl: s.photoUrl || s.photoPath || '',
  };
}

export function sanitizeSettingsForPublicPdf(settings = {}, classTeacher = null) {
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

export async function verifyStudentByClassRollPhone({ schoolId = 'SCHOOL_007', className, rollNumber, phoneNumber }) {
  const normCls = normalizeClass(className);
  const normR = normalizeRoll(rollNumber);
  const phone10 = extractPhoneLast10(phoneNumber);

  if (!normCls) return { ok: false, status: 400, code: 'MISSING_CLASS', error: 'Please select student class.' };
  if (!normR) return { ok: false, status: 400, code: 'MISSING_ROLL', error: 'Please enter roll number.' };
  if (!phone10) return { ok: false, status: 400, code: 'INVALID_PHONE', error: 'Please enter a valid 10-digit registered mobile number.' };

  const db = getAdminDb();
  const schoolRef = db.collection('schools').doc(schoolId);
  const studentsSnap = await schoolRef.collection('students').get();
  const allStudents = studentsSnap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(s => s.active !== false && s.status !== 'deleted');

  const rollMatches = allStudents.filter(s => {
    const sCls = normalizeClass(s.className || s.class || s.course || '');
    const sRoll = normalizeRoll(s.rollNumber || s.rollNo || '');
    return sCls.toLowerCase() === normCls.toLowerCase() && sRoll === normR;
  });

  if (rollMatches.length === 0) {
    return {
      ok: false,
      status: 404,
      code: 'STUDENT_NOT_FOUND',
      error: `No student found for Class ${normCls}, Roll No ${rollNumber}. Please check Class and Roll Number.`,
    };
  }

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
      return {
        ok: false,
        status: 422,
        code: 'PHONE_NOT_REGISTERED',
        error: 'Mobile number is not registered in school records for this Roll Number. Please contact the school helpline to update your mobile number.',
      };
    }
    return {
      ok: false,
      status: 401,
      code: 'PHONE_MISMATCH',
      error: `Registered mobile number did not match Class ${normCls}, Roll No ${rollNumber}. Please check your 10-digit mobile number.`,
    };
  }

  return { ok: true, db, schoolRef, normCls, normR, matchedStudent };
}

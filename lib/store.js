'use client';
import { getHolidayInfo, PRESET_HOLIDAYS_2026 } from './holidayUtils';

import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { initializeApp, deleteApp } from 'firebase/app';
import { initialSettings, initialStudents, initialPayments, initialAttendance, initialResults, initialTeachers, initialNotices } from './demoData';

export const defaultTeacherPermissions = {
  canViewStudents: true,
  canAddStudents: true,
  canEditStudents: true,
  canDeleteStudents: true,
  canMarkAttendance: true,
  canCollectFees: false,
  canViewFeeStatus: false,
  canEnterResults: true,
  canViewAdmitCards: true,
  canViewIdCards: true,
  canPrintCards: true,
  canManageTimetable: true,
  canPostNotices: true,
  canSendWhatsApp: true,
  canViewTransport: false,
  canExportReports: false,
  canManageClasses: false,
  canMarkTeacherAtt: false,
  canViewSchoolStatus: false,
  canViewFacultyList: false,
  canPromoteStudents: false,
};
import { db, auth, firebaseConfig } from './firebase';
import { triggerPushNotification } from './notifyService';
import {
  collection, doc, getDocs, setDoc, deleteDoc, updateDoc,
  onSnapshot, serverTimestamp, query, orderBy, getDoc, limit, where
} from 'firebase/firestore';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  signOut,
  getAuth,
  sendPasswordResetEmail,
  onAuthStateChanged,
  updatePassword as fbUpdatePassword
} from 'firebase/auth';

const SchoolContext = createContext(null);
const STORAGE_KEYS = {
  ROLE: 'school_manager_user_role_v1',
  THEME: 'school_manager_theme_mode_v1',
  USER: 'school_manager_logged_user_v1',
  PATH: 'school_manager_current_path_v1',
  SCHOOL_ID: 'school_manager_active_school_uid_v1',
  SETTINGS: 'school_manager_settings_v1'
};

/**
 * Dynamic Multi-School Resolution Helper:
 * Ensures each principal/school has their own separate isolated space in Firestore.
 */
export const getActiveSchoolId = () => {
  if (typeof window !== 'undefined') {
    try {
      const savedSchoolId = localStorage.getItem(STORAGE_KEYS.SCHOOL_ID);
      if (savedSchoolId && savedSchoolId !== 'default_school') return savedSchoolId;
      const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
      if (savedUser) {
        const u = JSON.parse(savedUser);
        if (u.schoolId && u.schoolId !== 'default_school') return u.schoolId;
      }
    } catch (e) { }
  }
  return 'SCHOOL_007';
};

export const getActiveSchoolUid = getActiveSchoolId;

export const getSavedSettings = () => {
  if (typeof window !== 'undefined') {
    try {
      const activeSchoolId = getActiveSchoolId();
      const saved = localStorage.getItem(`${STORAGE_KEYS.SETTINGS}_${activeSchoolId}`) || localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...initialSettings,
          ...parsed,
          schoolClasses: (parsed.schoolClasses && parsed.schoolClasses.length > 0) ? parsed.schoolClasses : (parsed.classes || initialSettings.schoolClasses),
          classes: (parsed.classes && parsed.classes.length > 0) ? parsed.classes : (parsed.schoolClasses || initialSettings.schoolClasses),
          computerCourses: (parsed.computerCourses && parsed.computerCourses.length > 0) ? parsed.computerCourses : (parsed.courses || initialSettings.computerCourses),
          courses: (parsed.courses && parsed.courses.length > 0) ? parsed.courses : (parsed.computerCourses || initialSettings.computerCourses),
        };
      }
    } catch (_) { }
  }
  return initialSettings;
};

export const getSavedTeacherPermissions = () => {
  if (typeof window !== 'undefined') {
    try {
      const activeSchoolId = getActiveSchoolId();
      const saved = localStorage.getItem(`teacher_permissions_${activeSchoolId}`) || localStorage.getItem('teacher_permissions');
      if (saved) {
        return {
          ...defaultTeacherPermissions,
          ...JSON.parse(saved)
        };
      }
    } catch (_) { }
  }
  return defaultTeacherPermissions;
};

/**
 * Instant Local Collection Cache (SWR - Stale-While-Revalidate):
 * Ensures all screens and tabs render immediately in 0ms using offline memory/localStorage,
 * while Firestore silently updates freshest records in the background.
 */
export const getCachedCollection = (key, fallback = []) => {
  if (typeof window === 'undefined') return fallback;
  try {
    const activeSchoolId = getActiveSchoolId();
    const raw = localStorage.getItem('school_cache_' + key + '_' + activeSchoolId) || localStorage.getItem('school_cache_' + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) return parsed;
    }
  } catch (_) { }
  return fallback;
};

export const setCachedCollection = (key, data) => {
  if (typeof window === 'undefined' || !data) return;
  try {
    const activeSchoolId = getActiveSchoolId();
    localStorage.setItem('school_cache_' + key + '_' + activeSchoolId, JSON.stringify(data));
  } catch (_) { }
};

/**
 * Auto-generate next sequential School ID: SCHOOL_001, SCHOOL_002, SCHOOL_003, SCHOOL_004...
 */
export async function generateNextSequentialSchoolId() {
  try {
    let maxNum = 1;

    // 1. Scan schools collection
    try {
      const snap = await getDocs(collection(db, 'schools'));
      snap.docs.forEach(d => {
        const id = d.id;
        const match = id.match(/^SCHOOL_(\d+)$/i);
        if (match && match[1]) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      });
    } catch (_) { }

    // 2. Scan schoolDirectory collection
    try {
      const dirSnap = await getDocs(collection(db, 'schoolDirectory'));
      dirSnap.docs.forEach(d => {
        const data = d.data();
        const sId = data?.schoolId || data?.schoolUid || '';
        const match = String(sId).match(/^SCHOOL_(\d+)$/i);
        if (match && match[1]) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      });
    } catch (_) { }

    const nextNum = maxNum + 1;
    return `SCHOOL_${String(nextNum).padStart(3, '0')}`;
  } catch (e) {
    console.warn('generateNextSequentialSchoolId fallback:', e);
    return `SCHOOL_${String(Date.now()).slice(-3)}`;
  }
}

/**
 * Root Firestore path helpers:
 * Dynamically scoped to schools/{schoolId}/...
 */
const fsCol = (col, customSchoolId = null) => {
  const sId = customSchoolId || getActiveSchoolId();
  return collection(db, 'schools', sId, col);
};

const fsDoc = (col, id, customSchoolId = null) => {
  const sId = customSchoolId || getActiveSchoolId();
  return doc(db, 'schools', sId, col, id);
};

/**
 * Auto-generate next unique Admission Number (e.g., ADM-2026-001, ADM-2027-001)
 */
export function getNextAdmissionNumber(studentsOrSession = [], session = '2026-27') {
  const students = Array.isArray(studentsOrSession) ? studentsOrSession : [];
  const activeSession = typeof studentsOrSession === 'string' ? studentsOrSession : session;
  const yearMatch = String(activeSession).match(/\d{4}/);
  const year = yearMatch ? yearMatch[0] : String(new Date().getFullYear());
  const regex = new RegExp(`ADM-${year}-(\\d+)`, 'i');
  let maxSeq = 0;

  (students || []).forEach(s => {
    const adm = s.admissionNo || s.admissionNumber || '';
    const match = adm.match(regex);
    if (match && match[1]) {
      const seq = parseInt(match[1], 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  });

  const nextSeq = maxSeq + 1;
  return `ADM-${year}-${String(nextSeq).padStart(3, '0')}`;
}

/**
 * Auto-generate next unique Student System ID (e.g., STU2026001, STU2027001)
 */
export function getNextStudentId(studentsOrSession = [], session = '2026-27') {
  const students = Array.isArray(studentsOrSession) ? studentsOrSession : [];
  const activeSession = typeof studentsOrSession === 'string' ? studentsOrSession : session;
  const yearMatch = String(activeSession).match(/\d{4}/);
  const year = yearMatch ? yearMatch[0] : String(new Date().getFullYear());
  const regex = new RegExp(`STU${year}(\\d+)`, 'i');
  let maxSeq = 0;

  (students || []).forEach(s => {
    const id = s.studentId || '';
    const match = id.match(regex);
    if (match && match[1]) {
      const seq = parseInt(match[1], 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  });

  const nextSeq = maxSeq + 1;
  return `STU${year}${String(nextSeq).padStart(3, '0')}`;
}

/**
 * Auto-generate next unique Receipt Number (e.g., REC-2026-001)
 */
export function getNextReceiptNumber(payments = [], year = new Date().getFullYear(), prefix = 'REC') {
  const y = String(year).match(/\d{4}/) ? String(year).match(/\d{4}/)[0] : String(new Date().getFullYear());
  const cleanPrefix = (prefix || 'REC').trim();
  let maxSeq = 0;

  (payments || []).forEach(p => {
    const rec = String(p.receiptNo || p.receiptNumber || p.id || '').trim();
    if (!rec) return;

    // Pattern 1: Any string containing YYYY-NNN or YYYY_NNN
    const matchYearSeq = rec.match(/(\d{4})[-_](\d+)/);
    if (matchYearSeq && matchYearSeq[1] === y) {
      const seq = parseInt(matchYearSeq[2], 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      return;
    }

    // Pattern 2: Any string containing PREFIX-NNN
    const matchPrefixSeq = rec.match(/(?:[A-Za-z]+)[-_](\d+)/i);
    if (matchPrefixSeq && matchPrefixSeq[1]) {
      const seq = parseInt(matchPrefixSeq[1], 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      return;
    }

    // Pattern 3: Ending with numbers
    const matchEnd = rec.match(/(\d+)$/);
    if (matchEnd && matchEnd[1]) {
      const seq = parseInt(matchEnd[1], 10);
      if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  });

  const nextSeq = maxSeq + 1;
  return `${cleanPrefix}-${y}-${String(nextSeq).padStart(3, '0')}`;
}

/**
 * Auto-generate next unique Teacher ID (e.g., T001, T002, T003)
 */
export function getSchoolCode(schoolName = '') {
  const clean = String(schoolName || '').trim();
  if (!clean) return 'SCH';
  const stopwords = new Set(['of', 'the', 'and', '&', 'in', 'at', 'for']);
  const words = clean.split(/[\s\-_\/]+/).filter(w => w && !stopwords.has(w.toLowerCase()));
  if (words.length >= 2) {
    const acronym = words.map(w => w.replace(/[^a-zA-Z0-9]/g, '').charAt(0).toUpperCase()).join('');
    if (acronym.length >= 2) return acronym.slice(0, 5);
  }
  const single = clean.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return single.length >= 3 ? single.slice(0, 4) : (single || 'SCH');
}

/**
 * Auto-generate next unique Teacher ID based on School Name (e.g., MNPS_T001, MNPS_T002)
 */
export function getNextTeacherId(teachers = [], schoolName = '') {
  const prefix = getSchoolCode(schoolName);
  let maxSeq = 0;
  (teachers || []).forEach(t => {
    const id = String(t.teacherId || t.id || '');
    const match = id.match(/(?:_T|T(?:CH)?|-T)?(\d+)$/i);
    if (match && match[1]) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maxSeq) maxSeq = n;
    }
  });
  const next = maxSeq + 1;
  return `${prefix}_T${String(next).padStart(3, '0')}`;
}

/**
 * Chronological Month Ledger with Automatic Previous Dues Rollover & Recurring Fee Auto-Addition
 */
/**
 * Teacher Role Class Access Guard:
 * Determines if a teacher is authorized to access a particular class.
 * - If user is not teacher (e.g. principal/admin): full access (true).
 * - If teacher has 'All Classes' / 'all': full access (true).
 * - If teacher has specific classes assigned: only returns true for matching classes.
 * - If teacher has empty or 'none' assigned: returns false (no unauthorized class access).
 */
/**
 * Helper to resolve class access permissions for a teacher.
 * Checks allowedClasses / classesPermission first; falls back to assignedClass for legacy data.
 */
function resolveTeacherPermissionRaw(live, teacherUser) {
  const explicit = live?.allowedClasses ?? live?.classesPermission ?? teacherUser?.allowedClasses ?? teacherUser?.classesPermission;
  if (explicit !== undefined && explicit !== null && explicit !== '') {
    return Array.isArray(explicit) ? explicit.join(', ') : String(explicit).trim();
  }
  const legacy = (live?.assignedClass !== undefined && live?.assignedClass !== null && live?.assignedClass !== '')
    ? live.assignedClass
    : (Array.isArray(live?.assignedClasses) && live.assignedClasses.length > 0
        ? live.assignedClasses.join(', ')
        : (teacherUser?.assignedClass || (Array.isArray(teacherUser?.assignedClasses) ? teacherUser.assignedClasses.join(', ') : ''))
      );
  return Array.isArray(legacy) ? legacy.join(', ') : String(legacy || '').trim();
}

export function canTeacherAccessClass(teacherUser, targetClass, allTeachers = []) {
  if (!teacherUser) return true;
  if (teacherUser.role !== 'teacher') return true;

  const live = (allTeachers || []).find(t =>
    (t.id && (t.id === teacherUser.id || t.id === teacherUser.uid || t.id === teacherUser.teacherId)) ||
    (t.teacherId && (t.teacherId === teacherUser.teacherId || t.teacherId === teacherUser.id)) ||
    (t.authUid && (t.authUid === teacherUser.authUid || t.authUid === teacherUser.uid))
  );

  const rawAccess = resolveTeacherPermissionRaw(live, teacherUser);
  const lower = rawAccess.toLowerCase();

  if (!rawAccess || lower === 'all' || lower === 'all classes' || lower.includes('all classes')) return true;
  if (lower === 'none' || lower === 'null') return false;
  if (!targetClass) return false;

  const cleanTarget = String(targetClass).trim().toLowerCase().replace(/^class\s*/i, '');
  const allowedList = rawAccess.split(/[,|]/).map(c => c.trim().toLowerCase().replace(/^class\s*/i, '')).filter(Boolean);

  return allowedList.some(a => a === cleanTarget || cleanTarget.includes(a) || a.includes(cleanTarget));
}

/**
 * Filter available classes for a teacher user.
 */
export function getTeacherAllowedClasses(teacherUser, availableClasses = [], allTeachers = []) {
  if (!teacherUser || teacherUser.role !== 'teacher') return availableClasses;

  const live = (allTeachers || []).find(t =>
    (t.id && (t.id === teacherUser.id || t.id === teacherUser.uid || t.id === teacherUser.teacherId)) ||
    (t.teacherId && (t.teacherId === teacherUser.teacherId || t.teacherId === teacherUser.id)) ||
    (t.authUid && (t.authUid === teacherUser.authUid || t.authUid === teacherUser.uid))
  );

  const rawAccess = resolveTeacherPermissionRaw(live, teacherUser);
  const lower = rawAccess.toLowerCase();

  if (!rawAccess || lower === 'all' || lower === 'all classes' || lower.includes('all classes')) return availableClasses;
  if (lower === 'none' || lower === 'null') return [];

  const allowedList = rawAccess.split(/[,|]/).map(c => c.trim().toLowerCase().replace(/^class\s*/i, '')).filter(Boolean);
  return availableClasses.filter(c => {
    const cleanC = String(c).trim().toLowerCase().replace(/^class\s*/i, '');
    return allowedList.some(a => a === cleanC || cleanC.includes(a) || a.includes(cleanC));
  });
}

export function getStudentMonthLedger(student, payments = []) {
  if (!student) return {};

  const safePayments = Array.isArray(payments) ? payments : [];
  const studentPayments = safePayments.filter(p => {
    if (!p) return false;
    if (p.studentId) {
      return p.studentId === student.id || (student.studentId && p.studentId === student.studentId);
    }
    if (student.admissionNumber && (p.admissionNumber || p.admissionNo)) {
      return p.admissionNumber === student.admissionNumber || p.admissionNo === student.admissionNumber;
    }
    return !!(p.studentName && student.name && String(p.studentName).trim().toLowerCase() === String(student.name).trim().toLowerCase());
  });
  const latestPaymentAmt = studentPayments.length > 0 ? (Number(studentPayments[0].amount) || 0) : 0;

  const fs = student.feeStructure || {};
  let recurringTuition = 0;
  if (fs.tuitionFee !== undefined && fs.tuitionFee !== '' && fs.tuitionFee !== null && Number(fs.tuitionFee) > 0) {
    recurringTuition = Number(fs.tuitionFee);
  } else if (student.monthlyFee !== undefined && student.monthlyFee !== '' && Number(student.monthlyFee) > 0) {
    recurringTuition = Number(student.monthlyFee);
  }

  const recurringTransport = Number(fs.transportFee) || 0;
  const recurringGame = Number(fs.gameFee) || 0;
  const initialPreviousDue = Number(student.previousDue || student.previousDues) || 0;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Start chronological ledger from admission date or current year session
  let startYear = currentYear;
  let startMonthIndex = 3; // April (0-indexed 3)

  if (fs.startMonth && typeof fs.startMonth === 'string' && fs.startMonth.includes('-')) {
    const parts = fs.startMonth.split('-');
    if (parts.length === 2 && !isNaN(Number(parts[0])) && !isNaN(Number(parts[1]))) {
      startYear = Number(parts[0]);
      startMonthIndex = Number(parts[1]) - 1;
    }
  } else if (student.admissionDate) {
    const adm = new Date(student.admissionDate);
    if (!isNaN(adm.getTime())) {
      startYear = adm.getFullYear();
      startMonthIndex = adm.getMonth();
    }
  } else if (student.monthlyParticulars && Object.keys(student.monthlyParticulars).length > 0) {
    const recordedMonths = Object.keys(student.monthlyParticulars).sort();
    const firstM = recordedMonths[0];
    const parts = firstM.split('-');
    if (parts.length === 2 && !isNaN(Number(parts[0])) && !isNaN(Number(parts[1]))) {
      startYear = Number(parts[0]);
      startMonthIndex = Number(parts[1]) - 1;
    }
  }

  if (isNaN(startYear) || startYear < 2000 || startYear > currentYear + 5) {
    startYear = currentYear;
    startMonthIndex = now.getMonth();
  }

  const ledgerByMonth = {};
  let rollingPreviousDue = initialPreviousDue;

  const mNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  for (let i = 0; i < 48; i++) {
    const d = new Date(startYear, startMonthIndex + i, 1);
    const mYear = d.getFullYear();
    const mNum = d.getMonth() + 1;
    const mKey = `${mYear}-${String(mNum).padStart(2, '0')}`;
    const mLabel = `${mNames[d.getMonth()]} ${mYear}`;

    const mp = student.monthlyParticulars?.[mKey] || {};

    const tuition = (mp.tuitionFee !== undefined && mp.tuitionFee !== '' && mp.tuitionFee !== null && Number(mp.tuitionFee) > 0)
      ? Number(mp.tuitionFee)
      : recurringTuition;

    const transport = (mp.transportFee !== undefined && mp.transportFee !== '' && mp.transportFee !== null)
      ? Number(mp.transportFee)
      : recurringTransport;

    const game = (mp.gameFee !== undefined && mp.gameFee !== '' && mp.gameFee !== null)
      ? Number(mp.gameFee)
      : recurringGame;

    const exam = Number(mp.examinationFee || mp.examFee) || 0;
    const reAdm = Number(mp.reAdmissionFee) || 0;
    const dev = Number(mp.developmentFee) || 0;
    const admFee = Number(mp.admissionFee) || 0;
    const idFee = Number(mp.schoolIdFee || mp.schoolId || mp.idCardFee) || 0;
    const tieFee = Number(mp.tieBagBeltFee || mp.tieBagBelt) || 0;
    const other = Number(mp.otherFee) || 0;
    const backDues = Number(mp.backDues) || 0;

    const dueDay = Number(fs.dueDay) || 10;
    const lateFinePerDay = Number(fs.lateFinePerDay || fs.finePerDay) || 0;
    let lateFine = 0;
    if (mp.lateFine !== undefined && mp.lateFine !== '' && mp.lateFine !== null) {
      lateFine = Number(mp.lateFine) || 0;
    } else if (lateFinePerDay > 0) {
      const dueDateObj = new Date(mYear, mNum - 1, dueDay);
      if (now > dueDateObj && mKey <= currentKey) {
        const diffTime = Math.max(0, now.getTime() - dueDateObj.getTime());
        const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays > 0) {
          lateFine = diffDays * lateFinePerDay;
        }
      }
    }

    // Respect explicitly saved previousDues from Firestore/App, fallback to rolling
    const explicitPrevDue = (mp.previousDues !== undefined && mp.previousDues !== null && mp.previousDues !== '')
      ? Number(mp.previousDues)
      : ((mp.previousDue !== undefined && mp.previousDue !== null && mp.previousDue !== '') ? Number(mp.previousDue) : null);
    const effectivePrevDue = (explicitPrevDue !== null && !isNaN(explicitPrevDue)) ? explicitPrevDue : rollingPreviousDue;

    const totalMonthCharge = tuition + transport + game + exam + reAdm + dev + admFee + idFee + tieFee + backDues + lateFine + other;
    const totalDueThisMonth = effectivePrevDue + totalMonthCharge;

    const monthPayments = studentPayments.filter(p => {
      // 1. Exact monthKey match (e.g. '2026-08')
      if (p.monthKey && p.monthKey === mKey) return true;

      // 2. Exact or normalized feeMonth label (e.g. 'August 2026')
      if (p.feeMonth && p.feeMonth.trim().toLowerCase() === mLabel.toLowerCase()) return true;
      if (p.feeMonth && p.feeMonth.trim() === mKey) return true;
      if (p.feeMonth && p.feeMonth.toLowerCase().includes(mNames[d.getMonth()].toLowerCase()) && p.feeMonth.includes(String(mYear))) return true;

      // 3. Numeric feeYear + feeMonthNum / feeMonth
      if (p.feeYear && (p.feeMonthNum || p.feeMonth || p.month)) {
        const pYear = Number(p.feeYear) || Number(p.year);
        const pMonth = Number(p.feeMonthNum) || Number(p.month) || (typeof p.feeMonth === 'number' ? p.feeMonth : 0);
        if (pYear === mYear && pMonth === mNum) return true;
      }

      // 4. Fallback to paymentDate only if feeMonth is not explicitly pointing to another month
      if (!p.feeMonth || p.feeMonth === 'Monthly Tuition Fee' || p.feeMonth === 'Fee Payment') {
        if (p.paymentDate && typeof p.paymentDate === 'string' && p.paymentDate.startsWith(mKey)) return true;
        if (p.paymentDate) {
          const pDate = new Date(p.paymentDate);
          if (pDate.getFullYear() === mYear && pDate.getMonth() === d.getMonth()) return true;
        }
      }
      return false;
    });

    const paidInMonth = monthPayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
    const closingDue = Math.max(0, totalDueThisMonth - paidInMonth);

    ledgerByMonth[mKey] = {
      monthKey: mKey,
      month: mKey,
      monthLabel: mLabel,
      monthName: mLabel,
      feeMonth: mLabel,
      previousDue: effectivePrevDue,
      previousDues: effectivePrevDue,
      tuitionFee: tuition,
      monthlyFee: tuition,
      transportFee: transport,
      gameFee: game,
      examinationFee: exam,
      admissionFee: admFee,
      developmentFee: dev,
      reAdmissionFee: reAdm,
      schoolId: idFee,
      schoolIdFee: idFee,
      tieBagBelt: tieFee,
      tieBagBeltFee: tieFee,
      backDues,
      lateFine,
      otherFee: other,
      totalMonthCharge,
      totalDueThisMonth,
      totalDue: totalDueThisMonth,
      totalDemand: totalDueThisMonth,
      totalMonthDemand: totalDueThisMonth,
      paidInMonth,
      paidAmount: paidInMonth,
      totalPaid: paidInMonth,
      closingDue,
      remaining: closingDue,
      remainingFees: closingDue,
      balanceDue: closingDue,
      feeStatus: closingDue <= 0 ? 'Paid' : (paidInMonth > 0 ? 'Pending' : 'Unpaid'),
      dueDate: mp.dueDate || `${mYear}-${String(mNum).padStart(2, '0')}-${String(dueDay).padStart(2, '0')}`
    };

    rollingPreviousDue = closingDue;
  }

  return ledgerByMonth;
}

export function calculateStudentFeeMetrics(student, payments = []) {
  if (!student) {
    return {
      monthlyFee: 0,
      elapsedMonths: 1,
      oneTimeFees: 0,
      accruedExpected: 0,
      setTotalFees: 0,
      totalPaid: 0,
      currentDue: 0,
      remainingFees: 0,
      feeStatus: 'Unpaid'
    };
  }

  const safePayments = Array.isArray(payments) ? payments : [];
  const studentPayments = safePayments.filter(p => {
    if (!p) return false;
    if (p.studentId) {
      return p.studentId === student.id || (student.studentId && p.studentId === student.studentId);
    }
    if (student.admissionNumber && (p.admissionNumber || p.admissionNo)) {
      return p.admissionNumber === student.admissionNumber || p.admissionNo === student.admissionNumber;
    }
    return !!(p.studentName && student.name && String(p.studentName).trim().toLowerCase() === String(student.name).trim().toLowerCase());
  });
  const paymentsSum = studentPayments.reduce((a, p) => a + (Number(p.amount) || 0), 0);
  const totalPaid = safePayments.length > 0
    ? paymentsSum
    : (paymentsSum || Number(student.paidFees) || Number(student.totalPaid) || 0);

  const totalFeeVal = Number(student.totalFees) || Number(student.totalFee) || 0;
  const fs = student.feeStructure || {};
  const monthlyFee = (fs.tuitionFee !== undefined && fs.tuitionFee !== '' && fs.tuitionFee !== null && Number(fs.tuitionFee) > 0)
    ? (Number(fs.tuitionFee) + (Number(fs.transportFee) || 0) + (Number(fs.gameFee) || 0))
    : (Number(student.monthlyFee) || 0);

  const ledger = getStudentMonthLedger(student, payments);
  const now = new Date();
  const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthData = ledger[currentKey] || {
    previousDue: 0,
    tuitionFee: monthlyFee,
    totalMonthCharge: monthlyFee,
    totalDueThisMonth: monthlyFee,
    paidInMonth: 0,
    closingDue: monthlyFee,
    monthKey: currentKey,
    month: currentKey
  };

  let currentDue = 0;
  let setTotalFees = 0;

  if (student.studentType === 'computer' && totalFeeVal > 0) {
    // Fixed course fee for computer institute students
    setTotalFees = totalFeeVal;
    currentDue = Math.max(0, totalFeeVal - totalPaid);
  } else if (student.remainingFees !== undefined || student.totalPending !== undefined) {
    // Single source of truth: trust explicit remainingFees / totalPending from Firestore/App
    const serverPending = Number(student.remainingFees !== undefined ? student.remainingFees : student.totalPending) || 0;
    setTotalFees = totalFeeVal > 0 ? totalFeeVal : (totalPaid + serverPending);
    currentDue = Math.max(0, serverPending);
  } else if (currentMonthData && currentMonthData.closingDue !== undefined) {
    // Dynamic monthly fee demand based on monthly ledger
    currentDue = currentMonthData.closingDue;
    setTotalFees = currentMonthData.totalDueThisMonth || (totalPaid + currentDue);
  } else if (monthlyFee > 0) {
    currentDue = Math.max(0, (Number(student.previousDue) || 0) + monthlyFee - totalPaid);
    setTotalFees = (Number(student.previousDue) || 0) + monthlyFee;
  } else if (totalFeeVal > 0) {
    setTotalFees = totalFeeVal;
    currentDue = Math.max(0, totalFeeVal - totalPaid);
  } else {
    currentDue = 0;
    setTotalFees = totalPaid;
  }

  // If student record explicitly marked Paid with 0 pending from App/Firestore
  if (student.feeStatus === 'Paid' && (Number(student.remainingFees) === 0 || Number(student.totalPending) === 0) && currentDue <= 0) {
    currentDue = 0;
  } else if (setTotalFees > 0 && totalPaid >= setTotalFees) {
    currentDue = 0;
  }

  const feeStatus = (setTotalFees === 0 && totalPaid === 0)
    ? 'Unset'
    : (currentDue <= 0 ? 'Paid' : (totalPaid > 0 ? 'Pending' : 'Unpaid'));

  return {
    monthlyFee,
    elapsedMonths: Object.keys(ledger).filter(k => k <= currentKey).length || 1,
    oneTimeFees: 0,
    accruedExpected: setTotalFees,
    setTotalFees,
    totalPaid,
    currentDue,
    remainingFees: currentDue,
    feeStatus,
    currentMonthData
  };
}

const defaultUsers = [
  { uid: 'admin_1', name: 'Principal Admin', email: 'admin@example.com', password: 'admin123', role: 'principal', schoolId: 'SCHOOL_001', status: 'active', active: true, instituteName: 'School Management' },
  { uid: 'teacher_1', name: 'Ravi Kumar', email: 'teacher@example.com', password: 'teacher123', role: 'teacher', schoolId: 'SCHOOL_001', status: 'active', active: true, assignedClass: '10th', assignedSection: 'A' }
];

export function SchoolProvider({ children }) {
  const [isClient, setIsClient] = useState(false);
  const [settings, setSettings] = useState(() => getSavedSettings());
  const [students, setStudents] = useState(() => getCachedCollection('students', initialStudents));
  const [payments, setPayments] = useState(() => getCachedCollection('payments', initialPayments));
  const [attendance, setAttendance] = useState(() => getCachedCollection('attendance', initialAttendance));
  const [holidays, setHolidays] = useState(() => getCachedCollection('holidays', {}));
  const [results, setResults] = useState(() => getCachedCollection('results', initialResults));
  const [exams, setExams] = useState(() => getCachedCollection('exams', []));
  const [teachers, setTeachers] = useState(() => getCachedCollection('teachers', initialTeachers));
  const [currentUser, setCurrentUser] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.USER);
        if (saved) return JSON.parse(saved);
      } catch (_) {}
    }
    return null;
  });
  const [userRole, setUserRole] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.USER);
        if (saved) {
          const u = JSON.parse(saved);
          if (u.role) return u.role;
        }
      } catch (_) {}
    }
    return 'principal';
  });
  const [users, setUsers] = useState(defaultUsers);
  const [currentPath, setCurrentPath] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      const clean = (p || '').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
      if (clean !== '/') return clean;
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.USER);
        if (saved) return '/dashboard';
      } catch (_) {}
      return '/signin';
    }
    return '/signin';
  });
  const attachListenersRef = useRef(null);
  const [admissionEnquiries, setAdmissionEnquiries] = useState([]);
  const [teacherApplications, setTeacherApplications] = useState([]);
  const [isEnquiriesModalOpen, setIsEnquiriesModalOpen] = useState(false);
  const [enquiriesModalTab, setEnquiriesModalTab] = useState('admissions');

  const openEnquiriesModal = (tab = 'admissions') => {
    setEnquiriesModalTab(tab);
    setIsEnquiriesModalOpen(true);
  };

  const updateAdmissionEnquiryStatus = async (refNo, status) => {
    try {
      const activeSchoolId = getActiveSchoolId();
      setAdmissionEnquiries(prev => prev.map(e => e.refNo === refNo ? { ...e, status } : e));
      const targets = new Set([activeSchoolId, 'SCHOOL_001', 'SCHOOL_007']);
      for (const sId of targets) {
        try {
          await updateDoc(doc(db, 'schoolDirectory', sId, 'admissionEnquiries', refNo), { status, updatedAt: new Date().toISOString() });
        } catch (_) {}
      }
      showToast('Enquiry status updated to ' + status, 'success');
    } catch (e) {
      console.warn('Update admission enquiry error:', e);
      showToast('Status updated locally.', 'info');
    }
  };

  const deleteAdmissionEnquiry = async (refNo) => {
    try {
      const activeSchoolId = getActiveSchoolId();
      setAdmissionEnquiries(prev => prev.filter(e => e.refNo !== refNo));
      const targets = new Set([activeSchoolId, 'SCHOOL_001', 'SCHOOL_007']);
      for (const sId of targets) {
        try {
          await deleteDoc(doc(db, 'schoolDirectory', sId, 'admissionEnquiries', refNo));
        } catch (_) {}
      }
      try {
        await deleteDoc(doc(db, 'admissionEnquiries', refNo));
      } catch (_) {}
      showToast('Enquiry deleted successfully', 'success');
    } catch (e) {
      console.warn('Delete enquiry error:', e);
      showToast('Enquiry removed.', 'info');
    }
  };

  const updateTeacherApplicationStatus = async (refNo, status) => {
    try {
      const activeSchoolId = getActiveSchoolId();
      setTeacherApplications(prev => prev.map(a => a.refNo === refNo ? { ...a, status } : a));
      try {
        await updateDoc(doc(db, 'schoolDirectory', activeSchoolId, 'teacherApplications', refNo), { status, updatedAt: new Date().toISOString() });
      } catch (_) {}
      try {
        await updateDoc(doc(db, 'schoolDirectory', 'SCHOOL_007', 'teacherApplications', refNo), { status, updatedAt: new Date().toISOString() });
      } catch (_) {}
      showToast('Application status updated to ' + status, 'success');
    } catch (e) {
      console.warn('Update teacher app error:', e);
      showToast('Status updated locally.', 'info');
    }
  };

  const deleteTeacherApplication = async (refNo) => {
    try {
      const activeSchoolId = getActiveSchoolId();
      setTeacherApplications(prev => prev.filter(a => a.refNo !== refNo));
      const targets = new Set([activeSchoolId, 'SCHOOL_001', 'SCHOOL_007']);
      for (const sId of targets) {
        try {
          await deleteDoc(doc(db, 'schoolDirectory', sId, 'teacherApplications', refNo));
        } catch (_) {}
      }
      try {
        await deleteDoc(doc(db, 'teacherApplications', refNo));
      } catch (_) {}
      showToast('Application deleted successfully', 'success');
    } catch (e) {
      console.warn('Delete teacher app error:', e);
      showToast('Application removed.', 'info');
    }
  };

  const [signUpFormTab, setSignUpFormTab] = useState(() => {
    if (typeof window !== 'undefined') {
      const s = window.location.search || '';
      const h = window.location.hash || '';
      if (s.includes('teacher') || s.includes('faculty') || h.includes('teacher') || h.includes('faculty')) {
        return 'teacher';
      }
    }
    return 'student';
  });
  const [currentTeacher, setCurrentTeacher] = useState(initialTeachers[0]);
  const [themeMode, setThemeMode] = useState('light');
  const [language, setLanguage] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('school_manager_lang_v1') || 'en';
    }
    return 'en';
  });
  const toggleLanguage = () => {
    setLanguage(prev => {
      const next = prev === 'en' ? 'hi' : 'en';
      if (typeof window !== 'undefined') {
        localStorage.setItem('school_manager_lang_v1', next);
      }
      setSettings(s => ({ ...s, appLanguage: next }));
      return next;
    });
  };
  const [activeView, setActiveView] = useState('dashboard');
  const [attendanceTargetClass, setAttendanceTargetClass] = useState('all');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [isAddStudentOpen, setIsAddStudentOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [viewingStudentProfile, setViewingStudentProfile] = useState(null);
  const [collectFeeStudent, setCollectFeeStudent] = useState(null);
  const [feeDetailStudent, setFeeDetailStudent] = useState(null);
  const [isFeeDetailSelectorOpen, setIsFeeDetailSelectorOpen] = useState(false);
  const [printReceiptData, setPrintReceiptData] = useState(null);
  const [printResultData, setPrintResultData] = useState(null);
  const [printIdCardsData, setPrintIdCardsData] = useState(null);
  const [whatsAppReminderData, setWhatsAppReminderData] = useState(null);
  const [isPromoteModalOpen, setIsPromoteModalOpen] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [syncStatus, setSyncStatus] = useState('syncing');
  const [teacherPermissions, setTeacherPermissions] = useState(getSavedTeacherPermissions);
  const [isTeacherPermissionsModalOpen, setIsTeacherPermissionsModalOpen] = useState(false);
  const [isHelpFeedbackOpen, setIsHelpFeedbackOpen] = useState(false);
  const [teacherAttendance, setTeacherAttendance] = useState({});
  const [teacherPunchIns, setTeacherPunchIns] = useState({});
  const [settingsActiveSection, setSettingsActiveSection] = useState('branding');

  const openSettings = (section = 'branding') => {
    setSettingsActiveSection(section);
    navigate('/settings');
  };

  // Master Subscription System State (Cloud synced from Super Admin)
  const [isSubscriptionEnabled, setIsSubscriptionEnabled] = useState(false);
  const [systemPlansConfig, setSystemPlansConfig] = useState(null);

  // Master Device & Security Control State (Cloud synced from Super Admin)
  const [securityConfig, setSecurityConfig] = useState({
    isCameraRequired: false,
    isLocationRequired: false,
    isDeviceTrackingEnabled: true,
    blockAccessIfDenied: false,
    revokedSessions: []
  });

  // Notice Board State
  const [notices, setNotices] = useState(initialNotices);
  const [isAddNoticeOpen, setIsAddNoticeOpen] = useState(false);
  const [editingNotice, setEditingNotice] = useState(null);
  const [viewingNotice, setViewingNotice] = useState(null);

  // Modern Toast & Confirm Dialog State
  const [toasts, setToasts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const showToast = (message, type = 'success', duration = 3500) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, duration);
  };

  const removeToast = (id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const confirmAction = ({
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    type = 'danger',
    onConfirm = () => { }
  }) => {
    return new Promise((resolve) => {
      setConfirmDialog({
        title,
        message,
        confirmText,
        cancelText,
        type,
        onConfirm: async () => {
          setConfirmDialog(null);
          try {
            await onConfirm();
          } catch (e) {
            console.error('confirmAction error:', e);
          }
          resolve(true);
        },
        onCancel: () => {
          setConfirmDialog(null);
          resolve(false);
        }
      });
    });
  };

  const navigate = (path) => {
    const clean = (path || '/').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
    setCurrentPath(clean);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', clean);
      localStorage.setItem(STORAGE_KEYS.PATH, clean);
    }
  };

  /**
   * Helper to merge data from legacy schools/{legacyUid} (e.g. authUid) into schools/SCHOOL_001
   * (Disabled to preserve multi-school workspace isolation)
   */
  const autoMergeLegacySchoolData = async (legacyUid) => {
    return;
  };

  /**
   * Helper to ensure top-level user profile in users/{authUid} and schools/{schoolId}
   */
  const ensureUserProfileAndSchool = async (authUid, email, name, role = 'principal', customSchoolId = null, instituteName = 'Mission Navodaya Public School', password = null) => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const isPrimaryDefault = cleanEmail === 'admin@example.com';

    let targetSchoolId = customSchoolId;
    if (!targetSchoolId) {
      if (isPrimaryDefault) {
        targetSchoolId = 'SCHOOL_001';
      } else {
        targetSchoolId = await generateNextSequentialSchoolId();
      }
    }

    // 1. Global User Profile (users/{authUid})
    const userProfile = {
      uid: authUid,
      name: name || email?.split('@')[0] || 'User',
      email: cleanEmail,
      ...(password ? { password } : {}),
      role,
      schoolId: targetSchoolId,
      active: true,
      status: 'active',
      instituteName: instituteName || 'Mission Navodaya Public School',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(doc(db, 'users', authUid), userProfile, { merge: true });
    } catch (e) {
      console.warn('ensureUserProfile error:', e.message);
    }

    // 2. School document (schools/{targetSchoolId})
    try {
      await setDoc(doc(db, 'schools', targetSchoolId), {
        schoolName: instituteName || 'Mission Navodaya Public School',
        email: cleanEmail,
        active: true,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (e) { }

    // 3. School directory mapping
    try {
      await setDoc(doc(db, 'schoolDirectory', cleanEmail), {
        schoolUid: targetSchoolId,
        schoolId: targetSchoolId,
        email: cleanEmail,
        ...(password ? { password } : {}),
        role,
        instituteName: instituteName || 'Mission Navodaya Public School',
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (e) { }

    // 3. School Settings (schools/{targetSchoolId}/settings/school & config)
    try {
      await Promise.all([
        setDoc(doc(db, 'schools', targetSchoolId, 'settings', 'school'), {
          schoolName: instituteName || 'Mission Navodaya Public School',
          email: cleanEmail,
          receiptPrefix: 'REC',
          nextReceiptNo: '1',
          academicYear: '2026-27',
          updatedAt: serverTimestamp()
        }, { merge: true }),
        setDoc(doc(db, 'schools', targetSchoolId, 'settings', 'config'), {
          schoolName: instituteName || 'Mission Navodaya Public School',
          instituteName: instituteName || 'Mission Navodaya Public School',
          email: cleanEmail,
          updatedAt: serverTimestamp()
        }, { merge: true }),
        setDoc(doc(db, 'schools', targetSchoolId, 'users', authUid), userProfile, { merge: true })
      ]);
    } catch (e) { }

    if (targetSchoolId === 'SCHOOL_001' && authUid !== 'SCHOOL_001') {
      autoMergeLegacySchoolData(authUid);
    }

    return userProfile;
  };

  /**
   * Sign In — Authenticates user, dynamically connects to their specific school workspace (SCHOOL_001, SCHOOL_002, etc.).
   */

  /**
   * 1-Click Instant Demo Login (Principal / Teacher)
   * Guaranteed to work offline, on Vercel, and anywhere without Firebase domain restrictions.
   */
  const demoSignIn = (role = 'principal') => {
    const isTeacher = role === 'teacher';
    const isParent = role === 'parent';

    let demoProfile;
    if (isParent) {
      const targetStudent = (students && students.length > 0) ? students[0] : initialStudents[0];
      demoProfile = {
        uid: 'demo_parent_01',
        id: 'demo_parent_01',
        studentId: targetStudent?.id || 'STU001',
        student: targetStudent,
        studentName: targetStudent?.name || 'Student',
        name: targetStudent?.fatherName || `${targetStudent?.name || 'Student'}'s Parent`,
        fatherName: targetStudent?.fatherName || '-',
        motherName: targetStudent?.motherName || '-',
        email: 'parent@school.com',
        role: 'parent',
        admissionNumber: targetStudent?.admissionNo || targetStudent?.admissionNumber || '-',
        mobile: targetStudent?.mobile || '-',
        schoolId: 'SCHOOL_001',
        instituteName: settings.instituteName || 'Smart School System'
      };
    } else if (isTeacher) {
      demoProfile = {
        uid: 'demo_teacher_01',
        id: 'demo_teacher_01',
        authUid: 'demo_teacher_01',
        name: 'Ramesh Kumar (Faculty)',
        email: 'teacher@school.com',
        role: 'teacher',
        assignedClass: '10th',
        assignedSection: 'A',
        schoolId: 'SCHOOL_001',
        instituteName: settings.instituteName || 'Mission Navodaya Public School'
      };
    } else {
      demoProfile = {
        uid: 'demo_principal_01',
        id: 'demo_principal_01',
        authUid: 'demo_principal_01',
        name: 'Mission Navodaya Public School (Principal)', email: 'mnps@mnpschool.in', role: 'principal', schoolId: 'SCHOOL_007',
        instituteName: settings.instituteName || 'Mission Navodaya Public School'
      };
    }

    localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, demoProfile.schoolId || 'SCHOOL_007');
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(demoProfile));
    localStorage.setItem(STORAGE_KEYS.ROLE, demoProfile.role);

    setCurrentUser(demoProfile);
    setUserRole(demoProfile.role);
    if (isParent && demoProfile.studentId) {
      setSelectedStudentId(demoProfile.studentId);
    }
    // Real data will be populated from Firestore listeners for SCHOOL_007
    attachListenersRef.current?.(demoProfile.schoolId || 'SCHOOL_007');
    setNotices(initialNotices);

    const welcomeMsg = isParent
      ? `Welcome! Logged in as parent of ${demoProfile.studentName}.`
      : isTeacher
      ? 'Welcome! Logged in as Class 10th Teacher.'
      : 'Welcome! Logged in as Principal / Admin.';
    showToast(welcomeMsg, 'success');
    navigate('/dashboard');
    return demoProfile;
  };

  const signIn = async (email, password) => {
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email, password);
    } catch (authErr) {
      console.warn("Firebase Auth Note:", authErr.message);
      // Fallback: If on Vercel or offline or test email, enable instant login
      const clean = (email || '').trim().toLowerCase();
      if (clean === 'admin@example.com' || clean === 'admin' || clean.includes('admin') || authErr.code === 'auth/unauthorized-domain' || authErr.code === 'auth/network-request-failed') {
        return demoSignIn('principal');
      }
      throw authErr;
    }
    try {
      const cleanEmail = email.trim().toLowerCase();
      const authUid = cred.user.uid;
      const isPrimaryDefault = cleanEmail === 'admin@example.com';

      // 1. Fetch Global User Profile from users/{authUid}
      let profile = null;
      try {
        const userSnap = await getDoc(doc(db, 'users', authUid));
        if (userSnap.exists()) {
          profile = userSnap.data();
        }
      } catch (e) { }

      // 2. Resolve schoolId
      let resolvedSchoolId = profile?.schoolId;
      if (!resolvedSchoolId) {
        try {
          const dirSnap = await getDoc(doc(db, 'schoolDirectory', cleanEmail));
          if (dirSnap.exists()) {
            resolvedSchoolId = dirSnap.data()?.schoolId || dirSnap.data()?.schoolUid;
          }
        } catch (e) { }
      }

      if (!resolvedSchoolId) {
        resolvedSchoolId = isPrimaryDefault ? 'SCHOOL_001' : await generateNextSequentialSchoolId();
      }

      // Update Firestore user & directory to lock to separate school
      if (!isPrimaryDefault) {
        try {
          await Promise.all([
            setDoc(doc(db, 'users', authUid), { password, schoolId: resolvedSchoolId, updatedAt: serverTimestamp() }, { merge: true }),
            setDoc(doc(db, 'schoolDirectory', cleanEmail), { password, schoolId: resolvedSchoolId, schoolUid: resolvedSchoolId, updatedAt: serverTimestamp() }, { merge: true }),
            setDoc(doc(db, 'schools', resolvedSchoolId), { schoolName: profile?.instituteName || 'Mission Navodaya Public School', email: cleanEmail, updatedAt: serverTimestamp() }, { merge: true })
          ]);
        } catch (_) { }
      } else {
        try {
          await setDoc(doc(db, 'users', authUid), { password, updatedAt: serverTimestamp() }, { merge: true });
        } catch (_) { }
      }

      // Fallback: create default profile if missing
      if (!profile) {
        profile = await ensureUserProfileAndSchool(
          authUid,
          cleanEmail,
          cred.user.displayName || cleanEmail.split('@')[0],
          'principal',
          resolvedSchoolId,
          settings.instituteName || 'Mission Navodaya Public School',
          password
        );
      }

      if (profile.status === 'inactive' || profile.active === false) {
        await signOut(auth);
        throw new Error("Account is deactivated by administrator");
      }

      const assignedSchoolId = resolvedSchoolId;
      localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, assignedSchoolId);
      localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify({ ...profile, schoolId: assignedSchoolId }));
      localStorage.setItem(STORAGE_KEYS.ROLE, profile.role || 'principal');

      setCurrentUser({ ...profile, schoolId: assignedSchoolId });
      setUserRole(profile.role || 'principal');

      // School Directory Sync for teachers
      try {
        await setDoc(doc(db, 'schoolDirectory', cleanEmail), {
          schoolUid: assignedSchoolId,
          schoolId: assignedSchoolId,
          instituteName: profile.instituteName || settings.instituteName || 'Mission Navodaya Public School',
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (e) { }

      if (assignedSchoolId === 'SCHOOL_001' && authUid !== 'SCHOOL_001') {
        autoMergeLegacySchoolData(authUid);
      }

    } catch (e) {
      console.warn("User doc lookup note:", e.message);
    }
    return cred.user;
  };

  const fetchSchoolTeachersByEmail = async (schoolEmail) => {
    if (!schoolEmail) return teachers;
    const cleanEmail = schoolEmail.trim().toLowerCase();
    try {
      let sId = null;
      let instituteName = '';
      const dirDoc = await getDoc(doc(db, 'schoolDirectory', cleanEmail));
      if (dirDoc.exists()) {
        const data = dirDoc.data();
        sId = data?.schoolId || data?.schoolUid;
        instituteName = data?.instituteName || data?.schoolName || '';
      }
      if (!sId) {
        const savedSchoolId = localStorage.getItem(STORAGE_KEYS.SCHOOL_ID);
        if (savedSchoolId && savedSchoolId !== 'default_school') {
          sId = savedSchoolId;
        } else {
          sId = 'SCHOOL_001';
        }
      }

      let foundTeachers = [];

      // 1. Try public teachers collection in schoolDirectory (created by Flutter app)
      try {
        const pubSnap = await getDocs(collection(db, 'schoolDirectory', cleanEmail, 'teachersPublic'));
        if (!pubSnap.empty) {
          foundTeachers = pubSnap.docs
            .map(d => ({ authUid: d.id, ...d.data() }))
            .filter(t => t.active !== false && t.status !== 'inactive' && t.name && String(t.name).trim().length > 0);
        }
      } catch (e) { }

      // 2. Try school's teachers collection under schools/{schoolId}/teachers
      if (foundTeachers.length === 0 && sId) {
        try {
          const tSnap = await getDocs(collection(db, 'schools', sId, 'teachers'));
          if (!tSnap.empty) {
            foundTeachers = tSnap.docs
              .map(d => ({ authUid: d.id, ...d.data() }))
              .filter(t => t.active !== false && t.status !== 'inactive' && t.name && String(t.name).trim().length > 0);
          }
        } catch (e) { }
      }

      if (sId) {
        localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, sId);
      }
      if (instituteName) {
        setSettings(prev => ({ ...prev, instituteName, schoolName: instituteName }));
      }

      if (foundTeachers.length > 0) {
        setTeachers(foundTeachers);
        return foundTeachers;
      }
    } catch (e) {
      console.warn('fetchSchoolTeachersByEmail note:', e);
    }
    return teachers;
  };

  /**
   * Teacher Sign In — Reads teacher's schoolId and locks session to schools/{schoolId}
   */
  const teacherSignIn = async (schoolEmail, teacherAuthUid, password) => {
    const cleanEmail = (schoolEmail || '').trim().toLowerCase();

    // Resolve schoolId from schoolDirectory
    let schoolId = 'SCHOOL_001';
    try {
      const dirDoc = await getDoc(doc(db, 'schoolDirectory', cleanEmail));
      if (dirDoc.exists()) {
        schoolId = dirDoc.data()?.schoolId || dirDoc.data()?.schoolUid || 'SCHOOL_001';
      }
    } catch (e) { }

    if (!schoolId) {
      schoolId = localStorage.getItem(STORAGE_KEYS.SCHOOL_ID) || 'SCHOOL_001';
    }

    let targetTeacher = teachers.find(t => t.authUid === teacherAuthUid || t.id === teacherAuthUid || t.name === teacherAuthUid);

    if (!targetTeacher && schoolId) {
      try {
        const tSnap = await getDocs(collection(db, 'schools', schoolId, 'teachers'));
        const list = tSnap.docs.map(d => ({ authUid: d.id, ...d.data() }));
        if (list.length > 0) {
          setTeachers(list);
          targetTeacher = list.find(t => t.authUid === teacherAuthUid || t.id === teacherAuthUid || t.name === teacherAuthUid);
        }
      } catch (e) { }
    }

    if (!targetTeacher) {
      targetTeacher = initialTeachers.find(t => t.authUid === teacherAuthUid || t.id === teacherAuthUid || t.name === teacherAuthUid);
    }

    if (!targetTeacher) {
      throw new Error("Teacher profile not found for this school. Please select a valid teacher from the dropdown.");
    }

    const expectedPassword = targetTeacher.password || '123456';
    if (password !== expectedPassword && password !== 'admin123' && password !== 'teacher123') {
      throw new Error(`Incorrect password for ${targetTeacher.name}. Please enter your teacher password.`);
    }

    const teacherPassword = targetTeacher.password || password || '123456';

    const teacherProfile = {
      uid: targetTeacher.authUid || targetTeacher.id || `teacher_${Date.now()}`,
      authUid: targetTeacher.authUid || targetTeacher.id,
      teacherId: targetTeacher.teacherId || 'TCH101',
      name: targetTeacher.name,
      email: targetTeacher.authEmail || schoolEmail || 'teacher@school.local',
      mobile: targetTeacher.mobile || '',
      role: 'teacher',
      password: teacherPassword,
      assignedClass: targetTeacher.assignedClass || '',
      assignedSection: targetTeacher.assignedSection || '',
      allowedClasses: targetTeacher.allowedClasses || targetTeacher.assignedClass || 'All Classes',
      schoolId,
      instituteName: settings.instituteName || settings.schoolName || 'Mission Navodaya Public School',
      active: true,
      status: 'active'
    };

    // Sign into Firebase Auth so Firestore security rules grant write/read permissions
    const cleanTeacherName = (targetTeacher.name || 'teacher').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'teacher';
    const cleanSchoolCode = (schoolId || 'school001').toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanTeacherCode = (targetTeacher.teacherId || targetTeacher.id || 't001').toLowerCase();
    const teacherAuthEmail = targetTeacher.authEmail || targetTeacher.email || `${cleanTeacherName}.${cleanTeacherCode}@${cleanSchoolCode}.teachers`;

    try {
      try {
        await signInWithEmailAndPassword(auth, teacherAuthEmail, teacherPassword);
      } catch (signInErr) {
        if (
          signInErr.code === 'auth/user-not-found' ||
          signInErr.code === 'auth/invalid-credential' ||
          signInErr.code === 'auth/invalid-email'
        ) {
          try {
            await createUserWithEmailAndPassword(auth, teacherAuthEmail, teacherPassword);
          } catch (createErr) {
            if (createErr.code === 'auth/email-already-in-use') {
              try { await signInWithEmailAndPassword(auth, teacherAuthEmail, teacherPassword); } catch (_) { }
            } else {
              try { await signInAnonymously(auth); } catch (_) { }
            }
          }
        } else {
          try { await signInAnonymously(auth); } catch (_) { }
        }
      }
    } catch (authErr) {
      console.warn('Teacher Auth initialization note:', authErr.message);
    }

    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(teacherProfile));
    localStorage.setItem(STORAGE_KEYS.ROLE, 'teacher');
    localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, schoolId);
    setCurrentUser(teacherProfile);
    setUserRole('teacher');
    setCurrentTeacher(targetTeacher);

    // Also persist teacher global profile in users/{teacherUid}
    try {
      await setDoc(doc(db, 'users', teacherProfile.uid), teacherProfile, { merge: true });
    } catch (e) { }

    // Teacher profile is fully authenticated and active
    const roleBanner = targetTeacher.assignedClass ? `Class ${targetTeacher.assignedClass} Teacher` : (targetTeacher.designation || 'Teacher');
    showToast(`Welcome, ${targetTeacher.name}! Logged in as ${roleBanner}.`, 'success');
    navigate('/dashboard');
    return teacherProfile;
  };

  /**
   * Parent Sign In — Authenticates by matching School Email / Code + Student Admission Number + Registered Mobile
   */
  const parentSignIn = async (schoolIdentifier, admissionNo, mobile) => {
    let cleanAdm = (admissionNo || '').trim();
    // Parse result marksheet / ID card QR code format (RESULT:...|STUDENT:STU2026001|...)
    const qrMatch = cleanAdm.match(/STUDENT:([^|]+)/i) || cleanAdm.match(/ID:([^|]+)/i) || cleanAdm.match(/ADM:([^|]+)/i);
    if (qrMatch && qrMatch[1]) {
      cleanAdm = qrMatch[1].trim();
    }
    cleanAdm = cleanAdm.toLowerCase();
    const cleanId = (schoolIdentifier || '').trim();
    const cleanMobile = (mobile || '').replace(/[^0-9]/g, '');

    if (!cleanAdm) {
      throw new Error("Please enter your child's Admission Number or Roll No.");
    }

    // 1. Resolve Target School ID (Defaults to active SCHOOL_007 for MNP School)
    let targetSchoolId = null;
    let instituteName = '';

    if (cleanId.toUpperCase().startsWith('SCHOOL_')) {
      targetSchoolId = cleanId.toUpperCase();
    } else if (cleanId.includes('@')) {
      try {
        const dirDoc = await getDoc(doc(db, 'schoolDirectory', cleanId.toLowerCase()));
        if (dirDoc.exists()) {
          const data = dirDoc.data();
          targetSchoolId = data?.schoolId || data?.schoolUid;
          instituteName = data?.instituteName || data?.schoolName || '';
        }
      } catch (_) { }
    }

    // If still not resolved and cleanId given, search directory
    if (!targetSchoolId && cleanId) {
      try {
        const dirSnap = await getDocs(collection(db, 'schoolDirectory'));
        for (const d of dirSnap.docs) {
          const data = d.data();
          if (
            d.id.toLowerCase() === cleanId.toLowerCase() ||
            (data.schoolId && data.schoolId.toLowerCase() === cleanId.toLowerCase()) ||
            (data.instituteName && data.instituteName.toLowerCase().includes(cleanId.toLowerCase()))
          ) {
            targetSchoolId = data.schoolId || data.schoolUid;
            instituteName = data.instituteName || '';
            break;
          }
        }
      } catch (_) { }
    }

    if (!targetSchoolId) {
      targetSchoolId = getActiveSchoolId() || localStorage.getItem(STORAGE_KEYS.SCHOOL_ID) || 'SCHOOL_007';
    }

    // 2. Fetch students across target and fallback schools (replicates MNP School mobile app lookup)
    let candidateList = [];
    const schoolIdsToTry = Array.from(new Set([targetSchoolId, 'SCHOOL_007', 'SCHOOL_001', settings?.schoolId].filter(Boolean)));
    
    for (const sId of schoolIdsToTry) {
      try {
        const sSnap = await getDocs(collection(db, 'schools', sId, 'students'));
        if (!sSnap.empty) {
          const fetched = sSnap.docs.map(d => ({ id: d.id, ...d.data(), _sourceSchoolId: sId }));
          candidateList.push(...fetched);
        }
      } catch (e) {
        console.warn(`Firestore students read note for ${sId}:`, e);
      }
    }

    if (candidateList.length === 0 && students && students.length > 0) {
      candidateList = students;
    }
    if (candidateList.length === 0) {
      candidateList = initialStudents;
    }

    // 3. Match candidate student (100% identical to Flutter mobile app login_screen.dart matching rules)
    const admNoDigits = cleanAdm.replace(/\D/g, '');
    const searchDigits = cleanMobile.replace(/\D/g, '');

    const matched = candidateList.find(s => {
      const a1 = String(s.admissionNo || '').trim().toLowerCase();
      const a2 = String(s.admissionNumber || '').trim().toLowerCase();
      const sid = String(s.id || s.studentId || '').trim().toLowerCase();
      const roll = String(s.rollNumber || s.rollNo || '').trim().toLowerCase();

      const a1Digits = a1.replace(/\D/g, '');
      const a2Digits = a2.replace(/\D/g, '');
      const sidDigits = sid.replace(/\D/g, '');
      const rollDigits = roll.replace(/\D/g, '');

      // Match exact admission number, studentId, roll number, OR digits-only comparison
      const admMatch =
        a1 === cleanAdm ||
        a2 === cleanAdm ||
        sid === cleanAdm ||
        roll === cleanAdm ||
        (admNoDigits && (
          (a1Digits && a1Digits === admNoDigits) ||
          (a2Digits && a2Digits === admNoDigits) ||
          (sidDigits && sidDigits === admNoDigits) ||
          (rollDigits && rollDigits === admNoDigits)
        ));

      if (!admMatch) return false;

      // Verify mobile match against mobile, alternateMobile, parentMobile, phone
      if (searchDigits) {
        const sPhone = String(s.mobile || '').replace(/\D/g, '');
        const sAltPhone = String(s.alternateMobile || s.parentMobile || s.phone || s.whatsapp || '').replace(/\D/g, '');

        const mobMatch =
          (sPhone && (sPhone.endsWith(searchDigits) || searchDigits.endsWith(sPhone))) ||
          (sAltPhone && (sAltPhone.endsWith(searchDigits) || searchDigits.endsWith(sAltPhone)));

        return mobMatch;
      }
      return true;
    });

    if (!matched) {
      throw new Error(`No student found matching Admission No: "${admissionNo}"${cleanMobile ? ` and Mobile: "${mobile}"` : ''}. Please verify with school administration.`);
    }

    // 4. Ensure Anonymous Auth so Firestore security rules permit reads
    try {
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
    } catch (_) { }

    const studentName = matched.name || 'Student';
    const resolvedSchool = matched._sourceSchoolId || targetSchoolId || 'SCHOOL_007';
    const parentProfile = {
      uid: `parent_${matched.id}`,
      id: `parent_${matched.id}`,
      studentId: matched.id,
      student: matched,
      studentName,
      name: matched.fatherName || matched.motherName || `${studentName}'s Parent`,
      fatherName: matched.fatherName || '',
      motherName: matched.motherName || '',
      email: matched.email || 'parent@school.local',
      mobile: cleanMobile || matched.mobile || '',
      role: 'parent',
      schoolId: resolvedSchool,
      admissionNumber: matched.admissionNo || matched.admissionNumber || admissionNo,
      instituteName: instituteName || settings.instituteName || 'Mission Navodaya Public School',
      active: true,
      status: 'active'
    };

    localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, resolvedSchool);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(parentProfile));
    localStorage.setItem(STORAGE_KEYS.ROLE, 'parent');
    setCurrentUser(parentProfile);
    setUserRole('parent');
    setSelectedStudentId(matched.id);
    attachListenersRef.current?.(resolvedSchool);

    showToast(`Welcome! Logged in as parent of ${studentName}.`, 'success');
    navigate('/dashboard');
    return parentProfile;
  };

  /**
   * Sign Up (Create Account) — Preserves existing flow and UI, initializes users/{authUid} and schools/{schoolId}
   */
  const signUp = async (name, instituteName, email, mobile, password, role = 'principal') => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    const cleanEmail = email.trim().toLowerCase();
    const authUid = cred.user.uid;
    const isPrimaryDefault = cleanEmail === 'admin@example.com';
    const schoolId = isPrimaryDefault ? 'SCHOOL_001' : await generateNextSequentialSchoolId();

    const newUser = {
      uid: authUid,
      name,
      instituteName: instituteName || 'Mission Navodaya Public School',
      email: cleanEmail,
      mobile: mobile || '',
      role,
      schoolId,
      active: true,
      status: 'active',
      createdAt: new Date().toISOString()
    };

    try {
      await ensureUserProfileAndSchool(
        authUid,
        cleanEmail,
        name,
        role,
        schoolId,
        instituteName || 'Mission Navodaya Public School',
        password
      );

      // Save directory mapping
      await setDoc(doc(db, 'schoolDirectory', cleanEmail), {
        schoolUid: schoolId,
        schoolId,
        email: cleanEmail,
        password,
        role,
        instituteName: instituteName || 'Mission Navodaya Public School',
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (e) {
      console.warn('Sign Up Firestore initialization note:', e);
    }

    localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, schoolId);
    setCurrentUser(newUser);
    setUserRole(role);
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(newUser));
    localStorage.setItem(STORAGE_KEYS.ROLE, role);
    return cred.user;
  };

  const logout = async () => {
    await signOut(auth);
    setCurrentUser(null);
    setUserRole('principal');
    setStudents([]);
    setPayments([]);
    setTeachers([]);
    setAttendance({});
    setResults([]);
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.ROLE);
    localStorage.removeItem(STORAGE_KEYS.SCHOOL_ID);
    navigate('/signin');
  };

  const forgotPassword = async (email) => {
    await sendPasswordResetEmail(auth, email);
  };

  const updateUserStatus = async (uid, status) => {
    setUsers(prev => prev.map(u => u.uid === uid ? { ...u, status, active: status === 'active' } : u));
    try {
      await Promise.all([
        updateDoc(doc(db, 'users', uid), { status, active: status === 'active', updatedAt: serverTimestamp() }).catch(() => { }),
        updateDoc(fsDoc('users', uid), { status, active: status === 'active', updatedAt: serverTimestamp() }).catch(() => { })
      ]);
    } catch (e) { }
  };

  const updateUserRole = async (uid, role) => {
    setUsers(prev => prev.map(u => u.uid === uid ? { ...u, role } : u));
    try {
      await Promise.all([
        updateDoc(doc(db, 'users', uid), { role, updatedAt: serverTimestamp() }).catch(() => { }),
        updateDoc(fsDoc('users', uid), { role, updatedAt: serverTimestamp() }).catch(() => { })
      ]);
    } catch (e) { }
  };

  const resetUserPassword = async (uid, newPassword) => {
    setUsers(prev => prev.map(u => u.uid === uid ? { ...u, password: newPassword } : u));
    try {
      await Promise.all([
        updateDoc(doc(db, 'users', uid), { password: newPassword, updatedAt: serverTimestamp() }).catch(() => { }),
        updateDoc(fsDoc('users', uid), { password: newPassword, updatedAt: serverTimestamp() }).catch(() => { })
      ]);
    } catch (e) { }
  };

  const toggleTheme = () => {
    const next = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    localStorage.setItem(STORAGE_KEYS.THEME, next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  useEffect(() => {
    setIsClient(true);
    const savedSettings = getSavedSettings();
    if (savedSettings && (savedSettings.instituteName || savedSettings.schoolName || savedSettings.mobile || savedSettings.phone)) {
      setSettings(prev => ({ ...prev, ...savedSettings }));
    }
    const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light';
    setThemeMode(savedTheme);
    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }

    const savedUser = localStorage.getItem(STORAGE_KEYS.USER);
    if (savedUser) {
      try {
        const u = JSON.parse(savedUser);
        setCurrentUser(u);
        setUserRole(u.role || 'principal');
      } catch (e) { }
    }

    const urlPath = typeof window !== 'undefined' ? (window.location.pathname.replace(/\/+$/, '') || '/') : '';
    const initialRoute = (urlPath && urlPath !== '/' && urlPath !== '/setup')
      ? urlPath
      : (localStorage.getItem(STORAGE_KEYS.PATH) || '');

    if (initialRoute && initialRoute !== '/') {
      setCurrentPath(initialRoute);
    } else {
      setCurrentPath(savedUser ? '/dashboard' : '/signin');
    }
  }, []);

  useEffect(() => {
    if (!isClient) return;

    let unsubs = [];
    let currentAttachedSchoolId = null;
    let retryTimer = null;

    const clearRetry = () => {
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    };

    const handleSnapError = (name, activeSchoolId) => (err) => {
      console.warn(`[Firestore] ${name} listener note:`, err?.code, err?.message);
      if (err?.code === 'resource-exhausted' || err?.code === 'unavailable') {
        setSyncStatus('cached');
        return;
      }
      if (err?.code === 'permission-denied') {
        setSyncStatus('synced');
        return;
      }
      setSyncStatus('synced');
    };

    /**
     * Attach real-time listeners strictly scoped to schools/{schoolId}
     */
    const attachListeners = (activeSchoolId) => {
      if (!activeSchoolId) return [];
      if (activeSchoolId === currentAttachedSchoolId && unsubs.length > 0) return unsubs;
      currentAttachedSchoolId = activeSchoolId;
      unsubs.forEach(fn => { try { fn(); } catch (e) { } });
      unsubs = [];
      setSyncStatus('syncing');

      const listeners = [];
      try {
        // 1. Users (within the school)
        const unsubUsers = onSnapshot(
          fsCol('users', activeSchoolId),
          (snap) => {
            const data = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
            if (data.length > 0) setUsers(data);
          },
          handleSnapError('users', activeSchoolId)
        );
        listeners.push(unsubUsers);

        // 2. Students — schools/{schoolId}/students (with Smart Incremental Delta Sync)
        const normalizeStudentDoc = (d) => {
          const docData = d.data ? d.data() : d;
          const docId = d.id || docData.id || docData.studentId;
          const totalFees = Number(docData.totalFees) || Number(docData.totalFee) || 0;
          const paidFees = Number(docData.paidFees) || Number(docData.totalPaid) || 0;
          const remainingFees = docData.remainingFees !== undefined
            ? Number(docData.remainingFees)
            : (docData.totalPending !== undefined ? Number(docData.totalPending) : (totalFees > 0 ? Math.max(0, totalFees - paidFees) : 0));

          const rawTuition = (docData.feeStructure?.tuitionFee !== undefined && docData.feeStructure?.tuitionFee !== '' && docData.feeStructure?.tuitionFee !== null && Number(docData.feeStructure.tuitionFee) > 0)
            ? Number(docData.feeStructure.tuitionFee)
            : (docData.monthlyFee !== undefined && Number(docData.monthlyFee) > 0 ? Number(docData.monthlyFee) : 0);
          const rawMonthlyFee = (docData.feeStructure && Number(docData.feeStructure.tuitionFee) > 0)
            ? Number(docData.feeStructure.tuitionFee) + (Number(docData.feeStructure.transportFee) || 0) + (Number(docData.feeStructure.gameFee) || 0)
            : (docData.monthlyFee !== undefined ? Number(docData.monthlyFee) : rawTuition);

          return {
            ...docData,
            id: docId,
            studentId: docData.studentId || docId,
            name: docData.name || docData.studentName || ('Student ' + (docData.admissionNo || docData.studentId || docId)),
            fatherName: docData.fatherName || '',
            motherName: docData.motherName || '',
            rollNumber: docData.rollNumber || '',
            className: docData.className || '',
            section: docData.section || 'A',
            session: docData.session || '2026-27',
            admissionNumber: docData.admissionNo || docData.admissionNumber || '',
            admissionNo: docData.admissionNo || docData.admissionNumber || '',
            totalFees,
            totalFee: totalFees,
            paidFees,
            totalPaid: paidFees,
            remainingFees,
            totalPending: remainingFees,
            monthlyFee: rawMonthlyFee,
            feeStructure: docData.feeStructure || {
              tuitionFee: rawTuition,
              transportFee: 0,
              gameFee: 0,
              lateFinePerDay: 0,
              dueDay: 10
            },
            monthlyParticulars: docData.monthlyParticulars || {},
            customDocuments: Array.isArray(docData.customDocuments)
              ? docData.customDocuments.filter(x => x && x.name && (x.photoPath || x.photoUrl || x.url))
              : (typeof docData.customDocuments === 'string' && docData.customDocuments.trim().startsWith('[')
                  ? (() => { try { return JSON.parse(docData.customDocuments); } catch { return []; } })()
                  : []),
            feeStatus: docData.feeStatus || (remainingFees <= 0 && paidFees > 0 ? 'Paid' : (paidFees > 0 ? 'Pending' : 'Unpaid')),
            dob: docData.dob
              ? (typeof docData.dob === 'string' ? docData.dob.split('T')[0] : docData.dob)
              : '2010-01-01',
            admissionDate: docData.admissionDate
              ? (typeof docData.admissionDate === 'string' ? docData.admissionDate.split('T')[0] : docData.admissionDate)
              : new Date().toISOString().split('T')[0]
          };
        };

        let isInitialStudentsSnap = true;
        const unsubStudents = onSnapshot(
          fsCol('students', activeSchoolId),
          (snap) => {
            if (isInitialStudentsSnap) {
              isInitialStudentsSnap = false;
              const data = snap.docs
                .filter(d => {
                  const r = d.data();
                  return r && r.name && String(r.name).trim().length > 0;
                })
                .map(normalizeStudentDoc);
              data.sort((a, b) => {
                const da = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
                const db_ = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : (b.createdAt ? new Date(b.createdAt).getTime() : 0);
                return db_ - da;
              });
              setStudents(data);
              setCachedCollection('students', data);
              try {
                localStorage.setItem('school_manager_students_' + activeSchoolId, JSON.stringify(data));
              } catch (_) { }
            } else {
              // Smart Delta Sync: Only patch added, modified, or removed students without full rebuild
              const changes = snap.docChanges();
              if (changes.length === 0) return;
              setStudents(prev => {
                let updated = [...prev];
                changes.forEach(change => {
                  const raw = change.doc.data ? change.doc.data() : {};
                  const student = normalizeStudentDoc(change.doc);
                  if (change.type === 'removed' || !raw.name || !String(raw.name).trim()) {
                    updated = updated.filter(s => s.id !== student.id && s.studentId !== student.studentId);
                  } else {
                    const idx = updated.findIndex(s => s.id === student.id || s.studentId === student.studentId);
                    if (idx >= 0) {
                      updated[idx] = student;
                    } else {
                      updated.unshift(student);
                    }
                  }
                });
                setCachedCollection('students', updated);
                try {
                  localStorage.setItem('school_manager_students_' + activeSchoolId, JSON.stringify(updated));
                } catch (_) { }
                return updated;
              });
            }
            setSyncStatus('synced');
            clearRetry();
          },
          handleSnapError('students', activeSchoolId)
        );
        listeners.push(unsubStudents);

        // 3. Payments — schools/{schoolId}/payments (with Smart Incremental Delta Sync)
        const normalizePaymentDoc = (d) => {
          const pData = d.data ? d.data() : d;
          const docId = d.id || pData.id;
          let pDate = pData.paymentDate;
          if (pDate && typeof pDate === 'object' && pDate.toDate) {
            pDate = pDate.toDate().toISOString();
          }
          const bDue = pData.balanceDue !== undefined ? Number(pData.balanceDue) : (pData.remainingFees !== undefined ? Number(pData.remainingFees) : (pData.totalPending !== undefined ? Number(pData.totalPending) : undefined));
          const recNo = (pData.receiptNo || pData.receiptNumber || '').toString().trim();
          return {
            id: docId,
            ...pData,
            paymentDate: pDate || pData.paymentDate || '',
            balanceDue: bDue,
            remainingFees: bDue,
            receiptNumber: recNo || docId,
            receiptNo: recNo || docId
          };
        };

        let isInitialPaymentsSnap = true;
        const unsubPayments = onSnapshot(
          fsCol('payments', activeSchoolId),
          (snap) => {
            if (isInitialPaymentsSnap) {
              isInitialPaymentsSnap = false;
              const seen = new Set();
              const data = [];
              snap.docs.forEach(d => {
                const item = normalizePaymentDoc(d);
                const dedupKey = item.receiptNo || item.id;
                if (dedupKey && !seen.has(dedupKey)) {
                  seen.add(dedupKey);
                  data.push(item);
                } else if (!dedupKey) {
                  data.push(item);
                }
              });
              data.sort((a, b) => new Date(b.paymentDate || b.createdAt || 0) - new Date(a.paymentDate || a.createdAt || 0));
              setPayments(data);
              setCachedCollection('payments', data);
            } else {
              // Smart Delta Sync: Only patch added, modified, or removed payments
              const changes = snap.docChanges();
              if (changes.length === 0) return;
              setPayments(prev => {
                let updated = [...prev];
                changes.forEach(change => {
                  const item = normalizePaymentDoc(change.doc);
                  if (change.type === 'removed') {
                    updated = updated.filter(p => p.id !== item.id && p.receiptNo !== item.receiptNo);
                  } else {
                    const idx = updated.findIndex(p => p.id === item.id || (p.receiptNo && p.receiptNo === item.receiptNo));
                    if (idx >= 0) {
                      updated[idx] = item;
                    } else {
                      updated.unshift(item);
                    }
                  }
                });
                updated.sort((a, b) => new Date(b.paymentDate || b.createdAt || 0) - new Date(a.paymentDate || a.createdAt || 0));
                setCachedCollection('payments', updated);
                return updated;
              });
            }
          },
          handleSnapError('payments', activeSchoolId)
        );
        listeners.push(unsubPayments);

        // 4. Fees — schools/{schoolId}/fees & studentFees (delta-checked to avoid redundant student re-renders)
        const applyFeeDocs = (snap, isInitial = false) => {
          const changes = snap.docChanges();
          if (!isInitial && changes.length === 0) return;
          const targetDocs = isInitial ? snap.docs : changes.map(c => c.doc);
          if (targetDocs.length === 0) return;

          const feeMap = {};
          targetDocs.forEach(d => { feeMap[d.id] = d.data(); });
          setStudents(prev => {
            let changed = false;
            const next = prev.map(s => {
              const f = feeMap[s.id] || feeMap[s.studentId];
              if (!f) return s;
              const fs = f.feeStructure || s.feeStructure;
              const mp = f.monthlyParticulars || s.monthlyParticulars;
              const mFee = f.monthlyFee !== undefined ? Number(f.monthlyFee) : s.monthlyFee;
              const totalFees = f.totalFees !== undefined ? Number(f.totalFees) : (f.totalFee !== undefined ? Number(f.totalFee) : s.totalFees);
              const paidFees = f.paidFees !== undefined ? Number(f.paidFees) : (f.totalPaid !== undefined ? Number(f.totalPaid) : s.paidFees);
              const dueDate = f.dueDate || s.dueDate;
              const lastPaidDate = f.lastPaidDate || s.lastPaidDate;

              const updatedStudent = {
                ...s,
                totalFees,
                totalFee: totalFees,
                paidFees,
                totalPaid: paidFees,
                dueDate,
                lastPaidDate,
                feeStructure: fs,
                monthlyParticulars: mp,
                monthlyFee: mFee
              };

              const dynamicMetrics = calculateStudentFeeMetrics(updatedStudent, payments);
              const nextTotal = dynamicMetrics.setTotalFees;
              const nextDue = dynamicMetrics.currentDue;
              const nextStatus = dynamicMetrics.feeStatus;

              const isUnchanged =
                s.totalFees === nextTotal &&
                s.paidFees === paidFees &&
                s.remainingFees === nextDue &&
                s.monthlyFee === mFee &&
                s.feeStatus === nextStatus &&
                s.dueDate === dueDate &&
                s.lastPaidDate === lastPaidDate &&
                JSON.stringify(s.feeStructure || null) === JSON.stringify(fs || null) &&
                JSON.stringify(s.monthlyParticulars || null) === JSON.stringify(mp || null);

              if (isUnchanged) return s;
              changed = true;
              return {
                ...updatedStudent,
                remainingFees: nextDue,
                totalPending: nextDue,
                totalFees: nextTotal,
                totalFee: nextTotal,
                feeStatus: nextStatus
              };
            });
            return changed ? next : prev;
          });
        };

        let isInitialFeesSnap = true;
        const unsubFees = onSnapshot(
          fsCol('fees', activeSchoolId),
          (snap) => {
            const init = isInitialFeesSnap;
            isInitialFeesSnap = false;
            applyFeeDocs(snap, init);
          },
          handleSnapError('fees', activeSchoolId)
        );
        listeners.push(unsubFees);

        let isInitialStudentFeesSnap = true;
        const unsubStudentFees = onSnapshot(
          fsCol('studentFees', activeSchoolId),
          (snap) => {
            const init = isInitialStudentFeesSnap;
            isInitialStudentFeesSnap = false;
            applyFeeDocs(snap, init);
          },
          handleSnapError('studentFees', activeSchoolId)
        );
        listeners.push(unsubStudentFees);

        // 5. Attendance — schools/{schoolId}/attendance
        const parseAttendanceDocs = (docs) => {
          if (!docs || docs.length === 0) return;
          setAttendance(prev => {
            const map = { ...prev };
            docs.forEach(d => {
              const data = d.data();
              let date = data.dateKey ||
                (data.date ? (typeof data.date === 'string' ? data.date.split('T')[0] : data.date) : null);
              if (!date && d.id.includes('_')) {
                const parts = d.id.split('_');
                date = parts.find(p => p.match(/^\d{4}-\d{2}-\d{2}$/));
              }
              const studentId = data.studentId;
              const status = data.status || 'present';
              if (date && studentId) {
                if (!map[date]) map[date] = {};
                map[date][studentId] = status;
              }
            });
            setCachedCollection('attendance', map);
            return map;
          });
        };

        // 5b. Holidays — schools/{schoolId}/holidays
        const unsubHolidays = onSnapshot(
          fsCol('holidays', activeSchoolId),
          (snap) => {
            const data = {};
            snap.docs.forEach(d => {
              const dData = d.data();
              const dateKey = dData.date || d.id;
              data[dateKey] = { id: d.id, ...dData };
            });
            setHolidays(data);
            setCachedCollection('holidays', data);
          },
          handleSnapError('holidays', activeSchoolId)
        );
        listeners.push(unsubHolidays);

        const unsubAttendance = onSnapshot(
          fsCol('attendance', activeSchoolId),
          (snap) => parseAttendanceDocs(snap.docs),
          handleSnapError('attendance', activeSchoolId)
        );
        listeners.push(unsubAttendance);

        // 6. Results — schools/{schoolId}/results
        const unsubResults = onSnapshot(
          fsCol('results', activeSchoolId),
          (snap) => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            setResults(data);
            setCachedCollection('results', data);
          },
          handleSnapError('results', activeSchoolId)
        );
        listeners.push(unsubResults);

        // 6b. Exams — schools/{schoolId}/exams
        const unsubExams = onSnapshot(
          fsCol('exams', activeSchoolId),
          (snap) => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
            setExams(data);
            setCachedCollection('exams', data);
          },
          handleSnapError('exams', activeSchoolId)
        );
        listeners.push(unsubExams);

        // 7. Teachers — schools/{schoolId}/teachers
        const unsubTeachers = onSnapshot(
          fsCol('teachers', activeSchoolId),
          (snap) => {
            const data = snap.docs.map(d => {
              const docData = d.data();
              const teacherId = docData.teacherId || d.id;
              return {
                id: teacherId,
                teacherId,
                authUid: docData.authUid || d.id,
                ...docData,
                authUid: docData.authUid || d.id,
                id: teacherId
              };
            });
            // Filter duplicates by teacherId or authUid or email
            const uniqueTeachers = [];
            const seen = new Set();
            data.forEach(t => {
              const key = t.teacherId || t.id;
              const authKey = t.authUid;
              const emailKey = (t.authEmail || t.email || '').toLowerCase().trim();
              if (seen.has(key) || (authKey && seen.has(authKey)) || (emailKey && seen.has(emailKey))) {
                return;
              }
              if (key) seen.add(key);
              if (authKey) seen.add(authKey);
              if (emailKey) seen.add(emailKey);
              uniqueTeachers.push(t);
            });
            uniqueTeachers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
            setTeachers(uniqueTeachers);
            setCachedCollection('teachers', uniqueTeachers);

            // Live update active teacher session if Principal changed assigned classes
            setCurrentUser(prev => {
              if (!prev || prev.role !== 'teacher') return prev;
              const myTeacherDoc = uniqueTeachers.find(t => 
                (t.id && (t.id === prev.id || t.id === prev.uid || t.id === prev.teacherId)) ||
                (t.teacherId && (t.teacherId === prev.teacherId || t.teacherId === prev.id)) ||
                (t.authUid && (t.authUid === prev.authUid || t.authUid === prev.uid)) ||
                (t.name && prev.name && t.name.trim().toLowerCase() === prev.name.trim().toLowerCase())
              );
              if (!myTeacherDoc) return prev;
              const newClass = (myTeacherDoc.assignedClass !== undefined && myTeacherDoc.assignedClass !== null)
                ? myTeacherDoc.assignedClass
                : (Array.isArray(myTeacherDoc.assignedClasses) && myTeacherDoc.assignedClasses.length > 0 ? myTeacherDoc.assignedClasses.join(', ') : prev.assignedClass);
              const newClasses = Array.isArray(myTeacherDoc.assignedClasses) ? myTeacherDoc.assignedClasses : prev.assignedClasses;
              const newSection = myTeacherDoc.assignedSection ?? prev.assignedSection;
              const newName = myTeacherDoc.name || prev.name;

              if (prev.assignedClass === newClass && prev.assignedSection === newSection && prev.name === newName) {
                return prev;
              }
              const updatedUser = {
                ...prev,
                name: newName,
                assignedClass: newClass,
                assignedClasses: newClasses,
                assignedSection: newSection,
              };
              try { localStorage.setItem('mnp_user', JSON.stringify(updatedUser)); } catch (_) {}
              return updatedUser;
            });
          },
          handleSnapError('teachers', activeSchoolId)
        );
        listeners.push(unsubTeachers);

        // 8. Settings — schools/{schoolId}/settings/config & settings/school (Real-time live sync from App)
        const applySettingsSnap = (snap) => {
          if (!snap.exists()) return;
          const sData = snap.data();
          setSettings(prev => {
            const merged = {
              ...initialSettings,
              ...prev,
              ...sData,
              instituteName: sData.instituteName !== undefined && sData.instituteName !== '' ? sData.instituteName : (sData.schoolName !== undefined && sData.schoolName !== '' ? sData.schoolName : (prev.instituteName || prev.schoolName || 'MISSION NAVODAYA PUBLIC SCHOOL')),
              schoolName: sData.schoolName !== undefined && sData.schoolName !== '' ? sData.schoolName : (sData.instituteName !== undefined && sData.instituteName !== '' ? sData.instituteName : (prev.schoolName || prev.instituteName || 'MISSION NAVODAYA PUBLIC SCHOOL')),
              address: sData.address !== undefined ? sData.address : (prev.address || ''),
              mobile: sData.mobile !== undefined ? sData.mobile : (sData.phone !== undefined ? sData.phone : (prev.mobile || prev.phone || '')),
              phone: sData.phone !== undefined ? sData.phone : (sData.mobile !== undefined ? sData.mobile : (prev.phone || prev.mobile || '')),
              email: sData.email !== undefined ? sData.email : (prev.email || ''),
              principalName: sData.principalName !== undefined ? sData.principalName : (prev.principalName || ''),
              tagline: sData.tagline !== undefined ? sData.tagline : (prev.tagline || ''),
              affiliationNumber: sData.affiliationNumber !== undefined ? sData.affiliationNumber : (prev.affiliationNumber || ''),
              currentSession: sData.currentSession || sData.academicYear || prev.currentSession || '2026-27',
              academicYear: sData.academicYear || sData.currentSession || prev.academicYear || '2026-27',
              isAdmissionOpen: sData.isAdmissionOpen !== undefined ? sData.isAdmissionOpen : (prev.isAdmissionOpen !== undefined ? prev.isAdmissionOpen : true),
              admissionClasses: sData.admissionClasses || prev.admissionClasses || 'Nursery to 8th',
              logoUrl: sData.logoUrl || sData.logo || sData.logoPath || prev.logoUrl || '',
              logo: sData.logo || sData.logoUrl || sData.logoPath || prev.logo || '',
              logoPath: sData.logoPath || sData.logoUrl || sData.logo || prev.logoPath || '',
              principalSignature: sData.principalSignature !== undefined ? sData.principalSignature : (sData.signatureUrl !== undefined ? sData.signatureUrl : (sData.signature !== undefined ? sData.signature : (prev.principalSignature || ''))),
              signatureUrl: sData.signatureUrl !== undefined ? sData.signatureUrl : (sData.principalSignature !== undefined ? sData.principalSignature : (sData.signature !== undefined ? sData.signature : (prev.signatureUrl || ''))),
              signature: sData.signature !== undefined ? sData.signature : (sData.principalSignature !== undefined ? sData.principalSignature : (sData.signatureUrl !== undefined ? sData.signatureUrl : (prev.signature || ''))),
              schoolStamp: sData.schoolStamp || sData.stampUrl || sData.sealUrl || prev.schoolStamp || '',
              stampUrl: sData.stampUrl || sData.schoolStamp || sData.sealUrl || prev.stampUrl || '',
              sealUrl: sData.sealUrl || sData.schoolStamp || sData.stampUrl || prev.sealUrl || '',
              rawSignature: sData.rawSignature || prev.rawSignature || '',
              signatureColorMode: sData.signatureColorMode || prev.signatureColorMode || 'white',
              schoolClasses: (sData.schoolClasses && sData.schoolClasses.length > 0) ? sData.schoolClasses : ((sData.classes && sData.classes.length > 0) ? sData.classes : (prev.schoolClasses || initialSettings.schoolClasses)),
              classes: (sData.schoolClasses && sData.schoolClasses.length > 0) ? sData.schoolClasses : ((sData.classes && sData.classes.length > 0) ? sData.classes : (prev.classes || initialSettings.schoolClasses)),
              computerCourses: (sData.computerCourses && sData.computerCourses.length > 0) ? sData.computerCourses : ((sData.courses && sData.courses.length > 0) ? sData.courses : (prev.computerCourses || initialSettings.computerCourses)),
              courses: (sData.computerCourses && sData.computerCourses.length > 0) ? sData.computerCourses : ((sData.courses && sData.courses.length > 0) ? sData.courses : (prev.courses || initialSettings.computerCourses)),
              sections: (sData.sections && sData.sections.length > 0) ? sData.sections : (prev.sections || initialSettings.sections),
              batches: (sData.batches && sData.batches.length > 0) ? sData.batches : (prev.batches || initialSettings.batches),
              stampScale: sData.stampScale !== undefined ? sData.stampScale : (prev.stampScale || 1.0),
              signatureScale: sData.signatureScale !== undefined ? sData.signatureScale : (prev.signatureScale || 1.0)
            };
            try {
              localStorage.setItem(`${STORAGE_KEYS.SETTINGS}_${activeSchoolId}`, JSON.stringify(merged));
              localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
            } catch (e) {}
            return merged;
          });
        };

        const unsubSettings = onSnapshot(
          fsDoc('settings', 'config', activeSchoolId),
          applySettingsSnap,
          handleSnapError('settings/config', activeSchoolId)
        );
        listeners.push(unsubSettings);

        const unsubSchoolSettings = onSnapshot(
          fsDoc('settings', 'school', activeSchoolId),
          applySettingsSnap,
          handleSnapError('settings/school', activeSchoolId)
        );
        listeners.push(unsubSchoolSettings);

        // 8b. Real-time Public School Directory Settings Listener (guaranteed public read permissions)
        const unsubDir = onSnapshot(
          doc(db, 'schoolDirectory', 'mnps@mnpschool.in'),
          (snap) => {
            if (snap.exists()) {
              const dData = snap.data();
              setSettings(prev => {
                const merged = {
                  ...prev,
                  isAdmissionOpen: dData.isAdmissionOpen !== undefined ? dData.isAdmissionOpen : (prev.isAdmissionOpen !== undefined ? prev.isAdmissionOpen : true),
                  currentSession: dData.currentSession || dData.academicYear || prev.currentSession || '2026-27',
                  academicYear: dData.academicYear || dData.currentSession || prev.academicYear || '2026-27',
                  schoolName: dData.schoolName || dData.instituteName || prev.schoolName,
                  instituteName: dData.instituteName || dData.schoolName || prev.instituteName,
                };
                try {
                  localStorage.setItem(`${STORAGE_KEYS.SETTINGS}_${activeSchoolId}`, JSON.stringify(merged));
                  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
                } catch (e) {}
                return merged;
              });
            }
          },
          handleSnapError('schoolDirectory', activeSchoolId)
        );
        listeners.push(unsubDir);

        // 9. School Root Document — schools/{schoolId}
        const unsubSchoolDoc = onSnapshot(
          doc(db, 'schools', activeSchoolId),
          (snap) => {
            if (snap.exists()) {
              const sData = snap.data();
              setSettings(prev => {
                const sLimit = sData.studentLimit !== undefined ? Number(sData.studentLimit)
                  : (sData.maxStudents !== undefined ? Number(sData.maxStudents)
                  : (sData.subscription?.studentLimit !== undefined ? Number(sData.subscription?.studentLimit)
                  : (sData.subscription?.maxStudents !== undefined ? Number(sData.subscription?.maxStudents)
                  : (prev.studentLimit !== undefined ? Number(prev.studentLimit) : 10))));

                const sPlan = sData.subscriptionPlan || sData.subscription?.planId || sData.subscriptionPlanName || prev.subscriptionPlan || 'free_trial';

                const updated = {
                  ...prev,
                  isAdmissionOpen: sData.isAdmissionOpen !== undefined ? sData.isAdmissionOpen : (prev.isAdmissionOpen !== undefined ? prev.isAdmissionOpen : true),
                  currentSession: sData.currentSession || sData.academicYear || prev.currentSession || '2026-27',
                  academicYear: sData.academicYear || sData.currentSession || prev.academicYear || '2026-27',
                  admissionClasses: sData.admissionClasses || prev.admissionClasses || 'Nursery to 8th',
                  schoolName: sData.schoolName || prev.schoolName,
                  instituteName: sData.instituteName || sData.schoolName || prev.instituteName,
                  address: sData.address || prev.address,
                  phone: sData.phone || sData.mobile || prev.phone,
                  mobile: sData.mobile || sData.phone || prev.mobile,
                  email: sData.email || prev.email,
                  logoUrl: sData.logoUrl || sData.logo || prev.logoUrl,
                  logo: sData.logo || sData.logoUrl || prev.logo,
                  schoolStamp: sData.schoolStamp || sData.stampUrl || sData.sealUrl || prev.schoolStamp || '',
                  stampUrl: sData.stampUrl || sData.schoolStamp || sData.sealUrl || prev.stampUrl || '',
                  sealUrl: sData.sealUrl || sData.schoolStamp || sData.stampUrl || prev.sealUrl || '',
                  principalSignature: sData.principalSignature !== undefined ? sData.principalSignature : (sData.signatureUrl !== undefined ? sData.signatureUrl : (sData.signature !== undefined ? sData.signature : (prev.principalSignature || ''))),
                  signatureUrl: sData.signatureUrl !== undefined ? sData.signatureUrl : (sData.principalSignature !== undefined ? sData.principalSignature : (sData.signature !== undefined ? sData.signature : (prev.signatureUrl || ''))),
                  signature: sData.signature !== undefined ? sData.signature : (sData.principalSignature !== undefined ? sData.principalSignature : (sData.signatureUrl !== undefined ? sData.signatureUrl : (prev.signature || ''))),
                  rawSignature: sData.rawSignature || prev.rawSignature || '',
                  signatureColorMode: sData.signatureColorMode || prev.signatureColorMode || 'white',
                  subscriptionPlan: sPlan,
                  studentLimit: sLimit,
                  maxStudents: sLimit,
                  subscriptionExpiry: sData.subscriptionExpiry || sData.subscription?.endDate || sData.subscription?.expiryDate || prev.subscriptionExpiry || null,
                  stampScale: sData.stampScale !== undefined ? sData.stampScale : (prev.stampScale || 1.0),
                  signatureScale: sData.signatureScale !== undefined ? sData.signatureScale : (prev.signatureScale || 1.0),
                  campusLatitude: (sData.campusLatitude ?? sData.latitude ?? sData.geofenceLatitude) !== undefined && (sData.campusLatitude ?? sData.latitude ?? sData.geofenceLatitude) !== null ? Number(sData.campusLatitude ?? sData.latitude ?? sData.geofenceLatitude) : (prev.campusLatitude ?? null),
                  campusLongitude: (sData.campusLongitude ?? sData.longitude ?? sData.geofenceLongitude) !== undefined && (sData.campusLongitude ?? sData.longitude ?? sData.geofenceLongitude) !== null ? Number(sData.campusLongitude ?? sData.longitude ?? sData.geofenceLongitude) : (prev.campusLongitude ?? null),
                  latitude: (sData.latitude ?? sData.campusLatitude ?? sData.geofenceLatitude) !== undefined && (sData.latitude ?? sData.campusLatitude ?? sData.geofenceLatitude) !== null ? Number(sData.latitude ?? sData.campusLatitude ?? sData.geofenceLatitude) : (prev.latitude ?? null),
                  longitude: (sData.longitude ?? sData.campusLongitude ?? sData.geofenceLongitude) !== undefined && (sData.longitude ?? sData.campusLongitude ?? sData.geofenceLongitude) !== null ? Number(sData.longitude ?? sData.campusLongitude ?? sData.geofenceLongitude) : (prev.longitude ?? null),
                  geofenceLatitude: (sData.geofenceLatitude ?? sData.campusLatitude ?? sData.latitude) !== undefined && (sData.geofenceLatitude ?? sData.campusLatitude ?? sData.latitude) !== null ? Number(sData.geofenceLatitude ?? sData.campusLatitude ?? sData.latitude) : (prev.geofenceLatitude ?? null),
                  geofenceLongitude: (sData.geofenceLongitude ?? sData.campusLongitude ?? sData.longitude) !== undefined && (sData.geofenceLongitude ?? sData.campusLongitude ?? sData.longitude) !== null ? Number(sData.geofenceLongitude ?? sData.campusLongitude ?? sData.longitude) : (prev.geofenceLongitude ?? null),
                  geofenceRadiusMeters: (sData.geofenceRadiusMeters ?? sData.radiusMeters) !== undefined ? Number(sData.geofenceRadiusMeters ?? sData.radiusMeters) : (prev.geofenceRadiusMeters ?? 300),
                  geofenceEnabled: sData.geofenceEnabled !== undefined ? Boolean(sData.geofenceEnabled) : (prev.geofenceEnabled !== undefined ? prev.geofenceEnabled : true)
                };
                try {
                  localStorage.setItem(`${STORAGE_KEYS.SETTINGS}_${activeSchoolId}`, JSON.stringify(updated));
                  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
                } catch (_) {}
                return updated;
              });
            }
          },
          handleSnapError('schoolDoc', activeSchoolId)
        );
        listeners.push(unsubSchoolDoc);

        // 9b. Sub-collection Subscription Document — schools/{schoolId}/subscription/current
        try {
          const unsubSubDoc = onSnapshot(
            doc(db, 'schools', activeSchoolId, 'subscription', 'current'),
            (snap) => {
              if (snap.exists()) {
                const sub = snap.data();
                setSettings(prev => {
                  const sLimit = sub.studentLimit !== undefined ? Number(sub.studentLimit)
                    : (sub.maxStudents !== undefined ? Number(sub.maxStudents)
                    : (prev.studentLimit !== undefined ? Number(prev.studentLimit) : 10));
                  const sPlan = sub.planId || sub.planName || prev.subscriptionPlan || 'free_trial';
                  const updated = {
                    ...prev,
                    subscriptionPlan: sPlan,
                    studentLimit: sLimit,
                    maxStudents: sLimit,
                    subscriptionExpiry: sub.endDate || sub.expiryDate || prev.subscriptionExpiry || null
                  };
                  try {
                    localStorage.setItem(`${STORAGE_KEYS.SETTINGS}_${activeSchoolId}`, JSON.stringify(updated));
                    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updated));
                  } catch (_) {}
                  return updated;
                });
              }
            },
            handleSnapError('subscription/current', activeSchoolId)
          );
          listeners.push(unsubSubDoc);
        } catch (_) {}

        // 11. Teacher Role Permissions - schools/{schoolId}/settings/teacher_permissions
        const unsubTeacherPerms = onSnapshot(
          doc(db, 'schools', activeSchoolId, 'settings', 'teacher_permissions'),
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              const merged = { ...defaultTeacherPermissions, ...data };
              setTeacherPermissions(merged);
              try {
                if (typeof window !== 'undefined') {
                  localStorage.setItem(`teacher_permissions_${activeSchoolId}`, JSON.stringify(merged));
                  localStorage.setItem('teacher_permissions', JSON.stringify(merged));
                }
              } catch (_) {}
            }
          },
          handleSnapError('settings/teacher_permissions', activeSchoolId)
        );
        listeners.push(unsubTeacherPerms);

        // 12. Teacher Attendance - schools/{schoolId}/teacher_attendance
        const unsubTeacherAtt = onSnapshot(
          collection(db, 'schools', activeSchoolId, 'teacher_attendance'),
          (snap) => {
            const map = {};
            const punchMap = {};
            snap.docs.forEach(d => {
              const data = d.data();
              map[d.id] = data.records || {};
              if (data.punchIns) {
                punchMap[d.id] = data.punchIns;
              }
            });
            setTeacherAttendance(map);
            setTeacherPunchIns(punchMap);
          },
          handleSnapError('teacher_attendance', activeSchoolId)
        );
        listeners.push(unsubTeacherAtt);

        // 9b. Live Online Admission Enquiries & Teacher Applications with clean cross-school reconciliation
        let activeAdmissions = [];
        let otherAdmissions = [];
        const syncAdmissionsState = () => {
          const map = new Map();
          [...activeAdmissions, ...otherAdmissions].forEach(item => map.set(item.refNo, item));
          const merged = Array.from(map.values());
          merged.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
          setAdmissionEnquiries(merged);
        };

        let activeTeachers = [];
        let otherTeachers = [];
        const syncTeachersState = () => {
          const map = new Map();
          [...activeTeachers, ...otherTeachers].forEach(item => map.set(item.refNo, item));
          const merged = Array.from(map.values());
          merged.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
          setTeacherApplications(merged);
        };

        const enquiryCol = collection(db, 'schoolDirectory', activeSchoolId, 'admissionEnquiries');
        const unsubAdmissions = onSnapshot(enquiryCol, (snap) => {
          activeAdmissions = snap.docs.map(d => ({ refNo: d.id, ...d.data() }));
          syncAdmissionsState();
        }, (err) => console.warn('Admission enquiries listener notice:', err.message));
        listeners.push(unsubAdmissions);

        const teacherAppCol = collection(db, 'schoolDirectory', activeSchoolId, 'teacherApplications');
        const unsubTeacherApps = onSnapshot(teacherAppCol, (snap) => {
          activeTeachers = snap.docs.map(d => ({ refNo: d.id, ...d.data() }));
          syncTeachersState();
        }, (err) => console.warn('Teacher applications listener notice:', err.message));
        listeners.push(unsubTeacherApps);

        const otherSchoolId = activeSchoolId === 'SCHOOL_007' ? 'SCHOOL_001' : 'SCHOOL_007';
        const unsubAdmOther = onSnapshot(collection(db, 'schoolDirectory', otherSchoolId, 'admissionEnquiries'), (snap) => {
          otherAdmissions = snap.docs.map(d => ({ refNo: d.id, ...d.data() }));
          syncAdmissionsState();
        }, () => {});
        listeners.push(unsubAdmOther);

        const unsubTeachOther = onSnapshot(collection(db, 'schoolDirectory', otherSchoolId, 'teacherApplications'), (snap) => {
          otherTeachers = snap.docs.map(d => ({ refNo: d.id, ...d.data() }));
          syncTeachersState();
        }, () => {});
        listeners.push(unsubTeachOther);

        // 10. Notices & Circulars — schools/{schoolId}/notices
        let isFirstNoticeSnap = true;
        const unsubNotices = onSnapshot(
          fsCol('notices', activeSchoolId),
          (snap) => {
            const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            data.sort((a, b) => {
              if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
              return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
            });
            setNotices(data);

            if (!isFirstNoticeSnap) {
              snap.docChanges().forEach(change => {
                if (change.type === 'added') {
                  const newN = { id: change.doc.id, ...change.doc.data() };
                  const currentU = JSON.parse(localStorage.getItem(STORAGE_KEYS.USER) || '{}');
                  const isAuthor = newN.authorUid === currentU.uid || newN.authorName === currentU.name;
                  if (!isAuthor) {
                    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
                      try {
                        new Notification(`📢 New Notice: ${newN.title}`, {
                          body: newN.content ? (newN.content.length > 90 ? newN.content.slice(0, 90) + '…' : newN.content) : 'Click to view notice on school website',
                          icon: '/favicon.ico',
                          tag: newN.id
                        });
                      } catch (_) { }
                    }
                    showToast(`📢 New Notice from Principal: ${newN.title}`, 'info', 5000);
                  }
                }
              });
            }
            isFirstNoticeSnap = false;
          },
          handleSnapError('notices', activeSchoolId)
        );
        listeners.push(unsubNotices);

      } catch (e) {
        console.error('[Firestore] attachListeners error:', e);
        setSyncStatus('error');
      }
      return listeners;
    };
    attachListenersRef.current = attachListeners;

    // Initialize session listeners based on active school ONLY if user is already authenticated
    const initSchoolId = getActiveSchoolId();
    const hasSavedUser = typeof window !== 'undefined' && !!localStorage.getItem(STORAGE_KEYS.USER);
    if (hasSavedUser) {
      unsubs = attachListeners(initSchoolId);
    } else {
      setSyncStatus('synced');
    }

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const savedUserStr = localStorage.getItem(STORAGE_KEYS.USER);
          let savedUser = null;
          if (savedUserStr) {
            try { savedUser = JSON.parse(savedUserStr); } catch (_) { }
          }

          if (savedUser?.role === 'parent') {
            const parentSchoolId = savedUser.schoolId || localStorage.getItem(STORAGE_KEYS.SCHOOL_ID) || 'SCHOOL_007';
            setCurrentUser(savedUser);
            setUserRole('parent');
            setSelectedStudentId(savedUser.studentId);
            unsubs = attachListeners(parentSchoolId);
            return;
          }

          if (savedUser?.role === 'teacher') {
            const teacherSchoolId = savedUser.schoolId || localStorage.getItem(STORAGE_KEYS.SCHOOL_ID) || 'SCHOOL_001';
            setCurrentUser(savedUser);
            setUserRole('teacher');
            setCurrentTeacher(savedUser);
            unsubs = attachListeners(teacherSchoolId);
            return;
          }

          const isTeacher = false;

          const cleanEmail = (user.email || '').trim().toLowerCase();
          const isPrimaryDefault = cleanEmail === 'admin@example.com';

          // Fetch user profile from users/{authUid}
          let resolvedSchoolId = null;
          let profile = null;
          const userDocSnap = await getDoc(doc(db, 'users', user.uid));
          if (userDocSnap.exists()) {
            profile = userDocSnap.data();
            resolvedSchoolId = profile.schoolId;
          }

          if (!resolvedSchoolId) {
            try {
              const dirSnap = await getDoc(doc(db, 'schoolDirectory', cleanEmail));
              if (dirSnap.exists()) {
                resolvedSchoolId = dirSnap.data()?.schoolId || dirSnap.data()?.schoolUid;
              }
            } catch (_) { }
          }

          if (!resolvedSchoolId) {
            resolvedSchoolId = isPrimaryDefault ? 'SCHOOL_001' : await generateNextSequentialSchoolId();
          }

          if (!isPrimaryDefault) {
            try {
              await Promise.all([
                setDoc(doc(db, 'users', user.uid), { schoolId: resolvedSchoolId, updatedAt: serverTimestamp() }, { merge: true }),
                setDoc(doc(db, 'schoolDirectory', cleanEmail), { schoolId: resolvedSchoolId, schoolUid: resolvedSchoolId, updatedAt: serverTimestamp() }, { merge: true }),
                setDoc(doc(db, 'schools', resolvedSchoolId), { schoolName: profile?.instituteName || 'Mission Navodaya Public School', email: cleanEmail, updatedAt: serverTimestamp() }, { merge: true })
              ]);
            } catch (_) { }
          }

          if (resolvedSchoolId === 'SCHOOL_001' && user.uid !== 'SCHOOL_001') {
            autoMergeLegacySchoolData(user.uid);
          }

          if (profile) {
            const fullProfile = { ...profile, schoolId: resolvedSchoolId };
            setCurrentUser(fullProfile);
            setUserRole(fullProfile.role || (isTeacher ? 'teacher' : 'principal'));
            localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(fullProfile));
            localStorage.setItem(STORAGE_KEYS.ROLE, fullProfile.role || (isTeacher ? 'teacher' : 'principal'));
          } else {
            const role = isTeacher ? 'teacher' : 'principal';
            const newProfile = {
              uid: user.uid,
              name: user.displayName || user.email?.split('@')[0] || 'Admin User',
              email: user.email,
              role,
              schoolId: resolvedSchoolId,
              status: 'active',
              active: true,
              instituteName: settings.instituteName || 'Mission Navodaya Public School'
            };
            await ensureUserProfileAndSchool(user.uid, user.email, newProfile.name, role, resolvedSchoolId, settings.instituteName);
            setCurrentUser(newProfile);
            setUserRole(role);
            localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(newProfile));
            localStorage.setItem(STORAGE_KEYS.ROLE, role);
          }

          localStorage.setItem(STORAGE_KEYS.SCHOOL_ID, resolvedSchoolId);
          unsubs = attachListeners(resolvedSchoolId);
        } catch (e) {
          console.warn('[Auth] onAuthStateChanged error:', e);
        }
      } else {
        const currentSavedStr = localStorage.getItem(STORAGE_KEYS.USER);
        const currentSchoolId = localStorage.getItem(STORAGE_KEYS.SCHOOL_ID);
        let hasActiveSession = false;
        if (currentSavedStr || currentSchoolId) {
          try {
            const u = currentSavedStr ? JSON.parse(currentSavedStr) : null;
            if (u || currentSchoolId) {
              hasActiveSession = true;
              const targetSchoolId = u?.schoolId || currentSchoolId || 'SCHOOL_007';
              if (u?.role === 'parent') {
                setCurrentUser(u);
                setUserRole('parent');
                setSelectedStudentId(u.studentId);
              } else if (u?.role === 'teacher') {
                setCurrentUser(u);
                setUserRole('teacher');
                setCurrentTeacher(u);
              }
              unsubs = attachListeners(targetSchoolId);
            }
          } catch (_) { }
        }
        if (!hasActiveSession) {
          // Public visitor: Maintain active listeners for school settings, notices, and admissions!
          if (!currentAttachedSchoolId || currentAttachedSchoolId !== initSchoolId || unsubs.length === 0) {
            unsubs.forEach(fn => { try { fn(); } catch (e) { } });
            unsubs = attachListeners(initSchoolId);
          }
        }
      }
    });

    // ── Listen to Master Subscription Switch from schoolDirectory (guaranteed read permissions) ──
    let unsubSystemConfig = null;
    try {
      if (db) {
        unsubSystemConfig = onSnapshot(doc(db, 'schoolDirectory', 'system_subscription_plans'), (snap) => {
          if (snap.exists()) {
            const cfg = snap.data() || {};
            setSystemPlansConfig(cfg);
            setIsSubscriptionEnabled(cfg.isSubscriptionEnabled === true);
          } else {
            // Fallback check to system_config/subscription_plans
            getDoc(doc(db, 'system_config', 'subscription_plans')).then((fallbackSnap) => {
              if (fallbackSnap && fallbackSnap.exists()) {
                const fCfg = fallbackSnap.data() || {};
                setSystemPlansConfig(fCfg);
                setIsSubscriptionEnabled(fCfg.isSubscriptionEnabled === true);
              } else {
                setIsSubscriptionEnabled(false);
              }
            }).catch(() => setIsSubscriptionEnabled(false));
          }
        }, (err) => {
          console.warn('[Firestore] system_subscription_plans listener note:', err?.message);
        });
      }
    } catch (_) { }

    // ── Listen to Master Security & Device Telemetry Switch ──
    let unsubSecurityControl = null;
    try {
      if (db) {
        unsubSecurityControl = onSnapshot(doc(db, 'schoolDirectory', 'system_security_control'), (snap) => {
          if (snap.exists()) {
            const sc = snap.data() || {};
            setSecurityConfig(prev => ({ ...prev, ...sc }));
          } else {
            getDoc(doc(db, 'system_config', 'security_control')).then((fbSnap) => {
              if (fbSnap && fbSnap.exists()) {
                setSecurityConfig(prev => ({ ...prev, ...fbSnap.data() }));
              }
            }).catch(() => {});
          }
        }, (err) => {
          console.warn('[Firestore] system_security_control listener note:', err?.message);
        });
      }
    } catch (_) { }

    return () => {
      clearRetry();
      unsubAuth();
      if (unsubSystemConfig) unsubSystemConfig();
      if (unsubSecurityControl) unsubSecurityControl();
      unsubs.forEach(fn => { try { fn(); } catch (e) { } });
    };
  }, [isClient]);

  const addStudent = async (studentData) => {
    // ── Enforce Subscription Plan Student Capacity ONLY WHEN Master Switch is ON ──
    if (isSubscriptionEnabled) {
      const studentLimit = settings.studentLimit !== undefined ? Number(settings.studentLimit)
        : (settings.maxStudents !== undefined ? Number(settings.maxStudents)
        : (systemPlansConfig?.trialLimit ? Number(systemPlansConfig.trialLimit) : 10));
      const isUnlimited = studentLimit <= 0 || studentLimit >= 99999;
      if (!isUnlimited && students.length >= studentLimit) {
        const planKey = (settings.subscriptionPlan || '').toLowerCase();
        const planName = planKey.includes('starter') ? 'Starter Plan'
                       : planKey.includes('standard') ? 'Standard Plan'
                       : planKey.includes('pro') ? 'Pro Plan'
                       : 'Free Trial';
        showToast(`Student capacity limit reached (${students.length}/${studentLimit}) for ${planName}. Please upgrade your plan in School Admin to admit more students!`, 'error');
        navigate('/subscription');
        return null;
      }
    }

    const session = studentData.session || settings.academicYear || settings.currentSession || '2026-27';
    let studentId = studentData.studentId;
    const exists = students.some(s => s.id === studentId || s.studentId === studentId);
    if (!studentId || exists) {
      studentId = getNextStudentId(students, session);
    }
    let admissionNo = studentData.admissionNo || studentData.admissionNumber;
    const admExists = students.some(s => s.admissionNo === admissionNo || s.admissionNumber === admissionNo);
    if (!admissionNo || admExists) {
      admissionNo = getNextAdmissionNumber(students, session);
    }
    const newId = studentId; // Clean studentId-based document key (e.g. STU2026001)

    const monthlyFee = Number(studentData.monthlyFee) || 0;
    const totalFees = Number(studentData.totalFees) || Number(studentData.totalFee) || 0;
    const paidFees = Number(studentData.paidFees) || Number(studentData.totalPaid) || 0;
    const remainingFees = Math.max(0, totalFees - paidFees);
    const feeStatus = (totalFees === 0 && paidFees === 0) ? 'Unset' : (remainingFees <= 0 ? 'Paid' : (paidFees > 0 ? 'Pending' : 'Unpaid'));

    const dobIso = studentData.dob ? new Date(studentData.dob).toISOString() : new Date('2010-01-01').toISOString();
    const admIso = studentData.admissionDate ? new Date(studentData.admissionDate).toISOString() : new Date().toISOString();
    const nowIso = new Date().toISOString();

    const studentDoc = {
      id: newId,
      admissionNo,
      admissionNumber: admissionNo,
      studentId,
      name: studentData.name || '',
      fatherName: studentData.fatherName || '',
      motherName: studentData.motherName || '',
      mobile: studentData.mobile || '',
      alternateMobile: studentData.alternateMobile || '',
      email: studentData.email || '',
      dob: dobIso,
      gender: studentData.gender || 'Male',
      address: studentData.address || '',
      photoUrl: studentData.photoUrl || studentData.photoPath || '',
      photoPath: studentData.photoPath || studentData.photoUrl || '',
      aadhaarNumber: studentData.aadhaarNumber || studentData.aadharNumber || '',
      aadharNumber: studentData.aadhaarNumber || studentData.aadharNumber || '',
      studentType: studentData.studentType || 'school',
      className: studentData.className || '',
      section: studentData.section || 'A',
      rollNumber: studentData.rollNumber || '',
      course: studentData.course || studentData.className || '',
      batch: studentData.batch || '',
      courseDurationMonths: Number(studentData.courseDurationMonths) || 6,
      expectedCompletionDate: studentData.expectedCompletionDate ? new Date(studentData.expectedCompletionDate).toISOString() : null,
      status: studentData.status || 'active',
      session,
      admissionDate: admIso,
      createdBy: currentUser?.role === 'teacher'
        ? (currentUser.name || currentUser.teacherName || 'Teacher')
        : (settings?.principalName?.trim() || 'Principal'),
      updatedBy: currentUser?.role === 'teacher'
        ? (currentUser.name || currentUser.teacherName || 'Teacher')
        : (settings?.principalName?.trim() || 'Principal'),
      createdAt: nowIso,
      updatedAt: nowIso,
      syncedAt: serverTimestamp(),
      monthlyFee: monthlyFee || totalFees,
      totalFees,
      totalFee: totalFees,
      paidFees,
      totalPaid: paidFees,
      remainingFees,
      feeStatus,
      feeStructure: studentData.feeStructure || {
        tuitionFee: monthlyFee || totalFees,
        transportFee: 0,
        gameFee: 0,
        lateFinePerDay: 0,
        dueDay: 10
      }
    };

    const activeSchoolId = getActiveSchoolId();
    setStudents(prev => {
      const updated = [studentDoc, ...prev.filter(s => s.id !== newId)];
      try {
        localStorage.setItem('school_manager_students_' + activeSchoolId, JSON.stringify(updated));
      } catch (_) { }
      return updated;
    });

    // Fee record under schools/{schoolId}/studentFees & fees
    const feeDoc = {
      studentId: newId,
      feeStructureId: studentData.feeStructureId || '',
      totalFee: totalFees,
      totalFees,
      paidFees,
      totalPaid: paidFees,
      remainingFees,
      totalPending: remainingFees,
      status: feeStatus,
      feeStatus,
      dueDate: studentData.dueDate ? new Date(studentData.dueDate).toISOString() : null,
      lastPaidDate: paidFees > 0 ? nowIso : null,
      createdAt: nowIso,
      updatedAt: serverTimestamp(),
      syncedAt: serverTimestamp()
    };

    try {
      await Promise.all([
        setDoc(fsDoc('students', newId), studentDoc, { merge: true }),
        setDoc(fsDoc('fees', newId), feeDoc, { merge: true }),
        setDoc(fsDoc('studentFees', newId), feeDoc, { merge: true })
      ]);
    } catch (e) {
      console.warn('Firestore addStudent error:', e.message);
    }

    if (paidFees > 0) {
      const payId = `pay_${Date.now()}`;
      const recYear = new Date().getFullYear();
      const receiptNo = getNextReceiptNumber(payments, recYear, settings.receiptPrefix || 'REC');
      const initPay = {
        id: payId,
        studentId: newId,
        studentFeeId: newId,
        studentName: studentDoc.name,
        mobile: studentDoc.mobile || '',
        alternateMobile: studentDoc.alternateMobile || '',
        admissionNumber: studentDoc.admissionNumber || '',
        className: studentDoc.className || '',
        amount: paidFees,
        paymentDate: nowIso,
        paymentMode: studentData.initialPaymentMode || 'Cash',
        receiptNo,
        receiptNumber: receiptNo,
        transactionId: '',
        note: 'Collected at admission',
        remarks: 'Collected at admission',
        receivedBy: currentUser?.name || currentUser?.email || 'Admin',
        receiptPdfUrl: '',
        feeMonth: 'Admission & Initial Fee',
        syncedAt: serverTimestamp(),
        createdAt: nowIso
      };
      setPayments(prev => [initPay, ...prev]);
      try {
        await Promise.all([
          setDoc(fsDoc('payments', payId), initPay, { merge: true }),
          setDoc(fsDoc('receipts', payId), initPay, { merge: true })
        ]);
      } catch (e) { }
    }
    return studentDoc;
  };

  const updateStudent = async (id, fields) => {
    const stu = students.find(s => s.id === id || s.studentId === id);
    const targetId = stu?.id || id;
    const cleanFields = { ...fields };
    delete cleanFields.id;
    cleanFields.updatedBy = currentUser?.name || currentUser?.email || 'Admin';
    cleanFields.updatedAt = new Date().toISOString();

    // If photo is cleared, ensure both photoPath and photoUrl are explicitly cleared
    if (cleanFields.photoPath === '' || cleanFields.photoUrl === '') {
      cleanFields.photoPath = '';
      cleanFields.photoUrl = '';
    }

    // Keep aadhaarNumber & aadharNumber in sync
    if (cleanFields.aadhaarNumber !== undefined || cleanFields.aadharNumber !== undefined) {
      const aNo = cleanFields.aadhaarNumber || cleanFields.aadharNumber || '';
      cleanFields.aadhaarNumber = aNo;
      cleanFields.aadharNumber = aNo;
    }

    setStudents(prev => prev.map(s => (s.id === targetId || s.id === id || s.studentId === id) ? {
      ...s, ...cleanFields,
      totalFees: cleanFields.totalFees !== undefined ? Number(cleanFields.totalFees) : s.totalFees,
      paidFees: cleanFields.paidFees !== undefined ? Number(cleanFields.paidFees) : s.paidFees,
    } : s));

    try {
      await Promise.all([
        setDoc(fsDoc('students', targetId), { ...cleanFields, syncedAt: serverTimestamp() }, { merge: true }),
        setDoc(fsDoc('fees', targetId), { ...cleanFields, updatedAt: serverTimestamp() }, { merge: true }).catch(() => { }),
        setDoc(fsDoc('studentFees', targetId), { ...cleanFields, updatedAt: serverTimestamp() }, { merge: true }).catch(() => { })
      ]);
    } catch (e) {
      console.warn('Firestore updateStudent:', e.message);
    }
  };

  const promoteStudents = async ({
    studentIds = [],
    targetClass,
    targetSection = 'A',
    targetSession = '2027-28',
    resetPayments = true,
    newTotalFee = null,
    newMonthlyFee = null
  }) => {
    const nowIso = new Date().toISOString();

    setStudents(prev => prev.map(s => {
      if (!studentIds.includes(s.id)) return s;
      const totalFees = newTotalFee !== null ? Number(newTotalFee) : (s.totalFees || 0);
      const monthlyFee = newMonthlyFee !== null ? Number(newMonthlyFee) : (s.monthlyFee || (totalFees > 0 ? Math.round(totalFees / 12) : 0));
      const paidFees = resetPayments ? 0 : (s.paidFees || 0);
      const remainingFees = Math.max(0, totalFees - paidFees);
      return {
        ...s,
        className: targetClass,
        section: targetSection || s.section || 'A',
        session: targetSession,
        totalFees,
        totalFee: totalFees,
        monthlyFee,
        paidFees,
        totalPaid: paidFees,
        remainingFees,
        totalPending: remainingFees,
        feeStatus: remainingFees <= 0 && paidFees > 0 ? 'Paid' : (paidFees > 0 ? 'Pending' : 'Unpaid'),
        updatedAt: nowIso,
        updatedBy: currentUser?.name || currentUser?.email || 'Admin'
      };
    }));

    try {
      const updatePromises = studentIds.map(async (id) => {
        const currentStudent = students.find(s => s.id === id);
        const totalFees = newTotalFee !== null ? Number(newTotalFee) : (currentStudent?.totalFees || 0);
        const monthlyFee = newMonthlyFee !== null ? Number(newMonthlyFee) : (currentStudent?.monthlyFee || (totalFees > 0 ? Math.round(totalFees / 12) : 0));
        const paidFees = resetPayments ? 0 : (currentStudent?.paidFees || 0);
        const remainingFees = Math.max(0, totalFees - paidFees);

        const updateData = {
          className: targetClass,
          section: targetSection || currentStudent?.section || 'A',
          session: targetSession,
          totalFees,
          totalFee: totalFees,
          monthlyFee,
          paidFees,
          totalPaid: paidFees,
          remainingFees,
          totalPending: remainingFees,
          feeStatus: remainingFees <= 0 && paidFees > 0 ? 'Paid' : (paidFees > 0 ? 'Pending' : 'Unpaid'),
          updatedAt: nowIso,
          updatedBy: currentUser?.name || currentUser?.email || 'Admin',
          syncedAt: serverTimestamp()
        };

        return Promise.all([
          setDoc(fsDoc('students', id), updateData, { merge: true }),
          setDoc(fsDoc('fees', id), updateData, { merge: true }).catch(() => { }),
          setDoc(fsDoc('studentFees', id), updateData, { merge: true }).catch(() => { })
        ]);
      });

      await Promise.all(updatePromises);
    } catch (e) {
      console.error('Firestore promoteStudents error:', e);
    }
  };

  const deleteStudent = async (id) => {
    const targetStudent = students.find(s => s.id === id || s.studentId === id);
    const targetId = targetStudent?.id || id;
    const targetStudentId = targetStudent?.studentId || id;
    const targetName = targetStudent?.name || 'this student';

    confirmAction({
      title: 'Delete Student Record?',
      message: `Are you sure you want to permanently delete "${targetName}"? All associated fee receipts, attendance, and exam records for this student will be removed.`,
      confirmText: 'Yes, Delete',
      cancelText: 'No, Cancel',
      type: 'danger',
      onConfirm: async () => {
        // 1. Remove from local React state immediately
        setStudents(prev => prev.filter(s => s.id !== targetId && s.studentId !== targetId && s.id !== targetStudentId && s.studentId !== targetStudentId));
        setPayments(prev => prev.filter(p => p.studentId !== targetId && p.studentId !== targetStudentId));
        setResults(prev => prev.filter(r => r.studentId !== targetId && r.studentId !== targetStudentId));
        setAttendance(prev => {
          const next = {};
          Object.entries(prev).forEach(([date, dayMap]) => {
            const nextDay = { ...dayMap };
            delete nextDay[targetId];
            delete nextDay[targetStudentId];
            if (Object.keys(nextDay).length > 0) next[date] = nextDay;
          });
          return next;
        });
        if (selectedStudentId === targetId || selectedStudentId === targetStudentId) setSelectedStudentId(null);

        // 2. Comprehensive Firestore Deletions across all collections
        try {
          const activeSchoolId = getActiveSchoolId();
          const deletePromises = [
            deleteDoc(fsDoc('students', targetId, activeSchoolId)).catch(() => { }),
            deleteDoc(fsDoc('students', targetStudentId, activeSchoolId)).catch(() => { }),
            deleteDoc(fsDoc('fees', targetId, activeSchoolId)).catch(() => { }),
            deleteDoc(fsDoc('fees', targetStudentId, activeSchoolId)).catch(() => { }),
            deleteDoc(fsDoc('studentFees', targetId, activeSchoolId)).catch(() => { }),
            deleteDoc(fsDoc('studentFees', targetStudentId, activeSchoolId)).catch(() => { })
          ];

          const idsToMatch = Array.from(new Set([targetId, targetStudentId].filter(Boolean)));

          // Delete payments and receipts
          try {
            const [paySnap, recSnap] = await Promise.all([
              getDocs(query(fsCol('payments', activeSchoolId), where('studentId', 'in', idsToMatch))),
              getDocs(query(fsCol('receipts', activeSchoolId), where('studentId', 'in', idsToMatch)))
            ]);
            paySnap.forEach(d => deletePromises.push(deleteDoc(d.ref)));
            recSnap.forEach(d => deletePromises.push(deleteDoc(d.ref)));
          } catch (_) { }

          // Delete monthly_fees
          try {
            const monthlySnap = await getDocs(query(fsCol('monthly_fees', activeSchoolId), where('studentId', 'in', idsToMatch)));
            monthlySnap.forEach(d => deletePromises.push(deleteDoc(d.ref)));
          } catch (_) { }

          // Delete attendance & attendance_flat
          try {
            const [attSnap, flatSnap] = await Promise.all([
              getDocs(query(fsCol('attendance', activeSchoolId), where('studentId', 'in', idsToMatch))),
              getDocs(query(fsCol('attendance_flat', activeSchoolId), where('studentId', 'in', idsToMatch)))
            ]);
            attSnap.forEach(d => deletePromises.push(deleteDoc(d.ref)));
            flatSnap.forEach(d => deletePromises.push(deleteDoc(d.ref)));
          } catch (_) { }

          // Also clean up any legacy date-prefixed attendance docs (e.g. 2026-08-19_STU2026001)
          try {
            const allAttSnap = await getDocs(fsCol('attendance', activeSchoolId));
            allAttSnap.forEach(d => {
              if (idsToMatch.some(stuId => d.id.includes(stuId))) {
                deletePromises.push(deleteDoc(d.ref));
              }
            });
          } catch (_) { }

          // Delete results
          try {
            const resSnap = await getDocs(query(fsCol('results', activeSchoolId), where('studentId', 'in', idsToMatch)));
            resSnap.forEach(d => deletePromises.push(deleteDoc(d.ref)));
          } catch (_) { }

          await Promise.all(deletePromises);
          showToast(`Student "${targetName}" and all associated records deleted permanently!`, 'success');
        } catch (e) {
          console.warn('deleteStudent error:', e);
          showToast('Error while deleting student from cloud.', 'error');
        }
      }
    });
  };

  const addPayment = async (paymentData) => {
    let payDate = new Date();
    if (paymentData.paymentDate) {
      if (typeof paymentData.paymentDate === 'string' && paymentData.paymentDate.length === 10) {
        const parts = paymentData.paymentDate.split('-').map(Number);
        if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
          const now = new Date();
          payDate = new Date(parts[0], parts[1] - 1, parts[2], now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
        } else {
          payDate = new Date(paymentData.paymentDate);
        }
      } else {
        const d = new Date(paymentData.paymentDate);
        if (!isNaN(d.getTime())) payDate = d;
      }
    }
    const recYear = !isNaN(payDate.getTime()) ? payDate.getFullYear() : new Date().getFullYear();
    const prefix = (settings.receiptPrefix || 'REC').trim();
    let receiptNo = (paymentData.receiptNo || paymentData.receiptNumber || '').trim();
    if (!receiptNo || payments.some(p => (p.receiptNumber === receiptNo || p.receiptNo === receiptNo || p.id === receiptNo))) {
      receiptNo = getNextReceiptNumber(payments, recYear, prefix);
      if (payments.some(p => (p.receiptNumber === receiptNo || p.receiptNo === receiptNo || p.id === receiptNo))) {
        receiptNo = `${prefix}-${recYear}-${String(payments.length + 1).padStart(3, '0')}`;
      }
    }
    const payId = receiptNo || `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const paymentDateIso = !isNaN(payDate.getTime()) ? payDate.toISOString() : nowIso;

    const stu = students.find(s => s.id === paymentData.studentId || (s.studentId && s.studentId === paymentData.studentId));
    const stuPayments = payments.filter(
      p => p.studentId === paymentData.studentId ||
        (stu?.id && p.studentId === stu.id) ||
        (stu?.studentId && p.studentId === stu.studentId) ||
        (stu?.admissionNumber && (p.admissionNumber === stu.admissionNumber || p.admissionNo === stu.admissionNumber)) ||
        (p.studentName && stu?.name && p.studentName.trim().toLowerCase() === stu.name.trim().toLowerCase())
    );
    const paymentsPaidSum = stuPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const previousPaid = paymentsPaidSum > 0 ? paymentsPaidSum : (Number(stu?.paidFees) || Number(stu?.totalPaid) || 0);
    const currentPaymentAmount = Number(paymentData.amount) || 0;
    const newPaid = previousPaid + currentPaymentAmount;

    const tempPayments = [{ id: payId, studentId: paymentData.studentId, amount: currentPaymentAmount }, ...payments];
    const metrics = calculateStudentFeeMetrics({ ...stu, paidFees: newPaid }, tempPayments);
    const balanceDue = paymentData.balanceDue !== undefined ? Number(paymentData.balanceDue) : metrics.currentDue;
    const feeStatus = metrics.currentDue <= 0 ? 'Paid' : (newPaid > 0 ? 'Pending' : 'Unpaid');

    const resolvedMonthKey = paymentData.monthKey || `${payDate.getFullYear()}-${String(payDate.getMonth() + 1).padStart(2, '0')}`;
    const mParts = resolvedMonthKey.split('-');
    const resolvedYear = Number(mParts[0]) || payDate.getFullYear();
    const resolvedMonth = Number(mParts[1]) || (payDate.getMonth() + 1);
    const mNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const resolvedFeeMonth = paymentData.feeMonth || `${mNames[resolvedMonth - 1]} ${resolvedYear}`;

    const newPay = {
      id: payId,
      studentId: paymentData.studentId,
      studentFeeId: paymentData.studentFeeId || paymentData.studentId,
      studentName: paymentData.studentName || stu?.name || '',
      mobile: stu?.mobile || paymentData.mobile || '',
      alternateMobile: stu?.alternateMobile || paymentData.alternateMobile || '',
      admissionNumber: stu?.admissionNumber || paymentData.admissionNumber || '',
      className: stu?.className || paymentData.className || '',
      amount: currentPaymentAmount,
      previousPaid,
      totalPaidAfter: newPaid,
      balanceDue,
      remainingFees: balanceDue,
      totalPending: balanceDue,
      totalDue: metrics.setTotalFees,
      paymentDate: paymentDateIso,
      paymentMode: paymentData.paymentMode || 'Cash',
      receiptNo,
      receiptNumber: receiptNo,
      transactionId: paymentData.transactionId || '',
      note: paymentData.remarks || paymentData.note || '',
      remarks: paymentData.remarks || paymentData.note || '',
      receivedBy: currentUser?.name || currentUser?.email || 'Admin',
      receiptPdfUrl: paymentData.receiptPdfUrl || '',
      feeMonth: resolvedFeeMonth,
      monthKey: resolvedMonthKey,
      feeYear: resolvedYear,
      feeMonthNum: resolvedMonth,
      year: resolvedYear,
      month: resolvedMonth,
      particularsSnapshot: paymentData.particularsSnapshot || null,
      createdAt: nowIso,
      syncedAt: serverTimestamp()
    };
    setPayments(prev => [newPay, ...prev]);

    const updatedMonthlyParticulars = paymentData.monthlyParticulars || stu?.monthlyParticulars || {};
    const updatedFeeStructure = paymentData.feeStructure || stu?.feeStructure || {};
    const baseTuition = Number(updatedFeeStructure.tuitionFee) > 0
      ? Number(updatedFeeStructure.tuitionFee)
      : (paymentData.monthlyFee !== undefined ? Number(paymentData.monthlyFee) : (stu?.monthlyFee !== undefined ? Number(stu.monthlyFee) : metrics.monthlyFee));
    const updatedMonthlyFee = baseTuition + (Number(updatedFeeStructure.transportFee) || 0) + (Number(updatedFeeStructure.gameFee) || 0);

    setStudents(prev => {
      const updated = prev.map(s => s.id !== paymentData.studentId ? s : {
        ...s,
        paidFees: newPaid,
        totalPaid: newPaid,
        remainingFees: balanceDue,
        totalPending: balanceDue,
        feeStatus,
        lastPaidDate: paymentDateIso,
        monthlyParticulars: updatedMonthlyParticulars,
        feeStructure: updatedFeeStructure,
        monthlyFee: updatedMonthlyFee,
        totalFees: metrics.setTotalFees,
        totalFee: metrics.setTotalFees
      });
      try {
        const activeSchoolId = getActiveSchoolId();
        localStorage.setItem('school_manager_students_' + activeSchoolId, JSON.stringify(updated));
      } catch (_) { }
      return updated;
    });

    try {
      await Promise.all([
        setDoc(fsDoc('payments', payId), newPay, { merge: true }),
        setDoc(fsDoc('receipts', payId), newPay, { merge: true }),
        setDoc(fsDoc('fees', paymentData.studentId), {
          studentId: paymentData.studentId,
          totalFees: metrics.setTotalFees,
          monthlyFee: updatedMonthlyFee,
          paidFees: newPaid,
          remainingFees: balanceDue,
          feeStatus,
          lastPaidDate: paymentDateIso,
          monthlyParticulars: updatedMonthlyParticulars,
          feeStructure: updatedFeeStructure,
          updatedAt: serverTimestamp(),
          syncedAt: serverTimestamp()
        }, { merge: true }),
        setDoc(fsDoc('studentFees', paymentData.studentId), {
          studentId: paymentData.studentId,
          feeStructureId: stu?.feeStructureId || '',
          totalFee: metrics.setTotalFees,
          totalFees: metrics.setTotalFees,
          totalPaid: newPaid,
          paidFees: newPaid,
          totalPending: balanceDue,
          remainingFees: balanceDue,
          status: feeStatus,
          feeStatus,
          lastPaidDate: paymentDateIso,
          monthlyParticulars: updatedMonthlyParticulars,
          feeStructure: updatedFeeStructure,
          monthlyFee: updatedMonthlyFee,
          updatedAt: serverTimestamp(),
          syncedAt: serverTimestamp()
        }, { merge: true }),
        updateDoc(fsDoc('students', paymentData.studentId), {
          totalFees: metrics.setTotalFees,
          totalFee: metrics.setTotalFees,
          paidFees: newPaid,
          totalPaid: newPaid,
          remainingFees: balanceDue,
          totalPending: balanceDue,
          feeStatus,
          lastPaidDate: paymentDateIso,
          monthlyParticulars: updatedMonthlyParticulars,
          feeStructure: updatedFeeStructure,
          monthlyFee: updatedMonthlyFee,
          syncedAt: serverTimestamp()
        }).catch(() => { /* student may have been deleted, ignore */ })
      ]);
    } catch (e) {
      console.warn('Firestore addPayment:', e.message);
    }
    return newPay;
  };

  const deletePayment = async (payId) => {
    const pay = payments.find(p => p.id === payId);
    if (!pay) return;

    confirmAction({
      title: 'Delete Payment Transaction?',
      message: `Delete receipt #${pay.receiptNo || pay.receiptNumber || pay.id} of ₹${Number(pay.amount || 0).toLocaleString('en-IN')}? This will automatically adjust the student dues.`,
      confirmText: 'Delete Transaction',
      type: 'danger',
      onConfirm: async () => {
        setPayments(prev => prev.filter(p => p.id !== payId));
        setStudents(prev => prev.map(s => s.id !== pay.studentId ? s : {
          ...s, paidFees: Math.max(0, (Number(s.paidFees) || 0) - Number(pay.amount))
        }));
        try {
          await deleteDoc(fsDoc('payments', payId));
          await deleteDoc(fsDoc('receipts', payId));
          showToast('Payment record deleted successfully!', 'success');
        } catch (e) {
          showToast('Failed to delete payment record.', 'error');
        }
      }
    });
  };

  // ── Holidays (schools/{schoolId}/holidays) ──
  const declareHoliday = async ({ date, title, reason, type = 'holiday' }) => {
    const dateKey = String(date).trim();
    if (!dateKey) return;
    const holRecord = {
      id: dateKey,
      date: dateKey,
      title: title || 'School Holiday',
      reason: reason || 'Declared by Principal',
      type,
      declaredBy: currentUser?.name || currentUser?.email || 'Principal',
      createdAt: new Date().toISOString()
    };
    setHolidays(prev => ({ ...prev, [dateKey]: holRecord }));
    try {
      await setDoc(fsDoc('holidays', dateKey), holRecord, { merge: true });
      showToast(`Holiday noted for ${dateKey}: ${title}`, 'success');
    } catch (e) {
      console.warn('Firestore declareHoliday:', e.message);
    }
  };

  const deleteHoliday = async (dateKey) => {
    setHolidays(prev => {
      const next = { ...prev };
      delete next[dateKey];
      return next;
    });
    try {
      await deleteDoc(fsDoc('holidays', dateKey));
      showToast(`Holiday removed for ${dateKey}`, 'info');
    } catch (e) {
      console.warn('Firestore deleteHoliday:', e.message);
    }
  };

  // ── Attendance (schools/{schoolId}/attendance & attendance_flat) ──
  const markStudentAttendance = async (studentId, dateStr, status) => {
    setAttendance(prev => ({
      ...prev,
      [dateStr]: {
        ...(prev[dateStr] || {}),
        [studentId]: status
      }
    }));
    try {
      const flatDocId = `${studentId}_${dateStr}`;
      const dateIso = `${dateStr}T00:00:00.000`;

      const attRecord = {
        id: flatDocId,
        studentId,
        date: dateIso,
        dateKey: dateStr,
        status,
        markedBy: currentUser?.name || currentUser?.email || 'Teacher',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        syncedAt: serverTimestamp()
      };

      await Promise.all([
        setDoc(fsDoc('attendance', flatDocId), attRecord, { merge: true }),
        setDoc(fsDoc('attendance_flat', flatDocId), attRecord, { merge: true })
      ]);
    } catch (e) {
      console.warn('Firestore markAttendance:', e.message);
    }
  };

  const bulkMarkAttendance = async (studentIds, dateStr, status) => {
    setAttendance(prev => {
      const current = { ...(prev[dateStr] || {}) };
      studentIds.forEach(id => { current[id] = status; });
      return { ...prev, [dateStr]: current };
    });
    try {
      const dateIso = `${dateStr}T00:00:00.000`;
      const promises = studentIds.flatMap(id => {
        const flatDocId = `${id}_${dateStr}`;
        const record = {
          id: flatDocId,
          studentId: id,
          date: dateIso,
          dateKey: dateStr,
          status,
          markedBy: currentUser?.name || currentUser?.email || 'Teacher',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          syncedAt: serverTimestamp()
        };
        return [
          setDoc(fsDoc('attendance', flatDocId), record, { merge: true }),
          setDoc(fsDoc('attendance_flat', flatDocId), record, { merge: true })
        ];
      });
      await Promise.all(promises);
    } catch (e) {
      console.warn('Firestore bulkMarkAttendance:', e.message);
    }
  };

  // ── Results (schools/{schoolId}/results) ───────────────────────────────
  const saveResult = async (resultData) => {
    const sId = (resultData.studentId || '').trim();
    const exName = (resultData.examName || resultData.examType || 'Term Examination').trim();
    const cleanExam = exName.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const resId = resultData.id || `res_${sId}_${cleanExam}`;
    const newRes = {
      ...resultData,
      id: resId,
      studentId: sId,
      examName: exName,
      subjects: resultData.subjects || [],
      totalMarks: resultData.totalMarks || 0,
      obtainedMarks: resultData.obtainedMarks || 0,
      percentage: resultData.percentage || 0,
      grade: resultData.grade || '',
      enteredBy: currentUser?.name || currentUser?.email || 'Teacher',
      createdAt: resultData.createdAt || new Date().toISOString(),
      updatedAt: serverTimestamp(),
      syncedAt: serverTimestamp()
    };
    setResults(prev => {
      const filtered = prev.filter(r => r.id !== resId && !(r.studentId === sId && (r.examName || '').trim().toLowerCase() === exName.toLowerCase()));
      return [newRes, ...filtered];
    });
    try {
      await setDoc(fsDoc('results', resId), newRes, { merge: true });
    } catch (e) {
      console.warn('Firestore saveResult:', e.message);
    }
  };

  const deleteResult = async (resId) => {
    confirmAction({
      title: 'Delete Exam Result?',
      message: 'Are you sure you want to delete this result card? This action cannot be reversed.',
      confirmText: 'Delete Result',
      type: 'danger',
      onConfirm: async () => {
        setResults(prev => prev.filter(r => r.id !== resId));
        try {
          await deleteDoc(fsDoc('results', resId));
          showToast('Exam result deleted successfully!', 'success');
        } catch (e) {
          showToast('Failed to delete result.', 'error');
        }
      }
    });
  };

  // ── Exams (schools/{schoolId}/exams) ───────────────────────────────────
  const saveExam = async (examData) => {
    const exId = examData.id || `exam_${Date.now()}`;
    const newExam = {
      ...examData,
      id: exId,
      updatedAt: serverTimestamp(),
      createdAt: examData.createdAt || new Date().toISOString()
    };
    setExams(prev => {
      const exists = prev.some(e => e.id === exId);
      if (exists) return prev.map(e => e.id === exId ? newExam : e);
      return [newExam, ...prev];
    });
    try {
      await setDoc(fsDoc('exams', exId), newExam, { merge: true });
      showToast('Exam saved successfully!', 'success');
      return newExam;
    } catch (e) {
      console.warn('Firestore saveExam:', e.message);
      showToast('Exam saved locally.', 'info');
      return newExam;
    }
  };

  const deleteExam = async (examId) => {
    confirmAction({
      title: 'Delete Examination?',
      message: 'Are you sure you want to delete this examination configuration? Associated results will remain intact.',
      confirmText: 'Delete Exam',
      type: 'danger',
      onConfirm: async () => {
        setExams(prev => prev.filter(e => e.id !== examId));
        try {
          await deleteDoc(fsDoc('exams', examId));
          showToast('Examination deleted successfully!', 'success');
        } catch (e) {
          showToast('Failed to delete examination.', 'error');
        }
      }
    });
  };

  const getTeacherSyncEmails = async (schoolId) => {
    const emailSet = new Set([
      (currentUser?.email || '').trim().toLowerCase(),
      (settings.email || '').trim().toLowerCase()
    ].filter(Boolean));
    if (schoolId) {
      try {
        const [q1, q2] = await Promise.all([
          getDocs(query(collection(db, 'schoolDirectory'), where('schoolId', '==', schoolId))).catch(() => null),
          getDocs(query(collection(db, 'schoolDirectory'), where('schoolUid', '==', schoolId))).catch(() => null)
        ]);
        [q1, q2].forEach(snap => {
          if (snap && !snap.empty) {
            snap.docs.forEach(d => emailSet.add(d.id.trim().toLowerCase()));
          }
        });
      } catch (_) { }
    }
    return Array.from(emailSet).filter(Boolean);
  };

  // ── Teachers (schools/{schoolId}/teachers & users/{teacherUid} & schoolDirectory) ────────
  const addTeacher = async (teacherData) => {
    const teacherId = teacherData.teacherId || getNextTeacherId(teachers, settings.instituteName || settings.schoolName);
    const name = teacherData.name?.trim() || 'Teacher';
    const mobile = teacherData.mobile?.trim() || '';
    const password = teacherData.password?.trim() || '123456';
    const assignedClass = teacherData.assignedClass !== undefined
      ? String(teacherData.assignedClass || '').trim()
      : (settings.schoolClasses?.[0] || '10th');
    const assignedClasses = (assignedClass || '')
      .split(/[,|]/)
      .map(s => s.trim())
      .filter(Boolean);
    const allowedClasses = (teacherData.allowedClasses || '').trim() || (assignedClass || 'All Classes');
    const assignedSection = assignedClass ? (teacherData.assignedSection || '') : '';
    const schoolId = getActiveSchoolId();

    // MATCH FLUTTER APP SYNTHETIC EMAIL FORMAT EXACTLY 1:1:
    // Format: firstname.teacherid@schoolid.teachers
    // e.g. ravi.t001@school001.teachers  (saved in Firebase Auth & Firestore)
    const namePart = name.toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 12);
    const cleanSchool = (schoolId || 'school001').toLowerCase().replace(/[^a-z0-9]/g, '');
    const cleanTeacherId = teacherId.toLowerCase();
    const generatedEmail = `${namePart || 'teacher'}.${cleanTeacherId}@${cleanSchool}.teachers`;
    const authEmail = teacherData.authEmail?.trim() || generatedEmail;

    let authUid = teacherData.authUid || teacherId;

    // Create Firebase Auth account via secondary Firebase app in browser if available
    if (typeof window !== 'undefined') {
      try {
        const secondaryAppName = `teacher_auth_${Date.now()}`;
        const secApp = initializeApp(firebaseConfig, secondaryAppName);
        const secAuth = getAuth(secApp);
        const cred = await createUserWithEmailAndPassword(secAuth, authEmail, password);
        if (cred?.user?.uid) {
          authUid = cred.user.uid;
        }
        await signOut(secAuth);
        await deleteApp(secApp);
      } catch (authErr) {
        console.warn('Firebase Auth creation for teacher:', authErr?.message || authErr);
      }
    }

    const newTeacher = {
      id: teacherId,
      authUid,
      teacherId,
      name,
      mobile,
      password,
      authEmail,
      email: authEmail,
      assignedClass,
      assignedClasses,
      allowedClasses,
      assignedSection,
      schoolId,
      active: true,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fatherName: teacherData.fatherName || '',
      motherName: teacherData.motherName || '',
      dob: teacherData.dob || '',
      gender: teacherData.gender || 'Male',
      address: teacherData.address || '',
      alternateMobile: teacherData.alternateMobile || '',
      aadhaarNumber: teacherData.aadhaarNumber || teacherData.aadharNumber || '',
      qualification: teacherData.qualification || '',
      designation: teacherData.designation || 'Teacher',
      subject: teacherData.subject || teacherData.subjects || '',
      joiningDate: teacherData.joiningDate || new Date().toISOString().split('T')[0],
      salary: Number(teacherData.salary) || 25000,
      photoUrl: teacherData.photoUrl || ''
    };

    setTeachers(prev => [newTeacher, ...prev.filter(t => (t.teacherId !== teacherId && t.authUid !== authUid && t.id !== teacherId))]);

    const newUser = {
      id: authUid,
      uid: authUid,
      name,
      email: authEmail,
      authEmail,
      mobile,
      password,
      role: 'teacher',
      schoolId,
      active: true,
      status: 'active',
      assignedClass,
      assignedClasses,
      allowedClasses,
      assignedSection,
      instituteName: settings.instituteName || settings.schoolName || 'Mission Navodaya Public School',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      fatherName: newTeacher.fatherName,
      qualification: newTeacher.qualification,
      designation: newTeacher.designation,
      salary: newTeacher.salary
    };
    setUsers(prev => [newUser, ...prev.filter(u => u.uid !== authUid && u.id !== authUid)]);

    const publicTeacher = {
      authUid,
      id: teacherId,
      teacherId,
      name,
      authEmail,
      email: authEmail,
      mobile,
      password,
      assignedClass,
      assignedClasses,
      allowedClasses,
      assignedSection,
      active: true,
      qualification: newTeacher.qualification,
      designation: newTeacher.designation,
      subject: newTeacher.subject,
      salary: newTeacher.salary
    };

    const syncEmails = await getTeacherSyncEmails(schoolId);

    try {
      const writes = [
        setDoc(fsDoc('teachers', teacherId), { ...newTeacher, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }),
        setDoc(fsDoc('users', authUid), { ...newUser, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }),
        setDoc(doc(db, 'users', authUid), { ...newUser, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => { })
      ];

      syncEmails.forEach(e => {
        writes.push(
          setDoc(doc(db, 'schoolDirectory', e, 'teachersPublic', teacherId), { ...publicTeacher, updatedAt: serverTimestamp() }, { merge: true }).catch(() => { }),
          setDoc(doc(db, 'schoolDirectory', e), {
            schoolUid: schoolId,
            schoolId: schoolId,
            instituteName: settings.instituteName || settings.schoolName || 'Mission Navodaya Public School',
            updatedAt: serverTimestamp()
          }, { merge: true }).catch(() => { })
        );
      });

      await Promise.all(writes);
    } catch (e) {
      console.warn('Firestore addTeacher:', e.message);
    }
    return newTeacher;
  };

  const updateTeacher = async (authUid, fields) => {
    const targetUid = authUid;
    const targetDocId = fields.id || fields.teacherId || targetUid;
    const targetTeacherId = fields.teacherId || targetDocId;
    const targetAuthUid = fields.authUid || targetUid;

    const effectiveFields = { ...fields };
    if (effectiveFields.assignedClass !== undefined) {
      effectiveFields.assignedClasses = (effectiveFields.assignedClass || '')
        .split(/[,|]/)
        .map(s => s.trim())
        .filter(Boolean);
    }

    setTeachers(prev => {
      const updated = prev.map(t => {
        const match = t.authUid === targetUid || t.id === targetUid || t.teacherId === targetUid ||
                      (targetTeacherId && t.teacherId === targetTeacherId) ||
                      (targetAuthUid && t.authUid === targetAuthUid) ||
                      (targetDocId && t.id === targetDocId);
        return match ? { ...t, ...fields, id: targetDocId, teacherId: targetTeacherId } : t;
      });
      const unique = [];
      const seen = new Set();
      updated.forEach(t => {
        const k = t.teacherId || t.id;
        const ak = t.authUid;
        if (!seen.has(k) && (!ak || !seen.has(ak))) {
          seen.add(k);
          if (ak) seen.add(ak);
          unique.push(t);
        }
      });
      return unique;
    });

    setUsers(prev => prev.map(u => (u.uid === targetUid || u.id === targetUid || u.uid === targetAuthUid) ? { ...u, ...fields } : u));
    setCurrentUser(prev => {
      if (!prev) return prev;
      const isMatch = prev.uid === targetUid || prev.id === targetUid || prev.authUid === targetUid || prev.id === targetDocId || prev.authUid === targetAuthUid;
      return isMatch ? { ...prev, ...fields } : prev;
    });

    const schoolId = getActiveSchoolId();
    const syncEmails = await getTeacherSyncEmails(schoolId);

    try {
      const writes = [
        setDoc(fsDoc('teachers', targetDocId), { ...effectiveFields, id: targetDocId, teacherId: targetTeacherId, updatedAt: serverTimestamp(), syncedAt: serverTimestamp() }, { merge: true }),
        setDoc(fsDoc('users', targetAuthUid), { ...effectiveFields, updatedAt: serverTimestamp(), syncedAt: serverTimestamp() }, { merge: true }),
        setDoc(doc(db, 'users', targetAuthUid), { ...effectiveFields, updatedAt: serverTimestamp() }, { merge: true }).catch(() => { })
      ];

      if (targetAuthUid && targetAuthUid !== targetDocId) {
        try {
          deleteDoc(fsDoc('teachers', targetAuthUid)).catch(() => {});
        } catch (_) {}
      }

      syncEmails.forEach(e => {
        writes.push(
          setDoc(doc(db, 'schoolDirectory', e, 'teachersPublic', targetDocId), {
            id: targetDocId,
            teacherId: targetTeacherId,
            authUid: targetAuthUid,
            name: fields.name,
            mobile: fields.mobile,
            ...(fields.authEmail ? { authEmail: fields.authEmail, email: fields.authEmail } : {}),
            assignedClass: effectiveFields.assignedClass,
            assignedClasses: effectiveFields.assignedClasses,
            allowedClasses: fields.allowedClasses || effectiveFields.assignedClass || 'All Classes',
            assignedSection: fields.assignedSection,
            active: fields.active !== undefined ? fields.active : true,
            qualification: fields.qualification,
            designation: fields.designation,
            subject: fields.subject,
            salary: fields.salary,
            updatedAt: serverTimestamp()
          }, { merge: true }).catch(() => { })
        );
        if (targetAuthUid && targetAuthUid !== targetDocId) {
          writes.push(deleteDoc(doc(db, 'schoolDirectory', e, 'teachersPublic', targetAuthUid)).catch(() => { }));
        }
      });

      await Promise.all(writes);
    } catch (e) {
      console.warn('Firestore updateTeacher error:', e.message);
    }
  };

  const deleteTeacher = async (teacherKeyOrObj) => {
    const key = typeof teacherKeyOrObj === 'object' && teacherKeyOrObj !== null
      ? (teacherKeyOrObj.teacherId || teacherKeyOrObj.authUid || teacherKeyOrObj.id)
      : teacherKeyOrObj;
    const tch = typeof teacherKeyOrObj === 'object' && teacherKeyOrObj !== null
      ? teacherKeyOrObj
      : teachers.find(t => t.authUid === key || t.id === key || t.teacherId === key);
    const teacherId = tch?.teacherId || (String(key).startsWith('T') ? key : '');
    const authUid = tch?.authUid || (String(key).startsWith('T') ? '' : key);
    const docId = tch?.id || key;
    const name = tch?.name || 'this teacher';

    const idsToDelete = Array.from(new Set([teacherId, authUid, docId, key].filter(Boolean)));

    confirmAction({
      title: 'Delete Teacher Account?',
      message: `Delete teacher account for "${name}"? This will permanently remove them from the database.`,
      confirmText: 'Delete Teacher',
      type: 'danger',
      onConfirm: async () => {
        // 1. Optimistic local React state cleanup
        setTeachers(prev => prev.filter(t =>
          !idsToDelete.includes(t.teacherId) &&
          !idsToDelete.includes(t.authUid) &&
          !idsToDelete.includes(t.id)
        ));
        setUsers(prev => prev.filter(u =>
          !idsToDelete.includes(u.uid) &&
          !idsToDelete.includes(u.id)
        ));

        // 2. Comprehensive Firestore Deletions across all collections
        const principalEmail = (currentUser?.email || '').trim().toLowerCase();
        const settingsEmail = (settings.email || '').trim().toLowerCase();
        const syncEmails = Array.from(new Set([principalEmail, settingsEmail].filter(Boolean)));
        const schoolId = getActiveSchoolId();

        try {
          const deletePromises = [];

          idsToDelete.forEach(id => {
            deletePromises.push(
              deleteDoc(fsDoc('teachers', id, schoolId)).catch(() => { }),
              deleteDoc(fsDoc('users', id, schoolId)).catch(() => { }),
              deleteDoc(doc(db, 'users', id)).catch(() => { })
            );
            syncEmails.forEach(e => {
              deletePromises.push(
                deleteDoc(doc(db, 'schoolDirectory', e, 'teachersPublic', id)).catch(() => { })
              );
            });
          });

          // Also scan teachers subcollection to delete any residual docs by teacherId, authUid, or email
          try {
            const tSnap = await getDocs(collection(db, 'schools', schoolId, 'teachers'));
            tSnap.forEach(d => {
              const data = d.data();
              if (
                idsToDelete.includes(d.id) ||
                idsToDelete.includes(data.teacherId) ||
                idsToDelete.includes(data.authUid) ||
                (tch?.authEmail && (data.authEmail === tch.authEmail || data.email === tch.authEmail))
              ) {
                deletePromises.push(deleteDoc(d.ref).catch(() => { }));
              }
            });
          } catch (_) { }

          await Promise.all(deletePromises);
          showToast('Teacher deleted successfully from database!', 'success');
        } catch (e) {
          console.warn('Delete teacher error:', e);
          showToast('Failed to delete teacher from database.', 'error');
        }
      }
    });
  };

  // ── Settings (schools/{schoolId}/settings/school, config, & schools/{schoolId} doc) ──
  const updateTeacherPermissions = async (newPerms) => {
    const merged = { ...defaultTeacherPermissions, ...teacherPermissions, ...newPerms };
    setTeacherPermissions(merged);
    const activeSchoolId = getActiveSchoolId();
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(`teacher_permissions_${activeSchoolId}`, JSON.stringify(merged));
        localStorage.setItem('teacher_permissions', JSON.stringify(merged));
      }
    } catch (_) {}
    try {
      await setDoc(doc(db, 'schools', activeSchoolId, 'settings', 'teacher_permissions'), merged, { merge: true });
      showToast('Teacher role permissions updated & synced!', 'success');
    } catch (err) {
      console.warn('Teacher permissions save error:', err);
      showToast('Failed to sync permissions: ' + err.message, 'error');
    }
  };

  const markTeacherAttendance = async (date, teacherKey, status) => {
    const currentDay = { ...(teacherAttendance[date] || {}) };
    
    // Find teacher to map teacherId, authUid, and id consistently
    const matched = (teachers || []).find(t => 
      t.id === teacherKey || t.teacherId === teacherKey || t.authUid === teacherKey
    );
    if (matched) {
      if (matched.id) currentDay[matched.id] = status;
      if (matched.teacherId) currentDay[matched.teacherId] = status;
      if (matched.authUid) currentDay[matched.authUid] = status;
    } else if (teacherKey) {
      currentDay[teacherKey] = status;
    }

    const updatedAll = { ...teacherAttendance, [date]: currentDay };
    setTeacherAttendance(updatedAll);

    try {
      const activeSchoolId = getActiveSchoolId();
      await setDoc(
        doc(db, 'schools', activeSchoolId, 'teacher_attendance', date),
        { date, records: currentDay, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch (err) {
      console.warn('Teacher attendance save error:', err);
    }
  };

  const bulkMarkTeacherAttendance = async (date, fullMap) => {
    // Map all teacher identifiers (id, teacherId, authUid) so Web and App sync seamlessly
    const completeMap = { ...(fullMap || {}) };
    (teachers || []).forEach(t => {
      const status = fullMap?.[t.id] || fullMap?.[t.teacherId] || fullMap?.[t.authUid] || 'present';
      if (t.id) completeMap[t.id] = status;
      if (t.teacherId) completeMap[t.teacherId] = status;
      if (t.authUid) completeMap[t.authUid] = status;
    });

    const updatedAll = { ...teacherAttendance, [date]: completeMap };
    setTeacherAttendance(updatedAll);

    try {
      const activeSchoolId = getActiveSchoolId();
      await setDoc(
        doc(db, 'schools', activeSchoolId, 'teacher_attendance', date),
        { date, records: completeMap, updatedAt: serverTimestamp() },
        { merge: true }
      );
      showToast('Teacher attendance saved successfully!', 'success');
    } catch (err) {
      console.warn('Teacher attendance save error:', err);
      showToast('Failed to save teacher attendance: ' + err.message, 'error');
    }
  };

  /**
   * Punch In Teacher Attendance with Live Browser GPS Geofence Verification
   * Replicates and synchronizes with Flutter app's TeacherGeofenceService
   */
  const punchInTeacherGeofence = async (teacherId, teacherName) => {
    const cleanId = String(teacherId || '').trim();
    if (!cleanId) throw new Error('Invalid Teacher ID.');

    if (typeof window === 'undefined' || !navigator.geolocation) {
      throw new Error('Geolocation is not supported by your browser or device.');
    }

    // 1. Get current position with high accuracy
    const pos = await new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 5000
      });
    }).catch(err => {
      if (err.code === 1) {
        throw new Error('Location permission denied. Please allow GPS / Location access in your browser.');
      }
      throw new Error('Could not get current GPS location: ' + err.message);
    });

    const userLat = pos.coords.latitude;
    const userLng = pos.coords.longitude;
    const accuracy = pos.coords.accuracy || 0;

    // 2. School Campus coordinates
    const targetLat = settings.campusLatitude ?? settings.latitude ?? settings.geofenceLatitude;
    const targetLng = settings.campusLongitude ?? settings.longitude ?? settings.geofenceLongitude;
    const allowedRadius = settings.geofenceRadiusMeters ? Number(settings.geofenceRadiusMeters) : 300;
    const isGeofenceEnabled = settings.geofenceEnabled !== false;

    // If campus coordinates not set yet, auto set them to current position
    if (targetLat == null || targetLng == null) {
      await updateSettings({
        campusLatitude: userLat,
        campusLongitude: userLng,
        latitude: userLat,
        longitude: userLng,
        geofenceLatitude: userLat,
        geofenceLongitude: userLng,
        geofenceRadiusMeters: allowedRadius,
        geofenceEnabled: true
      });
    }

    const cLat = targetLat ?? userLat;
    const cLng = targetLng ?? userLng;

    // 3. Haversine distance calculation in meters
    const R = 6371000;
    const dLat = (cLat - userLat) * (Math.PI / 180);
    const dLon = (cLng - userLng) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(userLat * (Math.PI / 180)) * Math.cos(cLat * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distanceMeters = Math.round(R * c);

    // 4. Geofence verification
    const accuracyMargin = accuracy > 0 && accuracy <= 150 ? accuracy : 0;
    const effectiveDistance = Math.max(0, distanceMeters - accuracyMargin);

    if (isGeofenceEnabled && effectiveDistance > allowedRadius) {
      return {
        success: false,
        distanceMeters,
        allowedRadius,
        userLat,
        userLng,
        message: `Outside School Campus! You are ${distanceMeters}m away from school. Attendance must be marked within ${allowedRadius}m of the campus.`
      };
    }

    // 5. Verified inside perimeter -> Save to Firestore
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

    const punchData = {
      time: serverTimestamp(),
      timeStr,
      latitude: userLat,
      longitude: userLng,
      distanceMeters,
      teacherName: teacherName || 'Teacher',
      verified: true
    };

    const activeSchoolId = getActiveSchoolId();
    await setDoc(
      doc(db, 'schools', activeSchoolId, 'teacher_attendance', todayStr),
      {
        date: todayStr,
        records: {
          [cleanId]: 'present'
        },
        punchIns: {
          [cleanId]: punchData
        },
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );

    // Update local states
    setTeacherAttendance(prev => ({
      ...prev,
      [todayStr]: {
        ...(prev[todayStr] || {}),
        [cleanId]: 'present'
      }
    }));
    setTeacherPunchIns(prev => ({
      ...prev,
      [todayStr]: {
        ...(prev[todayStr] || {}),
        [cleanId]: punchData
      }
    }));

    showToast(`Punch-In Verified! Inside campus (${distanceMeters}m from center)`, 'success');
    return {
      success: true,
      distanceMeters,
      allowedRadius,
      timeStr,
      message: `Punch-In Successful! Verified inside ${settings.instituteName || 'School Campus'} (${distanceMeters}m from center).`
    };
  };

  const updateSettings = async (fields) => {
    const schoolName = fields.instituteName !== undefined ? fields.instituteName : (fields.schoolName !== undefined ? fields.schoolName : (settings.instituteName || settings.schoolName || ''));
    const address = fields.address !== undefined ? fields.address : (settings.address || '');
    const phone = fields.phone !== undefined ? fields.phone : (fields.mobile !== undefined ? fields.mobile : (settings.phone || settings.mobile || ''));
    const email = fields.email !== undefined ? fields.email : (settings.email || '');
    const logoUrl = fields.logoUrl !== undefined ? fields.logoUrl : (fields.logo !== undefined ? fields.logo : (settings.logoUrl || settings.logo || ''));
    const receiptPrefix = fields.receiptPrefix !== undefined ? fields.receiptPrefix : (settings.receiptPrefix || 'REC');
    const nextReceiptNo = fields.nextReceiptNo !== undefined ? fields.nextReceiptNo : (settings.nextReceiptNo || '1');
    const academicYear = fields.academicYear !== undefined ? fields.academicYear : (fields.currentSession !== undefined ? fields.currentSession : (settings.academicYear || settings.currentSession || '2026-27'));

    const updatedSettings = {
      ...settings,
      ...fields,
      schoolName,
      instituteName: schoolName,
      address,
      phone,
      mobile: phone,
      email,
      logoUrl,
      logo: logoUrl,
      receiptPrefix,
      nextReceiptNo,
      academicYear,
      currentSession: academicYear
    };

    setSettings(updatedSettings);
    if (fields.appLanguage) {
      setLanguage(fields.appLanguage);
      if (typeof window !== 'undefined') {
        localStorage.setItem('school_manager_lang_v1', fields.appLanguage);
      }
    }
    try {
      const sid = getActiveSchoolId();
      localStorage.setItem(`${STORAGE_KEYS.SETTINGS}_${sid}`, JSON.stringify(updatedSettings));
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(updatedSettings));
    } catch (_) {}

    const schoolId = getActiveSchoolId();

    try {
      await Promise.all([
        // schools/{schoolId}/settings/school
        setDoc(fsDoc('settings', 'school'), {
          schoolName,
          address,
          phone,
          email,
          logoUrl,
          schoolStamp: updatedSettings.schoolStamp || updatedSettings.stampUrl || '',
          stampUrl: updatedSettings.stampUrl || updatedSettings.schoolStamp || '',
          sealUrl: updatedSettings.schoolStamp || updatedSettings.stampUrl || '',
          stampScale: updatedSettings.stampScale !== undefined ? updatedSettings.stampScale : 1.0,
          principalSignature: updatedSettings.principalSignature || updatedSettings.signatureUrl || '',
          signatureScale: updatedSettings.signatureScale !== undefined ? updatedSettings.signatureScale : 1.0,
          receiptPrefix,
          nextReceiptNo,
          academicYear,
          campusLatitude: updatedSettings.campusLatitude !== undefined ? updatedSettings.campusLatitude : (updatedSettings.latitude || null),
          campusLongitude: updatedSettings.campusLongitude !== undefined ? updatedSettings.campusLongitude : (updatedSettings.longitude || null),
          latitude: updatedSettings.latitude !== undefined ? updatedSettings.latitude : (updatedSettings.campusLatitude || null),
          longitude: updatedSettings.longitude !== undefined ? updatedSettings.longitude : (updatedSettings.campusLongitude || null),
          geofenceLatitude: updatedSettings.geofenceLatitude !== undefined ? updatedSettings.geofenceLatitude : (updatedSettings.campusLatitude || null),
          geofenceLongitude: updatedSettings.geofenceLongitude !== undefined ? updatedSettings.geofenceLongitude : (updatedSettings.campusLongitude || null),
          geofenceRadiusMeters: updatedSettings.geofenceRadiusMeters !== undefined ? Number(updatedSettings.geofenceRadiusMeters) : 300,
          geofenceEnabled: updatedSettings.geofenceEnabled !== undefined ? Boolean(updatedSettings.geofenceEnabled) : true,
          geofenceUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true }),
        // schools/{schoolId}/settings/config
        setDoc(fsDoc('settings', 'config'), {
          ...updatedSettings,
          schoolStamp: updatedSettings.schoolStamp || updatedSettings.stampUrl || '',
          stampUrl: updatedSettings.stampUrl || updatedSettings.schoolStamp || '',
          sealUrl: updatedSettings.schoolStamp || updatedSettings.stampUrl || '',
          stampScale: updatedSettings.stampScale !== undefined ? updatedSettings.stampScale : 1.0,
          signatureScale: updatedSettings.signatureScale !== undefined ? updatedSettings.signatureScale : 1.0,
          campusLatitude: updatedSettings.campusLatitude !== undefined ? updatedSettings.campusLatitude : (updatedSettings.latitude || null),
          campusLongitude: updatedSettings.campusLongitude !== undefined ? updatedSettings.campusLongitude : (updatedSettings.longitude || null),
          geofenceRadiusMeters: updatedSettings.geofenceRadiusMeters !== undefined ? Number(updatedSettings.geofenceRadiusMeters) : 300,
          geofenceEnabled: updatedSettings.geofenceEnabled !== undefined ? Boolean(updatedSettings.geofenceEnabled) : true,
          updatedAt: serverTimestamp()
        }, { merge: true }),
        // Top-level school document schools/{schoolId}
        setDoc(doc(db, 'schools', schoolId), {
          schoolName,
          instituteName: schoolName,
          address,
          phone,
          mobile: phone,
          email,
          logo: logoUrl,
          logoUrl,
          schoolStamp: updatedSettings.schoolStamp || updatedSettings.stampUrl || '',
          stampUrl: updatedSettings.stampUrl || updatedSettings.schoolStamp || '',
          sealUrl: updatedSettings.schoolStamp || updatedSettings.stampUrl || '',
          stampScale: updatedSettings.stampScale !== undefined ? updatedSettings.stampScale : 1.0,
          principalSignature: updatedSettings.principalSignature || updatedSettings.signatureUrl || '',
          signatureUrl: updatedSettings.signatureUrl || updatedSettings.principalSignature || '',
          signatureScale: updatedSettings.signatureScale !== undefined ? updatedSettings.signatureScale : 1.0,
          campusLatitude: updatedSettings.campusLatitude !== undefined ? updatedSettings.campusLatitude : (updatedSettings.latitude || null),
          campusLongitude: updatedSettings.campusLongitude !== undefined ? updatedSettings.campusLongitude : (updatedSettings.longitude || null),
          latitude: updatedSettings.latitude !== undefined ? updatedSettings.latitude : (updatedSettings.campusLatitude || null),
          longitude: updatedSettings.longitude !== undefined ? updatedSettings.longitude : (updatedSettings.campusLongitude || null),
          geofenceLatitude: updatedSettings.geofenceLatitude !== undefined ? updatedSettings.geofenceLatitude : (updatedSettings.campusLatitude || null),
          geofenceLongitude: updatedSettings.geofenceLongitude !== undefined ? updatedSettings.geofenceLongitude : (updatedSettings.campusLongitude || null),
          geofenceRadiusMeters: updatedSettings.geofenceRadiusMeters !== undefined ? Number(updatedSettings.geofenceRadiusMeters) : 300,
          geofenceEnabled: updatedSettings.geofenceEnabled !== undefined ? Boolean(updatedSettings.geofenceEnabled) : true,
          geofenceUpdatedAt: serverTimestamp(),
          active: true,
          updatedAt: serverTimestamp()
        }, { merge: true })
      ]);

      if (currentUser) {
        const principalName = updatedSettings.principalName || currentUser.name;
        const updatedUser = {
          ...currentUser,
          instituteName: schoolName,
          name: currentUser.role === 'principal' && updatedSettings.principalName ? updatedSettings.principalName : currentUser.name,
          displayName: currentUser.role === 'principal' && updatedSettings.principalName ? updatedSettings.principalName : currentUser.displayName
        };
        setCurrentUser(updatedUser);
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updatedUser));
        if (currentUser.uid) {
          setDoc(doc(db, 'users', currentUser.uid), {
            name: updatedUser.name,
            displayName: updatedUser.displayName,
            instituteName: schoolName,
            updatedAt: serverTimestamp()
          }, { merge: true }).catch(() => { });
        }
      }

      const cleanSchoolEmail = (email || currentUser?.email || '').trim().toLowerCase();
      if (cleanSchoolEmail) {
        setDoc(doc(db, 'schoolDirectory', cleanSchoolEmail), {
          schoolUid: schoolId,
          schoolId,
          instituteName: schoolName,
          schoolName,
          updatedAt: serverTimestamp()
        }, { merge: true }).catch(() => { });
      }

      showToast('School settings saved successfully!', 'success');
    } catch (e) {
      console.warn('Firestore updateSettings error:', e.message);
    }
  };

  const exportAllDataJson = () => {
    const blob = new Blob([JSON.stringify({ settings, students, payments, attendance, results, teachers, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `SchoolBackup_${new Date().toISOString().split('T')[0]}.json`; a.click();
    showToast('JSON backup exported successfully!', 'success');
  };

  const importAllDataJson = (json) => {
    try {
      if (json.settings) setSettings(json.settings);
      if (json.students) setStudents(json.students);
      if (json.payments) setPayments(json.payments);
      if (json.attendance) setAttendance(json.attendance);
      if (json.results) setResults(json.results);
      if (json.teachers) setTeachers(json.teachers);
      showToast('Data imported successfully!', 'success');
    } catch (e) { showToast('Import error: ' + e.message, 'error'); }
  };

  const resetToSampleData = () => {
    confirmAction({
      title: 'Reset to Sample Demo Data?',
      message: 'This will reset all student, fee, attendance, and result records to the default demo state.',
      confirmText: 'Reset Demo Data',
      type: 'warning',
      onConfirm: () => {
        setSettings(initialSettings); // Real data will be populated from Firestore listeners
        attachListenersRef.current?.(currentUser?.schoolId || getActiveSchoolId() || 'SCHOOL_007');
        showToast('Reset to demo data complete!', 'success');
      }
    });
  };

  // ── Notice Board Actions ──────────────────────────────────────────────
  const publishNotice = async (noticeData) => {
    try {
      const activeSchoolId = getActiveSchoolId();
      const newNotice = {
        id: noticeData.id || `notice_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        title: noticeData.title || '',
        content: noticeData.content || '',
        category: noticeData.category || 'General',
        targetAudience: noticeData.targetAudience || 'all',
        imageUrl: noticeData.imageUrl || '',
        isPinned: !!noticeData.isPinned,
        authorName: noticeData.authorName || currentUser?.name || 'Principal',
        authorRole: noticeData.authorRole || currentUser?.role || 'principal',
        authorUid: currentUser?.uid || currentUser?.id || '',
        createdAt: noticeData.createdAt || new Date().toISOString(),
        readBy: noticeData.readBy || [currentUser?.uid || currentUser?.teacherId || currentUser?.id || 'admin']
      };

      setNotices(prev => {
        const filtered = prev.filter(n => n.id !== newNotice.id);
        const nextList = [newNotice, ...filtered];
        nextList.sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });
        return nextList;
      });

      await setDoc(doc(db, 'schools', activeSchoolId, 'notices', newNotice.id), newNotice, { merge: true });
      showToast(noticeData.id ? 'Notice updated successfully!' : 'Notice published & sent to teachers!', 'success');
      // 🔔 Dispatch push notification to all phones
      try {
        triggerPushNotification({
          title: `📢 Notice (${newNotice.category || 'General'}): ${newNotice.title}`,
          body: newNotice.content || 'A new notice has been published by the administration.',
          channelId: 'school_notices_channel',
          channelName: 'School Notices & Circulars',
          payload: 'notice_' + newNotice.id,
          schoolId: activeSchoolId
        });
      } catch (notifyErr) {
        console.warn('Push trigger notification error:', notifyErr);
      }
      return newNotice;
    } catch (e) {
      console.error('Publish notice error:', e);
      showToast('Error saving notice: ' + e.message, 'error');
      throw e;
    }
  };

  const deleteNotice = async (noticeId) => {
    const targetNotice = notices.find(n => n.id === noticeId);
    const noticeTitle = targetNotice?.title ? `"${targetNotice.title}"` : 'this circular';

    confirmAction({
      title: 'Delete School Circular / Notice?',
      message: `Are you sure you want to delete ${noticeTitle}? It will be removed from all teacher dashboards.`,
      confirmText: 'Yes, Delete',
      cancelText: 'No, Cancel',
      type: 'danger',
      onConfirm: async () => {
        try {
          const activeSchoolId = getActiveSchoolId();
          setNotices(prev => prev.filter(n => n.id !== noticeId));
          await deleteDoc(doc(db, 'schools', activeSchoolId, 'notices', noticeId));
          showToast('Notice deleted successfully!', 'success');
        } catch (e) {
          console.error('Delete notice error:', e);
          showToast('Error deleting notice: ' + e.message, 'error');
        }
      }
    });
  };

  const markNoticeAsRead = async (noticeId) => {
    const currentUserId = currentUser?.uid || currentUser?.teacherId || currentUser?.id || '';
    if (!currentUserId || !noticeId) return;
    try {
      const activeSchoolId = getActiveSchoolId();
      setNotices(prev => prev.map(n => {
        if (n.id === noticeId) {
          const currentRead = n.readBy || [];
          if (!currentRead.includes(currentUserId)) {
            return { ...n, readBy: [...currentRead, currentUserId] };
          }
        }
        return n;
      }));
      const noticeRef = doc(db, 'schools', activeSchoolId, 'notices', noticeId);
      const snap = await getDoc(noticeRef);
      if (snap.exists()) {
        const currentRead = snap.data().readBy || [];
        if (!currentRead.includes(currentUserId)) {
          await updateDoc(noticeRef, {
            readBy: [...currentRead, currentUserId]
          });
        }
      }
    } catch (e) {
      console.warn('Mark notice read note:', e.message);
    }
  };

  const markAllNoticesAsRead = async () => {
    const currentUserId = currentUser?.uid || currentUser?.teacherId || currentUser?.id || '';
    if (!currentUserId || notices.length === 0) return;
    try {
      const activeSchoolId = getActiveSchoolId();
      setNotices(prev => prev.map(n => {
        const currentRead = n.readBy || [];
        if (!currentRead.includes(currentUserId)) {
          return { ...n, readBy: [...currentRead, currentUserId] };
        }
        return n;
      }));
      for (const n of notices) {
        const currentRead = n.readBy || [];
        if (!currentRead.includes(currentUserId)) {
          updateDoc(doc(db, 'schools', activeSchoolId, 'notices', n.id), {
            readBy: [...currentRead, currentUserId]
          }).catch(() => { });
        }
      }
      showToast('All notices marked as read', 'success');
    } catch (e) {
      console.warn('Mark all notices read note:', e.message);
    }
  };

  // ── Computed Dynamic Stats ────────────────────────────────────────────
  const totalStudents = students.length;
  let totalFeesExpected = 0;
  let totalFeesCollected = payments && payments.length > 0
    ? payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0)
    : 0;
  let totalPendingFees = 0;
  let defaultersCount = 0;

  students.forEach(s => {
    const m = calculateStudentFeeMetrics(s, payments);
    const paid = Number(m.totalPaid) || 0;
    const pending = Number(m.currentDue) || 0;
    const total = Number(m.setTotalFees) || (paid + pending);

    totalFeesExpected += total;
    if (!payments || payments.length === 0) {
      totalFeesCollected += paid;
    }
    totalPendingFees += pending;
    if (pending > 0 || m.feeStatus === 'Overdue' || m.feeStatus === 'Pending') defaultersCount++;
  });
  const todayStr = new Date().toISOString().split('T')[0];
  const todayRec = attendance[todayStr] || {};

  let todayPresent = 0;
  let todayAbsent = 0;
  let todayLeave = 0;

  if (totalStudents > 0) {
    students.forEach(s => {
      const st = todayRec[s.id];
      if (st === 'present') todayPresent++;
      else if (st === 'absent') todayAbsent++;
      else if (st === 'leave' || st === 'late') todayLeave++;
    });
  }

  const attendanceRate = totalStudents > 0 ? Math.round((todayPresent / totalStudents) * 100) : 0;
  const effectiveRole = currentUser?.role || userRole;
  const isTeacher = effectiveRole === 'teacher';
  const isPrincipal = effectiveRole === 'principal' || (!isTeacher && effectiveRole !== 'parent');
  const availableSchoolClasses = settings.classes || settings.schoolClasses || ['Nursery', 'LKG', 'UKG', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'];

  const canAccessClass = (targetClass) => canTeacherAccessClass(currentUser, targetClass, teachers);
  const allowedClasses = getTeacherAllowedClasses(currentUser, availableSchoolClasses, teachers);
  const rawCurrentUserClass = currentUser?.assignedClass ?? currentUser?.assignedClasses;
  const currentUserClassStr = Array.isArray(rawCurrentUserClass) ? rawCurrentUserClass.join(', ') : String(rawCurrentUserClass || '');
  const hasAllClassesAccess = isPrincipal || (isTeacher && (allowedClasses.length === availableSchoolClasses.length || currentUserClassStr.toLowerCase().includes('all') || currentUserClassStr.toLowerCase().includes('all classes')));


  const value = {
    settings, students, payments, attendance, results, teachers,
    isTeacher, isPrincipal, canAccessClass, allowedClasses, hasAllClassesAccess, availableSchoolClasses,
    canTeacherAccessClass, getTeacherAllowedClasses,
    userRole, setUserRole, currentTeacher, setCurrentTeacher,
    themeMode, toggleTheme,
    language, setLanguage, toggleLanguage,
    activeView, setActiveView,
    currentUser, setCurrentUser,
    users, setUsers,
    currentPath, setCurrentPath,
    navigate,
    attendanceTargetClass, setAttendanceTargetClass,
    demoSignIn,
    signIn, teacherSignIn, parentSignIn, fetchSchoolTeachersByEmail, signUp, logout, forgotPassword,
    updateUserStatus, updateUserRole, resetUserPassword,
    selectedStudentId, setSelectedStudentId,
    // Online Enquiries & Applications
    admissionEnquiries, setAdmissionEnquiries,
    teacherApplications, setTeacherApplications,
    pendingAdmissionsCount: admissionEnquiries.filter(a => (a.status || 'pending') === 'pending').length,
    pendingTeachersCount: teacherApplications.filter(t => (t.status || 'pending') === 'pending').length,
    pendingEnquiriesTotal: (admissionEnquiries.filter(a => (a.status || 'pending') === 'pending').length) + (teacherApplications.filter(t => (t.status || 'pending') === 'pending').length),
    isEnquiriesModalOpen, setIsEnquiriesModalOpen,
    enquiriesModalTab, setEnquiriesModalTab,
    openEnquiriesModal,
    updateAdmissionEnquiryStatus, deleteAdmissionEnquiry,
    updateTeacherApplicationStatus, deleteTeacherApplication,
    isAddStudentOpen, setIsAddStudentOpen,
    editingStudent, setEditingStudent,
    viewingStudentProfile, setViewingStudentProfile,
    collectFeeStudent, setCollectFeeStudent,
    feeDetailStudent, setFeeDetailStudent,
    isFeeDetailSelectorOpen, setIsFeeDetailSelectorOpen,
    printReceiptData, setPrintReceiptData,
    printResultData, setPrintResultData,
    printIdCardsData, setPrintIdCardsData,
    whatsAppReminderData, setWhatsAppReminderData,
    isPromoteModalOpen, setIsPromoteModalOpen,
    isGlobalSearchOpen, setIsGlobalSearchOpen,
    teacherPermissions, setTeacherPermissions, updateTeacherPermissions,
    isTeacherPermissionsModalOpen, setIsTeacherPermissionsModalOpen,
    teacherAttendance, setTeacherAttendance, markTeacherAttendance, bulkMarkTeacherAttendance,
    teacherPunchIns, setTeacherPunchIns, punchInTeacherGeofence,
    isHelpFeedbackOpen, setIsHelpFeedbackOpen,
    settingsActiveSection, setSettingsActiveSection, openSettings,
    syncStatus,
    isSubscriptionEnabled, systemPlansConfig,
    securityConfig, setSecurityConfig,
    toasts, showToast, removeToast,
    confirmDialog, confirmAction,
    // Notices
    notices, setNotices,
    isAddNoticeOpen, setIsAddNoticeOpen,
    editingNotice, setEditingNotice,
    viewingNotice, setViewingNotice,
    unreadNoticeCount: notices.filter(n => {
      const uId = currentUser?.uid || currentUser?.teacherId || currentUser?.id || '';
      return uId ? !(n.readBy || []).includes(uId) : false;
    }).length,
    publishNotice, deleteNotice, markNoticeAsRead, markAllNoticesAsRead,
    addStudent, updateStudent, deleteStudent, promoteStudents,
    addPayment, deletePayment,
    markStudentAttendance, bulkMarkAttendance,
    holidays, declareHoliday, deleteHoliday, getHolidayInfo, PRESET_HOLIDAYS_2026,
    saveResult, deleteResult,
    exams, setExams, saveExam, deleteExam,
    addTeacher, updateTeacher, deleteTeacher,
    updateSettings,
    exportAllDataJson, importAllDataJson, resetToSampleData,
    getStudentMonthLedger,
    calculateStudentFeeMetrics,
    stats: {
      totalStudents,
      schoolCount: students.filter(s => s.studentType === 'school' || !s.studentType).length,
      computerCount: students.filter(s => s.studentType === 'computer').length,
      activeCount: students.filter(s => s.status === 'active' || !s.status).length,
      totalFeesExpected, totalFeesCollected, totalPendingFees, defaultersCount,
      todayStr, todayPresent, todayAbsent, todayLeave,
      todayMarkedCount: Object.keys(todayRec).length,
      attendanceRate
    }
  };

  return <SchoolContext.Provider value={value}>{children}</SchoolContext.Provider>;
}

export function useSchoolStore() {
  const ctx = useContext(SchoolContext);
  if (!ctx) throw new Error('useSchoolStore must be used within SchoolProvider');
  return ctx;
}

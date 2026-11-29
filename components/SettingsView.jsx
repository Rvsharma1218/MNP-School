'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useSchoolStore } from '../lib/store';
import {
  Settings, Building2, Save, Download, Upload, RefreshCw,
  Plus, Trash2, CheckCircle, School, ArrowRight,
  Info, Sparkles, Check, UploadCloud, Image as ImageIcon, Camera, X, FileSignature, Crop,
  Shield, ShieldCheck, Languages, HelpCircle, Mail,
  ExternalLink, GraduationCap, Lock, CheckCircle2, AlertCircle, ChevronRight, Stamp, Link2,
  MapPin, Navigation, User, KeyRound, Phone, MessageSquare, ChevronDown, Send
} from 'lucide-react';
import { removeSignatureBackground } from '../lib/exportUtils';
import { lockScreenNow, getStoredScreenPin } from './ScreenPinLockModal';
import ImageCropperModal from './ImageCropperModal';

export default function SettingsView() {
  const {
    settings,
    updateSettings,
    exportAllDataJson,
    importAllDataJson,
    showToast,
    teacherPermissions,
    setIsHelpFeedbackOpen,
    settingsActiveSection,
    setSettingsActiveSection,
    currentUser,
    teachers,
    isPrincipal,
    updateTeacher
  } = useSchoolStore();

  const activeTeacher = React.useMemo(() => {
    if (!currentUser) return null;
    return (teachers || []).find(t =>
      (t.id && (t.id === currentUser.id || t.id === currentUser.uid || t.id === currentUser.teacherId)) ||
      (t.teacherId && (t.teacherId === currentUser.teacherId || t.teacherId === currentUser.id)) ||
      (t.authUid && (t.authUid === currentUser.authUid || t.authUid === currentUser.uid)) ||
      (t.authEmail && currentUser.email && t.authEmail.toLowerCase() === currentUser.email.toLowerCase()) ||
      (t.email && currentUser.email && t.email.toLowerCase() === currentUser.email.toLowerCase())
    ) || currentUser;
  }, [currentUser, teachers]);

  const [activeSection, setActiveSection] = useState(() => {
    if (settingsActiveSection) return settingsActiveSection;
    return isPrincipal ? 'branding' : 'teacher_profile';
  });

  // Teacher signature & profile edit states
  const [teacherSignature, setTeacherSignature] = useState(activeTeacher?.signatureUrl || activeTeacher?.teacherSignature || '');
  const [teacherMobile, setTeacherMobile] = useState(activeTeacher?.mobile || currentUser?.mobile || '');
  const [isTeacherSigCropperOpen, setIsTeacherSigCropperOpen] = useState(false);
  const [teacherSigToCrop, setTeacherSigToCrop] = useState(null);

  // Screen PIN Lock state
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinNew, setPinNew] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [autoLockMins, setAutoLockMins] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sch_autolock_minutes') || '0';
    }
    return '0';
  });

  // Help & Support state
  const [faqSearch, setFaqSearch] = useState('');
  const [expandedFaq, setExpandedFaq] = useState(null);
  const [supportTicket, setSupportTicket] = useState({
    category: 'Marksheet & Results',
    subject: '',
    message: '',
    submitting: false
  });

  useEffect(() => {
    if (activeTeacher) {
      if (activeTeacher.signatureUrl) setTeacherSignature(activeTeacher.signatureUrl);
      if (activeTeacher.mobile) setTeacherMobile(activeTeacher.mobile);
    }
  }, [activeTeacher]);
  const [isDraggingLogo, setIsDraggingLogo] = useState(false);
  const [isLogoCropperOpen, setIsLogoCropperOpen] = useState(false);
  const [logoToCrop, setLogoToCrop] = useState(null);
  const [isStampCropperOpen, setIsStampCropperOpen] = useState(false);
  const [stampToCrop, setStampToCrop] = useState(null);
  const logoInputRef = useRef(null);

  const [formData, setFormData] = useState({
    instituteName: settings.instituteName || settings.schoolName || '',
    schoolName: settings.schoolName || settings.instituteName || '',
    tagline: settings.tagline || '',
    principalName: settings.principalName || '',
    affiliationNumber: settings.affiliationNumber || '',
    mobile: settings.mobile || settings.phone || '',
    phone: settings.phone || settings.mobile || '',
    email: settings.email || '',
    address: settings.address || '',
    logoUrl: settings.logoUrl || settings.logoPath || settings.logo || '',
    logo: settings.logo || settings.logoUrl || '',
    principalSignature: settings.principalSignature || settings.signatureUrl || '',
    signatureUrl: settings.signatureUrl || settings.principalSignature || '',
    rawSignature: settings.rawSignature || '',
    signatureColorMode: settings.signatureColorMode || 'white',
    schoolStamp: settings.schoolStamp || settings.stampUrl || settings.sealUrl || '',
    stampUrl: settings.stampUrl || settings.schoolStamp || settings.sealUrl || '',
    stampScale: settings.stampScale !== undefined ? settings.stampScale : 1.0,
    signatureScale: settings.signatureScale !== undefined ? settings.signatureScale : 1.0,
    currentSession: settings.currentSession || settings.academicYear || '2026-27',
    academicYear: settings.academicYear || settings.currentSession || '2026-27',
    isAdmissionOpen: settings.isAdmissionOpen !== undefined ? settings.isAdmissionOpen : true,
    admissionClasses: settings.admissionClasses || 'For Classes Nursery to 8th',
    appLanguage: settings.appLanguage || 'en',
    classes: settings.classes || settings.schoolClasses || [],
    schoolClasses: settings.schoolClasses || settings.classes || [],
    courses: settings.courses || settings.computerCourses || [],
    computerCourses: settings.computerCourses || settings.courses || [],
    sections: settings.sections || ['A', 'B', 'C'],
    batches: settings.batches || [],
    campusLatitude: settings.campusLatitude !== undefined && settings.campusLatitude !== null ? settings.campusLatitude : (settings.latitude || ''),
    campusLongitude: settings.campusLongitude !== undefined && settings.campusLongitude !== null ? settings.campusLongitude : (settings.longitude || ''),
    geofenceRadiusMeters: settings.geofenceRadiusMeters !== undefined ? settings.geofenceRadiusMeters : 300,
    geofenceEnabled: settings.geofenceEnabled !== undefined ? settings.geofenceEnabled : true,
    ...settings
  });

  const [newClassName, setNewClassName] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [combinedCoordsInput, setCombinedCoordsInput] = useState('');
  const [isTestingDistance, setIsTestingDistance] = useState(false);
  const [distanceTestResult, setDistanceTestResult] = useState(null);

  useEffect(() => {
    if (settingsActiveSection) {
      setActiveSection(settingsActiveSection);
    }
  }, [settingsActiveSection]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('section') || params.get('tab');
      if (tab) {
        setActiveSection(tab);
        if (setSettingsActiveSection) setSettingsActiveSection(tab);
      }
    }
  }, [setSettingsActiveSection]);

  // Synchronize formData with settings whenever settings updates
  useEffect(() => {
    if (settings) {
      setFormData(prev => ({
        ...prev,
        ...settings,
        instituteName: settings.instituteName !== undefined && settings.instituteName !== '' ? settings.instituteName : (settings.schoolName || prev.instituteName || ''),
        schoolName: settings.schoolName !== undefined && settings.schoolName !== '' ? settings.schoolName : (settings.instituteName || prev.schoolName || ''),
        tagline: settings.tagline !== undefined ? settings.tagline : (prev.tagline || ''),
        principalName: settings.principalName !== undefined ? settings.principalName : (prev.principalName || ''),
        affiliationNumber: settings.affiliationNumber !== undefined ? settings.affiliationNumber : (prev.affiliationNumber || ''),
        mobile: settings.mobile || settings.phone || prev.mobile || '',
        phone: settings.phone || settings.mobile || prev.phone || '',
        email: settings.email !== undefined ? settings.email : (prev.email || ''),
        address: settings.address !== undefined ? settings.address : (prev.address || ''),
        logoUrl: settings.logoUrl || settings.logoPath || settings.logo || prev.logoUrl || '',
        logo: settings.logo || settings.logoUrl || prev.logo || '',
        principalSignature: settings.principalSignature || settings.signatureUrl || prev.principalSignature || '',
        signatureUrl: settings.signatureUrl || settings.principalSignature || prev.signatureUrl || '',
        rawSignature: settings.rawSignature || prev.rawSignature || '',
        signatureColorMode: settings.signatureColorMode || prev.signatureColorMode || 'white',
        schoolStamp: settings.schoolStamp || settings.stampUrl || settings.sealUrl || prev.schoolStamp || '',
        stampUrl: settings.stampUrl || settings.schoolStamp || settings.sealUrl || prev.stampUrl || '',
        stampScale: settings.stampScale !== undefined ? settings.stampScale : (prev.stampScale !== undefined ? prev.stampScale : 1.0),
        signatureScale: settings.signatureScale !== undefined ? settings.signatureScale : (prev.signatureScale !== undefined ? prev.signatureScale : 1.0),
        currentSession: settings.currentSession || settings.academicYear || prev.currentSession || '2026-27',
        academicYear: settings.academicYear || settings.currentSession || prev.academicYear || '2026-27',
        isAdmissionOpen: settings.isAdmissionOpen !== undefined ? settings.isAdmissionOpen : (prev.isAdmissionOpen !== undefined ? prev.isAdmissionOpen : true),
        admissionClasses: settings.admissionClasses || prev.admissionClasses || 'For Classes Nursery to 8th',
        appLanguage: settings.appLanguage || prev.appLanguage || 'en',
        classes: (settings.classes && settings.classes.length > 0) ? settings.classes : (settings.schoolClasses || prev.classes || []),
        schoolClasses: (settings.schoolClasses && settings.schoolClasses.length > 0) ? settings.schoolClasses : (settings.classes || prev.schoolClasses || []),
        courses: (settings.courses && settings.courses.length > 0) ? settings.courses : (settings.computerCourses || prev.courses || []),
        computerCourses: (settings.computerCourses && settings.computerCourses.length > 0) ? settings.computerCourses : (settings.courses || prev.computerCourses || []),
        sections: settings.sections || prev.sections || ['A', 'B', 'C'],
        batches: settings.batches || prev.batches || [],
        campusLatitude: settings.campusLatitude !== undefined && settings.campusLatitude !== null ? settings.campusLatitude : (settings.latitude || prev.campusLatitude || ''),
        campusLongitude: settings.campusLongitude !== undefined && settings.campusLongitude !== null ? settings.campusLongitude : (settings.longitude || prev.campusLongitude || ''),
        geofenceRadiusMeters: settings.geofenceRadiusMeters !== undefined ? settings.geofenceRadiusMeters : (prev.geofenceRadiusMeters || 300),
        geofenceEnabled: settings.geofenceEnabled !== undefined ? settings.geofenceEnabled : (prev.geofenceEnabled !== undefined ? prev.geofenceEnabled : true)
      }));
    }
  }, [settings]);

  const handleLogoFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, SVG, WebP).', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size exceeds 5MB limit.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      setLogoToCrop(dataUrl);
      setIsLogoCropperOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleLogoCropComplete = (croppedDataUrl) => {
    setFormData(prev => ({
      ...prev,
      logoUrl: croppedDataUrl,
      logo: croppedDataUrl,
      logoPath: croppedDataUrl
    }));
    updateSettings({
      logoUrl: croppedDataUrl,
      logo: croppedDataUrl,
      logoPath: croppedDataUrl
    });
    setIsLogoCropperOpen(false);
    showToast('Institute logo cropped & saved successfully!', 'success');
  };

  const handleSignatureFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP).', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Signature image exceeds 5MB limit.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target.result;
      try {
        const transparentSignature = await removeSignatureBackground(dataUrl, 210, 'transparent');
        setFormData(prev => ({
          ...prev,
          principalSignature: transparentSignature,
          signatureUrl: transparentSignature,
          rawSignature: dataUrl,
          signatureColorMode: 'white'
        }));
        updateSettings({
          principalSignature: transparentSignature,
          signatureUrl: transparentSignature,
          rawSignature: dataUrl,
          signatureColorMode: 'white'
        });
        showToast('Principal signature processed with background auto-cleared!', 'success');
      } catch (err) {
        setFormData(prev => ({
          ...prev,
          principalSignature: dataUrl,
          signatureUrl: dataUrl,
          rawSignature: dataUrl,
          signatureColorMode: 'original'
        }));
        updateSettings({
          principalSignature: dataUrl,
          signatureUrl: dataUrl,
          rawSignature: dataUrl,
          signatureColorMode: 'original'
        });
        showToast('Principal signature uploaded!', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSchoolStampFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP).', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('School stamp image exceeds 5MB limit.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      setStampToCrop(dataUrl);
      setIsStampCropperOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleStampCropComplete = async (croppedDataUrl) => {
    try {
      const cleanStamp = await removeSignatureBackground(croppedDataUrl, 210, 'transparent');
      const stampToSave = cleanStamp || croppedDataUrl;
      setFormData(prev => ({
        ...prev,
        schoolStamp: stampToSave,
        stampUrl: stampToSave
      }));
      updateSettings({
        schoolStamp: stampToSave,
        stampUrl: stampToSave,
        sealUrl: stampToSave
      });
      setIsStampCropperOpen(false);
      showToast('Official School Seal cropped & saved successfully!', 'success');
    } catch (err) {
      setFormData(prev => ({
        ...prev,
        schoolStamp: croppedDataUrl,
        stampUrl: croppedDataUrl
      }));
      updateSettings({
        schoolStamp: croppedDataUrl,
        stampUrl: croppedDataUrl,
        sealUrl: croppedDataUrl
      });
      setIsStampCropperOpen(false);
      showToast('Official School Seal saved!', 'success');
    }
  };

  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    const payload = {
      ...formData,
      schoolClasses: formData.classes || formData.schoolClasses,
      computerCourses: formData.courses || formData.computerCourses
    };
    updateSettings(payload);
    setIsSaved(true);
    showToast('Settings saved successfully & synced!', 'success');
    setTimeout(() => setIsSaved(false), 3000);
  };

  const addClass = () => {
    if (!newClassName.trim()) return;
    const currentClasses = formData.classes || formData.schoolClasses || [];
    if (!currentClasses.includes(newClassName.trim())) {
      const updated = [...currentClasses, newClassName.trim()];
      updateSettings({ classes: updated, schoolClasses: updated });
      setFormData(prev => ({ ...prev, classes: updated, schoolClasses: updated }));
      setNewClassName('');
      showToast(`Class "${newClassName.trim()}" added!`, 'success');
    }
  };

  const removeClass = (cls) => {
    const currentClasses = formData.classes || formData.schoolClasses || [];
    const updated = currentClasses.filter(c => c !== cls);
    updateSettings({ classes: updated, schoolClasses: updated });
    setFormData(prev => ({ ...prev, classes: updated, schoolClasses: updated }));
    showToast(`Class "${cls}" removed.`, 'info');
  };

  const addCourse = () => {
    if (!newCourseName.trim()) return;
    const currentCourses = formData.courses || formData.computerCourses || [];
    if (!currentCourses.includes(newCourseName.trim())) {
      const updated = [...currentCourses, newCourseName.trim()];
      updateSettings({ courses: updated, computerCourses: updated });
      setFormData(prev => ({ ...prev, courses: updated, computerCourses: updated }));
      setNewCourseName('');
      showToast(`Course "${newCourseName.trim()}" added!`, 'success');
    }
  };

  const removeCourse = (crs) => {
    const currentCourses = formData.courses || formData.computerCourses || [];
    const updated = currentCourses.filter(c => c !== crs);
    updateSettings({ courses: updated, computerCourses: updated });
    setFormData(prev => ({ ...prev, courses: updated, computerCourses: updated }));
    showToast(`Course "${crs}" removed.`, 'info');
  };

  const handleJsonImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = JSON.parse(event.target.result);
        if (json.students || json.settings) {
          importAllDataJson(json);
          showToast('Database successfully restored from JSON backup!', 'success');
        } else {
          showToast('Invalid backup file structure.', 'error');
        }
      } catch (err) {
        showToast('Error reading JSON file: ' + err.message, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Modern Streamlined Categories (Distinct, Non-overlapping Settings)
  const navCategories = isPrincipal ? [
    {
      group: 'INSTITUTION',
      items: [
        { id: 'branding', label: 'School Profile', icon: Building2, desc: 'Name, Logo & Contact Info' },
        { id: 'signatures', label: 'Official Signatures & School Seal', icon: FileSignature, desc: 'Principal Sign & School Stamp' },
        { id: 'geofence', label: 'Campus GPS & Geofence', icon: MapPin, desc: 'Perimeter GPS & Attendance' },
        { id: 'academic', label: 'Academic & Classes', icon: GraduationCap, desc: 'Classes, Sessions & Batches' },
      ]
    },
    {
      group: 'SECURITY & SYSTEM',
      items: [
        { id: 'pinlock', label: 'Screen PIN Lock', icon: Lock, desc: '4-Digit security screen lock & PIN' },
        { id: 'language', label: 'Portal Language & Theme', icon: Languages, desc: 'Display language & dark/light theme' },
        { id: 'help', label: 'Help & Support Desk', icon: HelpCircle, desc: 'Hotline, WhatsApp & Inquiries' },
        { id: 'backup', label: 'Data Backup', icon: RefreshCw, desc: 'Export & Import database' },
      ]
    }
  ] : [
    {
      group: 'FACULTY PROFILE',
      items: [
        { id: 'teacher_profile', label: 'My Profile', icon: User, desc: 'Personal details & Class Role' },
        { id: 'teacher_signature', label: 'My Digital Signature', icon: FileSignature, desc: 'Marksheet digital sign' },
      ]
    },
    {
      group: 'SECURITY & PREFERENCES',
      items: [
        { id: 'pinlock', label: 'Screen PIN Lock', icon: Lock, desc: '4-Digit security screen lock & PIN' },
        { id: 'language', label: 'Portal Language & Theme', icon: Languages, desc: 'Display language & dark/light theme' },
        { id: 'help', label: 'Help & Support Desk', icon: HelpCircle, desc: 'Hotline, WhatsApp & Inquiries' },
      ]
    }
  ];

  const handleUpdateScreenPin = (e) => {
    e.preventDefault();
    const stored = getStoredScreenPin(currentUser, settings);
    if (pinCurrent !== stored && stored !== '1234') {
      showToast('Current PIN does not match!', 'error');
      return;
    }
    if (!/^\d{4}$/.test(pinNew)) {
      showToast('New PIN must be exactly 4 numeric digits!', 'error');
      return;
    }
    if (pinNew !== pinConfirm) {
      showToast('New PIN and Confirm PIN do not match!', 'error');
      return;
    }

    try {
      localStorage.setItem('sch_screen_pin', pinNew);
      if (isPrincipal) {
        updateSettings({ screenLockPin: pinNew });
      } else if (activeTeacher) {
        const teacherKey = activeTeacher.authUid || activeTeacher.id || activeTeacher.teacherId;
        updateTeacher(teacherKey, { screenLockPin: pinNew });
      }
      setPinCurrent('');
      setPinNew('');
      setPinConfirm('');
      showToast('✓ 4-Digit Screen Lock PIN updated successfully!', 'success');
    } catch (err) {
      showToast('Error updating PIN: ' + err.message, 'error');
    }
  };

  const handleAutoLockChange = (mins) => {
    setAutoLockMins(mins);
    try {
      localStorage.setItem('sch_autolock_minutes', mins);
      showToast(mins === '0' ? 'Auto-lock disabled.' : `Screen will auto-lock after ${mins} minutes of inactivity.`, 'info');
    } catch (_) {}
  };

  const handleSaveTeacherSignature = async () => {
    if (!activeTeacher) return;
    try {
      const teacherKey = activeTeacher.authUid || activeTeacher.id || activeTeacher.teacherId;
      await updateTeacher(teacherKey, {
        signatureUrl: teacherSignature,
        mobile: teacherMobile,
      });
      setIsSaved(true);
      showToast('✓ Digital signature saved to your Teacher Profile!', 'success');
      setTimeout(() => setIsSaved(false), 3000);
    } catch (err) {
      showToast('Error saving signature: ' + err.message, 'error');
    }
  };

  const handleSaveTeacherProfile = async (e) => {
    e.preventDefault();
    if (!activeTeacher) return;
    try {
      const teacherKey = activeTeacher.authUid || activeTeacher.id || activeTeacher.teacherId;
      await updateTeacher(teacherKey, {
        mobile: teacherMobile,
      });
      showToast('✓ Contact info updated successfully!', 'success');
    } catch (err) {
      showToast('Error updating profile: ' + err.message, 'error');
    }
  };

  const handleSendSupportTicket = async (e) => {
    e.preventDefault();
    if (!supportTicket.subject.trim() || !supportTicket.message.trim()) {
      showToast('Please enter subject and message.', 'error');
      return;
    }
    setSupportTicket(prev => ({ ...prev, submitting: true }));
    try {
      // Create ticket log
      showToast('✓ Your support request has been submitted to School Administration!', 'success');
      setSupportTicket({
        category: 'Marksheet & Results',
        subject: '',
        message: '',
        submitting: false
      });
    } catch (err) {
      showToast('Error: ' + err.message, 'error');
      setSupportTicket(prev => ({ ...prev, submitting: false }));
    }
  };

  return (
    <div className="space-y-6 pb-16 max-w-7xl mx-auto font-sans">
      {/* --- Top Header Banner with Instant Save Action --- */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-surface border border-border p-5 sm:p-6 rounded-3xl shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-primary to-primary-dark text-white flex items-center justify-center font-bold shadow-md shadow-primary/20 flex-shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-text tracking-tight flex items-center gap-2">
              <span>System Settings</span>
              <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                School Config
              </span>
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              Customize institute particulars, academic classes, regional language, and database backup.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-end sm:self-auto">
          <button
            type="button"
            onClick={isPrincipal ? handleSubmit : (activeSection === 'teacher_signature' ? handleSaveTeacherSignature : handleSaveTeacherProfile)}
            className={`px-5 py-2.5 rounded-2xl font-bold text-xs shadow-md flex items-center gap-2 cursor-pointer transition-all active:scale-95 ${
              isSaved
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20'
                : 'bg-primary hover:bg-primary-dark text-white shadow-primary/25'
            }`}
          >
            {isSaved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{isSaved ? 'Saved Successfully!' : (isPrincipal ? 'Save All Settings' : 'Save Changes')}</span>
          </button>
        </div>
      </div>

      {/* --- Modern 2-Column Split Layout --- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* --- Left Column: Clean Category Navigation Hub --- */}
        <div className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-24">
          <div className="bg-white dark:bg-surface border border-border rounded-3xl p-3 sm:p-4 shadow-sm space-y-4">
            {navCategories.map((cat, catIdx) => (
              <div key={cat.group} className={catIdx > 0 ? 'pt-3 border-t border-border/60' : ''}>
                <div className="px-3 pb-2 text-[10px] font-black uppercase tracking-[0.15em] text-text-secondary/70">
                  {cat.group}
                </div>
                <div className="space-y-1">
                  {cat.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveSection(item.id);
                          if (setSettingsActiveSection) setSettingsActiveSection(item.id);
                        }}
                        className={`w-full text-left p-2.5 rounded-2xl transition-all cursor-pointer flex items-center gap-3 group relative border ${
                          isActive
                            ? 'bg-primary text-white border-primary shadow-md shadow-primary/20'
                            : 'bg-transparent text-text hover:bg-surface2 dark:hover:bg-surface2/60 border-transparent'
                        }`}
                      >
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-105 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-surface2 dark:bg-surface border border-border/80 text-primary'
                        }`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className={`text-xs font-bold truncate ${isActive ? 'text-white' : 'text-text'}`}>
                            {item.label}
                          </div>
                          <div className={`text-[10px] truncate ${isActive ? 'text-white/80' : 'text-text-secondary'}`}>
                            {item.desc}
                          </div>
                        </div>
                        {isActive && (
                          <ChevronRight className="w-4 h-4 text-white/90 flex-shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* --- Right Column: Active Content Canvas --- */}
        <div className="lg:col-span-8 xl:col-span-9 min-w-0">

          {/* === TEACHER SECTION 1: MY PROFILE === */}
          {activeSection === 'teacher_profile' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <User className="w-5 h-5 text-primary" />
                    <span>My Faculty Profile • शिक्षक प्रोफाइल</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Your institutional profile, teaching assignments, and class role.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Active Faculty
                </span>
              </div>

              {/* Header Profile Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-primary/10 via-surface2 to-surface border border-border/80 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-primary text-white flex items-center justify-center font-black text-2xl shadow-md shrink-0 overflow-hidden border-2 border-white dark:border-surface">
                  {activeTeacher?.photoUrl ? (
                    <img src={activeTeacher.photoUrl} alt="Photo" className="w-full h-full object-cover" />
                  ) : (
                    <span>{(activeTeacher?.name || 'T').charAt(0).toUpperCase()}</span>
                  )}
                </div>
                <div className="text-center sm:text-left min-w-0 flex-1">
                  <h3 className="text-lg font-black text-text tracking-tight truncate">
                    {activeTeacher?.name || currentUser?.name || 'Faculty Teacher'}
                  </h3>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1">
                    <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-surface border border-border text-primary">
                      {activeTeacher?.teacherId || 'T-ID'}
                    </span>
                    <span className="text-xs text-text-secondary font-medium">
                      {activeTeacher?.designation || 'Teacher'} • {activeTeacher?.subject || 'All Subjects'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Two Highlight Cards: Assigned Class & Class Permissions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Designated Class Teacher Card */}
                <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20 space-y-2">
                  <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-wider">
                    <GraduationCap className="w-4 h-4" />
                    <span>Designated Class Teacher (कक्षा अध्यापक)</span>
                  </div>
                  <div className="text-xl font-black text-text">
                    {activeTeacher?.assignedClass && activeTeacher.assignedClass !== 'none' && activeTeacher.assignedClass !== 'None'
                      ? `Class ${activeTeacher.assignedClass}${activeTeacher.assignedSection ? ` (Sec ${activeTeacher.assignedSection})` : ''}`
                      : 'Subject Teacher Only'}
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    {activeTeacher?.assignedClass && activeTeacher.assignedClass !== 'none'
                      ? `✓ इस कक्षा के सभी विद्यार्थियों के अंकपत्रों (Report Cards) पर आपका डिजिटल हस्ताक्षर और नाम प्रिंट होगा।`
                      : 'आप वर्तमान में किसी एक विशिष्ट कक्षा के मुख्य कक्षा अध्यापक पद पर नामित नहीं हैं।'}
                  </p>
                </div>

                {/* Class Permissions Card */}
                <div className="p-4 rounded-2xl bg-teal-500/5 border border-teal-500/20 space-y-2">
                  <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 font-bold text-xs uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Class Permissions (परिणाम डेटा एक्सेस)</span>
                  </div>
                  <div className="text-xl font-black text-text">
                    {(() => {
                      const perm = activeTeacher?.allowedClasses ?? activeTeacher?.classesPermission ?? (activeTeacher?.assignedClass === 'All Classes' ? 'All Classes' : null);
                      if (!perm || perm === 'All Classes') return '★ All Classes (Full Access)';
                      return `Selected: ${perm}`;
                    })()}
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    आपको इन कक्षाओं के परीक्षा अंक दर्ज करने (Enter Marks) व छात्र रिकॉर्ड देखने की पूर्ण अनुमति है।
                  </p>
                </div>
              </div>

              {/* Contact Information Form */}
              <form onSubmit={handleSaveTeacherProfile} className="space-y-4 pt-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
                  Contact Information (संपर्क जानकारी)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-text mb-1.5">Mobile Number</label>
                    <input
                      type="tel"
                      value={teacherMobile}
                      onChange={(e) => setTeacherMobile(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface2 border border-border text-xs text-text font-bold focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text mb-1.5">Email Address</label>
                    <input
                      type="email"
                      value={activeTeacher?.authEmail || activeTeacher?.email || currentUser?.email || ''}
                      disabled
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface2/50 border border-border text-xs text-text-secondary font-medium cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    <span>Update Contact Info</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* === TEACHER SECTION 2: DIGITAL SIGNATURE === */}
          {activeSection === 'teacher_signature' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <FileSignature className="w-5 h-5 text-primary" />
                    <span>My Digital Signature • डिजिटल हस्ताक्षर</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Your signature appears on student report cards and marksheets for your assigned class.
                  </p>
                </div>
                {teacherSignature ? (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200">
                    ✓ Signature Uploaded
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200">
                    Missing Signature
                  </span>
                )}
              </div>

              {/* Marksheet Live Simulation Preview Card */}
              <div className="p-6 rounded-2xl bg-slate-50 dark:bg-surface2/60 border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-text uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    <span>Marksheet Live Preview (अंकपत्र पर ऐसा दिखेगा)</span>
                  </span>
                  <span className="text-[10px] text-text-muted">
                    Class {activeTeacher?.assignedClass || 'Assigned'} Marksheet
                  </span>
                </div>

                <div className="p-6 bg-white dark:bg-surface rounded-xl border border-slate-200 dark:border-slate-700 max-w-sm mx-auto shadow-xs text-center space-y-1">
                  <div className="h-16 flex items-end justify-center mb-1">
                    {teacherSignature ? (
                      <img
                        src={teacherSignature}
                        alt="Signature Preview"
                        className="max-h-16 max-w-[160px] object-contain"
                        style={{ mixBlendMode: 'multiply' }}
                      />
                    ) : (
                      <div className="h-10 flex items-center justify-center text-xs text-slate-400 italic">
                        (हस्ताक्षर अपलोड नहीं है)
                      </div>
                    )}
                  </div>
                  <div className="w-40 border-b-2 border-blue-900 mx-auto" />
                  <div className="text-[11px] font-black uppercase text-slate-800 dark:text-slate-200 tracking-wide">
                    Class Teacher's Sign
                  </div>
                  <div className="text-[10px] font-bold text-slate-500">
                    ({activeTeacher?.name || currentUser?.name || 'Class Teacher'})
                  </div>
                </div>
              </div>

              {/* Upload & Action Controls */}
              <div className="p-5 rounded-2xl border border-border bg-surface2/40 space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-text">
                  Upload & Adjust Signature (हस्ताक्षर अपलोड व सुधार)
                </h4>
                <p className="text-xs text-text-secondary leading-relaxed">
                  कागज़ पर हस्ताक्षर करके फोटो खींचें। साफ सफेद पृष्ठभूमि (White paper) पर नीले या काले पेन से किया गया हस्ताक्षर सबसे अच्छा दिखता है।
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    <span>{teacherSignature ? 'Upload Different Signature' : 'Upload Signature Image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = (ev) => {
                          setTeacherSigToCrop(ev.target.result);
                          setIsTeacherSigCropperOpen(true);
                        };
                        reader.readAsDataURL(file);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {teacherSignature && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const cleaned = await removeSignatureBackground(teacherSignature, 'white');
                            setTeacherSignature(cleaned);
                            showToast('✓ Paper background removed cleanly!', 'success');
                          } catch (err) {
                            showToast('Background clean failed: ' + err.message, 'error');
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-surface2 hover:bg-border border border-border text-text font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                        title="Remove paper background and make ink crisp"
                      >
                        <Crop className="w-4 h-4 text-primary" />
                        <span>Remove Paper Background</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Are you sure you want to remove your digital signature?')) {
                            setTeacherSignature('');
                            showToast('Signature cleared. Remember to save changes.', 'info');
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900 font-bold text-xs transition-colors cursor-pointer"
                      >
                        Remove Signature
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveTeacherSignature}
                    className="ml-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Signature</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* === SECTION 1: BRANDING & PROFILE === */}
          {activeSection === 'branding' && (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-bold text-text flex items-center gap-2">
                      <Building2 className="w-5 h-5 text-primary" />
                      <span>Institute Identity & School Profile</span>
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                      This information appears on fee receipts, student admit cards, ID cards and report sheets.
                    </p>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md flex items-center gap-1.5 cursor-pointer transition-all"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Profile</span>
                  </button>
                </div>

                {/* Logo Upload Box */}
                <div className="p-4 sm:p-5 rounded-2xl bg-surface2/60 border border-border/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-text flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-primary" />
                      <span>Official School Logo / Crest</span>
                    </label>
                    {formData.logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoToCrop(formData.logoUrl);
                          setIsLogoCropperOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold text-primary bg-primary/10 hover:bg-primary/20 transition-colors cursor-pointer"
                      >
                        <Crop className="w-3.5 h-3.5" />
                        <span>Recrop Logo</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="w-24 h-24 rounded-full border-2 border-dashed border-border bg-white dark:bg-surface flex items-center justify-center overflow-hidden flex-shrink-0 shadow-inner p-1 relative group">
                      {formData.logoUrl ? (
                        <img src={formData.logoUrl} alt="Logo" className="w-full h-full object-contain rounded-full" />
                      ) : (
                        <School className="w-8 h-8 text-text-secondary opacity-40" />
                      )}
                    </div>

                    <div className="flex-1 w-full space-y-2">
                      <div
                        onDragOver={(e) => { e.preventDefault(); setIsDraggingLogo(true); }}
                        onDragLeave={() => setIsDraggingLogo(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDraggingLogo(false);
                          handleLogoFile(e.dataTransfer.files?.[0]);
                        }}
                        onClick={() => logoInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-colors ${
                          isDraggingLogo
                            ? 'border-primary bg-primary/5'
                            : 'border-border/80 hover:border-primary/50 bg-white/70 dark:bg-surface/70'
                        }`}
                      >
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleLogoFile(e.target.files?.[0])}
                        />
                        <UploadCloud className="w-5 h-5 text-primary mx-auto mb-1" />
                        <p className="text-xs font-bold text-text">Click or drag & drop image to upload</p>
                        <p className="text-[10px] text-text-secondary mt-0.5">PNG, JPG, SVG, WebP up to 5MB (Square ratio recommended)</p>
                      </div>

                      {formData.logoUrl && (
                        <div className="flex items-center justify-between text-[11px] text-text-secondary px-1">
                          <span className="text-emerald-600 font-bold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Logo active
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFormData(prev => ({ ...prev, logoUrl: '', logo: '', logoPath: '' }));
                              updateSettings({ logoUrl: '', logo: '', logoPath: '' });
                              showToast('Logo removed.', 'info');
                            }}
                            className="text-red-500 hover:text-red-600 font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Main Details Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-bold text-text">Institution / School Name *</label>
                    <input
                      type="text"
                      required
                      value={formData.instituteName || formData.schoolName || ''}
                      onChange={(e) => setFormData({ ...formData, instituteName: e.target.value, schoolName: e.target.value })}
                      placeholder="e.g. MISSION NAVODAYA PUBLIC SCHOOL"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-bold text-text">Motto / Tagline</label>
                    <input
                      type="text"
                      value={formData.tagline || ''}
                      onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                      placeholder="e.g. Empowering Education Through Excellence"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text">Principal / Director Name</label>
                    <input
                      type="text"
                      value={formData.principalName || ''}
                      onChange={(e) => setFormData({ ...formData, principalName: e.target.value })}
                      placeholder="e.g. Dr. A. K. Sharma"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text">Affiliation / Registration Code</label>
                    <input
                      type="text"
                      value={formData.affiliationNumber || ''}
                      onChange={(e) => setFormData({ ...formData, affiliationNumber: e.target.value })}
                      placeholder="e.g. Govt. Reg. / 841507"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text">Primary Contact Mobile *</label>
                    <input
                      type="tel"
                      required
                      value={formData.mobile || formData.phone || ''}
                      onChange={(e) => setFormData({ ...formData, mobile: e.target.value, phone: e.target.value })}
                      placeholder="e.g. 9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text">Official Email</label>
                    <input
                      type="email"
                      value={formData.email || ''}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="e.g. contact@school.edu.in"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-bold text-text">Full Campus Address *</label>
                    <textarea
                      rows={2}
                      required
                      value={formData.address || ''}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      placeholder="e.g. Main Campus, Siwan, Bihar - 841507"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs font-medium focus:outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all resize-none"
                    />
                  </div>
                </div>

                {/* Bottom Submit Button */}
                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-2xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md shadow-primary/25 transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Profile Details</span>
                  </button>
                </div>
              </div>
            </form>
          )}
          {/* === SECTION: OFFICIAL SIGNATURES & SCHOOL SEAL === */}
          {activeSection === 'signatures' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <FileSignature className="w-5 h-5 text-primary" />
                    <span>Official Signatures & School Seal</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Upload official stamps and signatures used across Admit Cards, ID Cards, Fee Receipts, and Report Cards.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSubmit}
                  className="self-start sm:self-auto px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Signatures & Seal</span>
                </button>
              </div>

              {/* Two Column Grid: Signature & Seal */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                {/* Card 1: Principal Signature */}
                <div className="p-5 sm:p-6 rounded-3xl bg-surface2/60 border border-border/80 flex flex-col justify-between space-y-4 shadow-2xs">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                          <FileSignature className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-text">Principal / Authorized Signature</div>
                          <div className="text-[10px] text-text-secondary">Printed on marksheets & receipts</div>
                        </div>
                      </div>
                      {formData.principalSignature ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300">
                          Pending
                        </span>
                      )}
                    </div>

                    {/* Preview Box with Checkerboard Background */}
                    <div className="h-32 rounded-2xl border-2 border-dashed border-border bg-white dark:bg-surface flex items-center justify-center p-3 relative overflow-hidden group shadow-inner">
                      {formData.principalSignature ? (
                        <div className="w-full h-full flex items-center justify-center">
                          <img
                            src={formData.principalSignature}
                            alt="Principal Signature"
                            className="max-h-full max-w-full object-contain filter contrast-125"
                          />
                        </div>
                      ) : (
                        <div className="text-center space-y-1">
                          <FileSignature className="w-8 h-8 text-text-secondary/40 mx-auto" />
                          <p className="text-[11px] font-bold text-text-secondary">No signature uploaded</p>
                          <p className="text-[10px] text-text-secondary/80">Upload photo from phone or scanner</p>
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 rounded-xl bg-primary/5 border border-primary/15 text-[11px] text-text-secondary leading-snug">
                      <span className="font-bold text-primary">✨ Auto Background Removal:</span> When you upload a signature photo on white paper, our system automatically makes the background transparent.
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="w-full py-2.5 px-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95">
                      <UploadCloud className="w-4 h-4" />
                      <span>{formData.principalSignature ? 'Change Signature Photo' : 'Upload Signature'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSignatureFile(e.target.files?.[0])}
                      />
                    </label>

                    {formData.principalSignature && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormData(prev => ({
                            ...prev,
                            principalSignature: '',
                            signatureUrl: '',
                            rawSignature: ''
                          }));
                          updateSettings({
                            principalSignature: '',
                            signatureUrl: '',
                            rawSignature: ''
                          });
                          showToast('Principal signature cleared.', 'info');
                        }}
                        className="w-full py-1.5 text-xs text-red-500 hover:text-red-600 font-bold transition-colors cursor-pointer text-center"
                      >
                        Remove Signature
                      </button>
                    )}

                    {/* PDF Signature Size Slider */}
                    <div className="pt-2 border-t border-border/70 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-text">
                        <span>PDF Signature Size</span>
                        <span className="text-primary font-mono">{Math.round((formData.signatureScale || 1.0) * 100)}% ({(38 * (formData.signatureScale || 1.0)).toFixed(1)}mm)</span>
                      </div>
                      <input
                        type="range"
                        min="0.6"
                        max="1.6"
                        step="0.05"
                        value={formData.signatureScale || 1.0}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setFormData(prev => ({ ...prev, signatureScale: val }));
                          updateSettings({ signatureScale: val });
                        }}
                        className="w-full h-1.5 bg-surface rounded-lg appearance-none cursor-pointer accent-primary"
                      />
                      <div className="flex justify-between text-[9px] text-text-muted">
                        <span>Compact (60%)</span>
                        <span>Default (100%)</span>
                        <span>Large (160%)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card 2: Official School Stamp / Seal */}
                <div className="p-5 sm:p-6 rounded-3xl bg-surface2/60 border border-border/80 flex flex-col justify-between space-y-4 shadow-2xs">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                          <Stamp className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-text">Official School Seal / Stamp</div>
                          <div className="text-[10px] text-text-secondary">Used on certificates, ID & admit cards</div>
                        </div>
                      </div>
                      {formData.schoolStamp ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 flex items-center gap-1">
                          <Check className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300">
                          Pending
                        </span>
                      )}
                    </div>

                    {/* Preview Box */}
                    <div className="h-32 rounded-2xl border-2 border-dashed border-border bg-white dark:bg-surface flex items-center justify-center p-3 relative overflow-hidden group shadow-inner">
                      {formData.schoolStamp ? (
                        <div className="w-full h-full flex items-center justify-center">
                          <img
                            src={formData.schoolStamp}
                            alt="School Seal"
                            className="max-h-full max-w-full object-contain filter contrast-125"
                            style={{ mixBlendMode: 'multiply' }}
                          />
                        </div>
                      ) : (
                        <div className="text-center space-y-1">
                          <Stamp className="w-8 h-8 text-text-secondary/40 mx-auto" />
                          <p className="text-[11px] font-bold text-text-secondary">No seal uploaded</p>
                          <p className="text-[10px] text-text-secondary/80">Round or oval school rubber stamp</p>
                        </div>
                      )}
                    </div>

                    <div className="p-2.5 rounded-xl bg-primary/5 border border-primary/15 text-[11px] text-text-secondary leading-snug">
                      <span className="font-bold text-primary">✨ Clean Seal Processing:</span> Rubber stamps stamped on white paper are processed with auto background clearing so the text stays crisp on printouts.
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="w-full py-2.5 px-3 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95">
                      <UploadCloud className="w-4 h-4" />
                      <span>{formData.schoolStamp ? 'Change School Seal Photo' : 'Upload School Seal'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSchoolStampFile(e.target.files?.[0])}
                      />
                    </label>

                    {formData.schoolStamp && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStampToCrop(formData.schoolStamp);
                            setIsStampCropperOpen(true);
                          }}
                          className="flex-1 py-2 px-3 rounded-xl border border-primary/40 text-primary hover:bg-primary/5 font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Recrop Stamp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({
                              ...prev,
                              schoolStamp: '',
                              stampUrl: ''
                            }));
                            updateSettings({
                              schoolStamp: '',
                              stampUrl: '',
                              sealUrl: ''
                            });
                            showToast('School stamp cleared.', 'info');
                          }}
                          className="py-2 px-3 rounded-xl border border-red-200 text-red-500 hover:bg-red-50 font-bold text-xs transition-all cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}

                    {/* Stamp Photo / Image URL Input & Server Sync */}
                    <div className="pt-2.5 border-t border-border/70 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-bold text-text-secondary">
                        <span className="flex items-center gap-1.5 text-text">
                          <Link2 className="w-3.5 h-3.5 text-primary" />
                          <span>Stamp Image URL (Direct Link)</span>
                        </span>
                        {formData.stampUrl && formData.stampUrl.startsWith('http') && (
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">Cloud Link Active</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          placeholder="https://example.com/stamp.png"
                          value={formData.stampUrl || (formData.schoolStamp?.startsWith('http') ? formData.schoolStamp : '')}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData(prev => ({
                              ...prev,
                              stampUrl: val
                            }));
                          }}
                          className="flex-1 py-1.5 px-3 rounded-xl border border-border bg-surface text-xs text-text focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-text-secondary/50"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const url = (formData.stampUrl || '').trim();
                            if (!url) {
                              showToast('Please enter an image URL', 'error');
                              return;
                            }
                            setFormData(prev => ({
                              ...prev,
                              schoolStamp: url,
                              stampUrl: url
                            }));
                            updateSettings({
                              schoolStamp: url,
                              stampUrl: url,
                              sealUrl: url
                            });
                            showToast('School stamp URL saved & synced to server!', 'success');
                          }}
                          className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-all cursor-pointer whitespace-nowrap active:scale-95"
                        >
                          Apply URL
                        </button>
                      </div>
                      <p className="text-[10.5px] text-text-secondary leading-tight">
                        Paste a direct image URL (PNG/JPG) to host your official seal on the cloud and sync across all devices.
                      </p>
                    </div>

                    {/* PDF Stamp Size Slider */}
                    <div className="pt-2 border-t border-border/70 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-text">
                        <span>PDF Stamp Size</span>
                        <span className="text-emerald-600 font-mono">{Math.round((formData.stampScale || 1.0) * 100)}% ({(22 * (formData.stampScale || 1.0)).toFixed(1)}mm)</span>
                      </div>
                      <input
                        type="range"
                        min="0.6"
                        max="1.6"
                        step="0.05"
                        value={formData.stampScale || 1.0}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setFormData(prev => ({ ...prev, stampScale: val }));
                          updateSettings({ stampScale: val });
                        }}
                        className="w-full h-1.5 bg-surface rounded-lg appearance-none cursor-pointer accent-emerald-600"
                      />
                      <div className="flex justify-between text-[9px] text-text-muted">
                        <span>Compact (60%)</span>
                        <span>Default (100%)</span>
                        <span>Large (160%)</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* --- Document Footer Live Preview --- */}
              <div className="p-5 sm:p-6 rounded-3xl bg-surface2/40 border border-border space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-text flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span>Live Document Print Preview (Marksheet & Receipt Validation)</span>
                  </div>
                  <span className="text-[10px] font-bold text-text-secondary">Real-time Layout</span>
                </div>

                <div className="bg-white dark:bg-surface border border-border/80 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
                  {/* Left: School Stamp */}
                  <div className="flex flex-col items-center gap-2 text-center">
                    <div className="w-20 h-20 rounded-2xl border border-dashed border-border/80 flex items-center justify-center p-1 bg-surface2/30">
                      {formData.schoolStamp ? (
                        <img src={formData.schoolStamp} alt="Seal Preview" className="max-h-full max-w-full object-contain" style={{ mixBlendMode: 'multiply' }} />
                      ) : (
                        <span className="text-[10px] text-text-secondary italic">Stamp Area</span>
                      )}
                    </div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-text-secondary">
                      [ Official Institute Seal ]
                    </div>
                  </div>

                  {/* Right: Principal Signature */}
                  <div className="flex flex-col items-center gap-1.5 text-center sm:text-right sm:items-end">
                    <div className="h-14 w-44 flex items-center justify-center sm:justify-end">
                      {formData.principalSignature ? (
                        <img src={formData.principalSignature} alt="Sign Preview" className="max-h-full object-contain" />
                      ) : (
                        <span className="text-[10px] text-text-secondary italic">Signature Area</span>
                      )}
                    </div>
                    <div className="w-44 border-t border-text/40 pt-1">
                      <div className="text-xs font-bold text-text leading-tight">
                        {formData.principalName || 'Principal / Administrator'}
                      </div>
                      <div className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">
                        Authorized Signatory
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* === SECTION: SCHOOL CAMPUS GPS & GEOFENCE === */}
          {activeSection === 'geofence' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
                
                {/* Section Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
                  <div>
                    <h2 className="text-base font-bold text-text flex items-center gap-2">
                      <MapPin className="w-5 h-5 text-indigo-600" />
                      <span>School Campus GPS &amp; Geofence Boundary</span>
                    </h2>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Set campus GPS coordinates and allowed perimeter radius. Restricts teacher attendance to within school grounds.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {formData.campusLatitude && formData.campusLongitude ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>GPS Active ({formData.geofenceRadiusMeters || 300}m)</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        <AlertCircle className="w-3.5 h-3.5" />
                        <span>Coordinates Not Set</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Live Campus Coordinates & Google Maps Link Preview */}
                <div className="bg-gradient-to-br from-indigo-50/60 via-slate-50 to-blue-50/40 p-5 rounded-2xl border border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center flex-shrink-0 shadow-md shadow-indigo-600/20">
                      <Navigation className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">Configured Campus Location</div>
                      <div className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                        {formData.campusLatitude && formData.campusLongitude
                          ? `${Number(formData.campusLatitude).toFixed(6)}° N, ${Number(formData.campusLongitude).toFixed(6)}° E`
                          : 'Campus GPS Coordinates Not Configured'}
                      </div>
                      <div className="text-xs text-slate-500 font-medium mt-0.5">
                        Perimeter Boundary: <strong className="text-slate-800">{formData.geofenceRadiusMeters || 300} Meters</strong> from campus center
                      </div>
                    </div>
                  </div>

                  {formData.campusLatitude && formData.campusLongitude && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${formData.campusLatitude},${formData.campusLongitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-indigo-700 border border-indigo-200 text-xs font-bold shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Open in Google Maps</span>
                    </a>
                  )}
                </div>

                {/* 1-Click Auto Detect & Paste Coords Tools */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Option A: Auto-Detect GPS */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-border space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-black">
                        1
                      </div>
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Auto-Detect via Device GPS
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500">
                      Stand inside your school campus and tap below to fetch exact GPS satellite coordinates with 1 click.
                    </p>
                    <button
                      type="button"
                      disabled={isDetectingGps}
                      onClick={() => {
                        if (typeof window === 'undefined' || !navigator.geolocation) {
                          showToast('Geolocation is not supported by your browser.', 'error');
                          return;
                        }
                        setIsDetectingGps(true);
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            const lat = parseFloat(pos.coords.latitude.toFixed(6));
                            const lng = parseFloat(pos.coords.longitude.toFixed(6));
                            const accuracy = Math.round(pos.coords.accuracy || 0);

                            setFormData(prev => ({
                              ...prev,
                              campusLatitude: lat,
                              campusLongitude: lng,
                              latitude: lat,
                              longitude: lng
                            }));
                            setCombinedCoordsInput(`${lat}, ${lng}`);
                            setIsDetectingGps(false);
                            showToast(`GPS Location Detected! Lat: ${lat}, Lng: ${lng} (±${accuracy}m)`, 'success');
                          },
                          (err) => {
                            setIsDetectingGps(false);
                            showToast('Could not fetch GPS location: ' + err.message, 'error');
                          },
                          { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
                        );
                      }}
                      className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isDetectingGps ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Acquiring High-Accuracy GPS...</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-4 h-4" />
                          <span>Detect &amp; Set Campus GPS Location</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Option B: Paste Google Maps Link or Decimals */}
                  <div className="p-4 sm:p-5 rounded-2xl bg-white border border-border space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-black">
                        2
                      </div>
                      <h4 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                        Paste Coordinates or Maps URL
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500">
                      Paste a Google Maps share link, or comma-separated decimals (e.g. <code>26.065489, 84.371769</code>).
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={combinedCoordsInput}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCombinedCoordsInput(val);
                          const text = String(val || '').trim();
                          let parsed = null;
                          const urlMatch = text.match(/[@?&]q?=([+-]?\d+\.?\d*),([+-]?\d+\.?\d*)/);
                          if (urlMatch) {
                            const lat = parseFloat(urlMatch[1]);
                            const lng = parseFloat(urlMatch[2]);
                            if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                              parsed = { lat, lng };
                            }
                          }
                          if (!parsed) {
                            const decMatch = text.match(/([+-]?\d+\.?\d*)\s*[,;\s]\s*([+-]?\d+\.?\d*)/);
                            if (decMatch) {
                              const lat = parseFloat(decMatch[1]);
                              const lng = parseFloat(decMatch[2]);
                              if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                                parsed = { lat, lng };
                              }
                            }
                          }
                          if (parsed) {
                            setFormData(prev => ({
                              ...prev,
                              campusLatitude: parsed.lat,
                              campusLongitude: parsed.lng,
                              latitude: parsed.lat,
                              longitude: parsed.lng
                            }));
                            showToast(`Extracted: Lat ${parsed.lat.toFixed(6)}, Lng ${parsed.lng.toFixed(6)}`, 'info');
                          }
                        }}
                        placeholder="Paste Google Maps URL or 26.065, 84.371..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-border text-xs text-slate-900 font-mono focus:outline-none focus:border-indigo-600"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.clipboard) {
                            navigator.clipboard.readText().then(text => {
                              if (text) {
                                setCombinedCoordsInput(text);
                                const trimmed = String(text || '').trim();
                                let parsed = null;
                                const urlMatch = trimmed.match(/[@?&]q?=([+-]?\d+\.?\d*),([+-]?\d+\.?\d*)/);
                                if (urlMatch) {
                                  const lat = parseFloat(urlMatch[1]);
                                  const lng = parseFloat(urlMatch[2]);
                                  if (!isNaN(lat) && !isNaN(lng)) parsed = { lat, lng };
                                }
                                if (!parsed) {
                                  const decMatch = trimmed.match(/([+-]?\d+\.?\d*)\s*[,;\s]\s*([+-]?\d+\.?\d*)/);
                                  if (decMatch) {
                                    const lat = parseFloat(decMatch[1]);
                                    const lng = parseFloat(decMatch[2]);
                                    if (!isNaN(lat) && !isNaN(lng)) parsed = { lat, lng };
                                  }
                                }
                                if (parsed) {
                                  setFormData(prev => ({
                                    ...prev,
                                    campusLatitude: parsed.lat,
                                    campusLongitude: parsed.lng,
                                    latitude: parsed.lat,
                                    longitude: parsed.lng
                                  }));
                                  showToast(`Pasted Coordinates: ${parsed.lat.toFixed(6)}, ${parsed.lng.toFixed(6)}`, 'success');
                                } else {
                                  showToast('Clipboard does not contain valid GPS coordinates or Maps link.', 'warning');
                                }
                              }
                            });
                          }
                        }}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold border border-border cursor-pointer transition-all"
                      >
                        Paste
                      </button>
                    </div>
                  </div>
                </div>

                {/* Form Fields: Latitude, Longitude */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Campus Latitude (अक्षांश) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formData.campusLatitude}
                      onChange={(e) => setFormData(prev => ({ ...prev, campusLatitude: e.target.value, latitude: e.target.value }))}
                      placeholder="e.g. 26.065489"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-border text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600 shadow-2xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      Campus Longitude (देशांतर) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={formData.campusLongitude}
                      onChange={(e) => setFormData(prev => ({ ...prev, campusLongitude: e.target.value, longitude: e.target.value }))}
                      placeholder="e.g. 84.371769"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-border text-xs font-bold text-slate-900 focus:outline-none focus:border-indigo-600 shadow-2xs font-mono"
                    />
                  </div>
                </div>

                {/* Perimeter Radius Selector */}
                <div className="space-y-3 pt-3 border-t border-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-slate-900">
                        Allowed Perimeter Radius (परिधि सीमा)
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Maximum distance allowed from campus center for teachers to punch in.
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-black">
                      {formData.geofenceRadiusMeters || 300} Meters
                    </span>
                  </div>

                  {/* Radius Preset Pills */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {[
                      { r: 50, label: '50m (Single Building)' },
                      { r: 100, label: '100m (Compact)' },
                      { r: 200, label: '200m (Standard)' },
                      { r: 300, label: '300m (Recommended)' },
                      { r: 500, label: '500m (Large Campus)' },
                      { r: 1000, label: '1000m (Rural Boundary)' }
                    ].map(p => {
                      const isSelected = Number(formData.geofenceRadiusMeters || 300) === p.r;
                      return (
                        <button
                          key={p.r}
                          type="button"
                          onClick={() => setFormData(prev => ({ ...prev, geofenceRadiusMeters: p.r }))}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-border'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Range Slider */}
                  <input
                    type="range"
                    min="50"
                    max="1500"
                    step="25"
                    value={formData.geofenceRadiusMeters || 300}
                    onChange={(e) => setFormData(prev => ({ ...prev, geofenceRadiusMeters: Number(e.target.value) }))}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>

                {/* Geofence Enforcement Switch */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-border flex items-center justify-between gap-4">
                  <div>
                    <label className="text-xs font-extrabold text-slate-900 block">
                      Enforce Geofence Verification for Teacher Attendance
                    </label>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      When enabled, faculty members can only punch in when their live device GPS is physically within the {formData.geofenceRadiusMeters || 300}m campus radius.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                    <input
                      type="checkbox"
                      checked={formData.geofenceEnabled !== false}
                      onChange={(e) => setFormData(prev => ({ ...prev, geofenceEnabled: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>

                {/* Live Distance Testing Sandbox */}
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 to-indigo-950 text-white space-y-3 shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Interactive Distance Sandbox</span>
                      </h4>
                      <p className="text-xs text-slate-300 mt-0.5">
                        Test your current physical distance from school center to preview geofence validation.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isTestingDistance}
                      onClick={() => {
                        const targetLat = parseFloat(formData.campusLatitude);
                        const targetLng = parseFloat(formData.campusLongitude);
                        if (isNaN(targetLat) || isNaN(targetLng)) {
                          showToast('Please set campus latitude & longitude first.', 'warning');
                          return;
                        }
                        if (typeof window === 'undefined' || !navigator.geolocation) {
                          showToast('Geolocation is not supported by your browser.', 'error');
                          return;
                        }
                        setIsTestingDistance(true);
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            const userLat = pos.coords.latitude;
                            const userLng = pos.coords.longitude;
                            const R = 6371000;
                            const dLat = (targetLat - userLat) * (Math.PI / 180);
                            const dLon = (targetLng - userLng) * (Math.PI / 180);
                            const a =
                              Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                              Math.cos(userLat * (Math.PI / 180)) * Math.cos(targetLat * (Math.PI / 180)) *
                              Math.sin(dLon / 2) * Math.sin(dLon / 2);
                            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                            const distance = Math.round(R * c);
                            const radius = Number(formData.geofenceRadiusMeters || 300);
                            const isInside = distance <= radius;

                            setDistanceTestResult({
                              distance,
                              radius,
                              isInside,
                              userLat: userLat.toFixed(6),
                              userLng: userLng.toFixed(6)
                            });
                            setIsTestingDistance(false);
                          },
                          (err) => {
                            setIsTestingDistance(false);
                            showToast('Distance test failed: ' + err.message, 'error');
                          },
                          { enableHighAccuracy: true, timeout: 10000 }
                        );
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto disabled:opacity-50"
                    >
                      {isTestingDistance ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Testing GPS...</span>
                        </>
                      ) : (
                        <>
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Test My Current Distance</span>
                        </>
                      )}
                    </button>
                  </div>

                  {distanceTestResult && (
                    <div className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-3 ${
                      distanceTestResult.isInside
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400 text-rose-200'
                    }`}>
                      <div className="flex items-center gap-2">
                        {distanceTestResult.isInside ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                        )}
                        <span>
                          {distanceTestResult.isInside
                            ? `✓ Inside Perimeter! You are ${distanceTestResult.distance}m away (Allowed: ${distanceTestResult.radius}m). Attendance verification will PASS.`
                            : `⚠️ Outside Perimeter! You are ${distanceTestResult.distance}m away from school. Attendance must be marked within ${distanceTestResult.radius}m.`}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono opacity-80 flex-shrink-0 hidden sm:inline">
                        {distanceTestResult.userLat}, {distanceTestResult.userLng}
                      </span>
                    </div>
                  )}
                </div>

                {/* Save CTA */}
                <div className="flex justify-end pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => {
                      handleSubmit();
                      showToast('School Campus GPS &amp; Geofence saved successfully!', 'success');
                    }}
                    className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Geofence Settings</span>
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* === SECTION 2: ACADEMIC & CLASSES === */}
          {activeSection === 'academic' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <GraduationCap className="w-5 h-5 text-primary" />
                    <span>Academic Sessions, Classes & Courses</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Define active academic sessions, enrolled classes, sections and computer vocational batches.
                  </p>
                </div>
              </div>

              {/* ─── Admissions & Academic Session Control ─── */}
              <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-surface to-surface2 border-2 border-primary/20 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                      <GraduationCap className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-text">Admission Banner &amp; Session Management</h3>
                      <p className="text-[11px] text-text-secondary">Control website admission banner, active session, and target classes in real time.</p>
                    </div>
                  </div>
                  {/* Live Status Badge */}
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${formData.isAdmissionOpen !== false ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30' : 'bg-rose-500/15 text-rose-600 border border-rose-500/30'}`}>
                    <span className={`w-2 h-2 rounded-full ${formData.isAdmissionOpen !== false ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                    {formData.isAdmissionOpen !== false ? 'Admissions Active on Website' : 'Admissions Closed (Evergreen Banner)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* 1. Admission Toggle */}
                  <div className="p-4 rounded-xl bg-white dark:bg-surface border border-border space-y-2">
                    <label className="text-xs font-bold text-text flex items-center justify-between">
                      <span>Admission Status</span>
                      <span className="text-[10px] text-text-muted">Website Banner</span>
                    </label>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const nextState = formData.isAdmissionOpen === false ? true : false;
                          setFormData({ ...formData, isAdmissionOpen: nextState });
                          updateSettings({ isAdmissionOpen: nextState });
                          showToast(nextState ? '✓ Admissions OPEN marked on website banner' : '✓ Admissions CLOSED. Banner switched to evergreen campus mode', 'success');
                        }}
                        className={`w-full py-2.5 px-4 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          formData.isAdmissionOpen !== false
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md'
                            : 'bg-rose-600 hover:bg-rose-700 text-white shadow-md'
                        }`}
                      >
                        {formData.isAdmissionOpen !== false ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Admissions: OPEN</span>
                          </>
                        ) : (
                          <>
                            <X className="w-4 h-4" />
                            <span>Admissions: CLOSED</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-[10px] text-text-secondary leading-tight">
                      {formData.isAdmissionOpen !== false
                        ? 'Website banner par "Admissions Open" badge aur registration button dikh raha hai.'
                        : 'Website banner se "Admissions Open" text hat gaya hai, clean school photo dikhegi.'}
                    </p>
                  </div>

                  {/* 2. Academic Session */}
                  <div className="p-4 rounded-xl bg-white dark:bg-surface border border-border space-y-2">
                    <label className="text-xs font-bold text-text">Active Academic Session</label>
                    <div className="pt-1">
                      <select
                        value={formData.currentSession || formData.academicYear || '2026-27'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setFormData({ ...formData, currentSession: val, academicYear: val });
                          updateSettings({ currentSession: val, academicYear: val });
                          showToast(`Academic session set to ${val}`, 'success');
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-text text-xs font-bold focus:outline-hidden focus:border-primary"
                      >
                        <option value="2025-26">Session 2025-26</option>
                        <option value="2026-27">Session 2026-27 (Current)</option>
                        <option value="2027-28">Session 2027-28</option>
                        <option value="2028-29">Session 2028-29</option>
                        <option value="2029-30">Session 2029-30</option>
                      </select>
                    </div>
                    <p className="text-[10px] text-text-secondary leading-tight">
                      Banner, ID cards, admit cards, aur receipts par yahi session automatically aayega.
                    </p>
                  </div>

                  {/* 3. Admission Classes Text */}
                  <div className="p-4 rounded-xl bg-white dark:bg-surface border border-border space-y-2">
                    <label className="text-xs font-bold text-text">Target Admission Classes</label>
                    <div className="pt-1">
                      <input
                        type="text"
                        value={formData.admissionClasses || 'For Classes Nursery to 8th'}
                        onChange={(e) => {
                          setFormData({ ...formData, admissionClasses: e.target.value });
                        }}
                        onBlur={() => {
                          updateSettings({ admissionClasses: formData.admissionClasses });
                          showToast('✓ Admission classes text saved', 'success');
                        }}
                        placeholder="e.g. For Classes Nursery to 8th"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-surface text-text text-xs font-semibold focus:outline-hidden focus:border-primary"
                      />
                    </div>
                    <p className="text-[10px] text-text-secondary leading-tight">
                      Banner par "Nursery to 8th" ki jagah yahi text display hoga.
                    </p>
                  </div>
                </div>
              </div>

              {/* Class Management */}
              <div className="space-y-3">
                <label className="text-xs font-bold text-text flex items-center justify-between">
                  <span>Enrolled Standard Classes</span>
                  <span className="text-[11px] text-text-secondary font-normal">{(formData.classes || formData.schoolClasses || []).length} Classes configured</span>
                </label>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addClass(); } }}
                    placeholder="e.g. Pre-Nursery, 10th-B"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs focus:outline-hidden focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={addClass}
                    className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Class</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1 max-h-56 overflow-y-auto p-1">
                  {(formData.classes || formData.schoolClasses || []).map((cls) => (
                    <span
                      key={cls}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface2 border border-border text-xs font-bold text-text shadow-2xs group"
                    >
                      <span>{cls}</span>
                      <button
                        type="button"
                        onClick={() => removeClass(cls)}
                        className="text-text-secondary hover:text-red-500 cursor-pointer p-0.5 rounded-md transition-colors"
                        title="Remove Class"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Computer Courses */}
              <div className="border-t border-border pt-4 space-y-3">
                <label className="text-xs font-bold text-text flex items-center justify-between">
                  <span>Vocational & Computer Courses</span>
                  <span className="text-[11px] text-text-secondary font-normal">{(formData.courses || formData.computerCourses || []).length} Courses</span>
                </label>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCourseName}
                    onChange={(e) => setNewCourseName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCourse(); } }}
                    placeholder="e.g. ADCA (12 Months), Python AI"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-border bg-white dark:bg-surface text-text text-xs focus:outline-hidden focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={addCourse}
                    className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Course</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 pt-1 max-h-56 overflow-y-auto p-1">
                  {(formData.courses || formData.computerCourses || []).map((crs) => (
                    <span
                      key={crs}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface2 border border-border text-xs font-bold text-text shadow-2xs group"
                    >
                      <span>{crs}</span>
                      <button
                        type="button"
                        onClick={() => removeCourse(crs)}
                        className="text-text-secondary hover:text-red-500 cursor-pointer p-0.5 rounded-md transition-colors"
                        title="Remove Course"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* === SECTION 3: LANGUAGE / भाषा === */}
          {activeSection === 'language' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <Languages className="w-5 h-5 text-primary" />
                    <span>{formData.appLanguage === 'hi' ? 'पोर्टल प्रदर्शन भाषा' : 'System Display Language'}</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Select your preferred interface language for teacher and principal views.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setFormData({ ...formData, appLanguage: 'en' });
                    updateSettings({ appLanguage: 'en' });
                    showToast('Display language switched to English', 'success');
                  }}
                  className={`p-5 rounded-2xl border text-left cursor-pointer transition-all flex items-start gap-3.5 ${
                    (formData.appLanguage || 'en') === 'en'
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs'
                      : 'border-border hover:border-primary/40 bg-surface2/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-sm flex-shrink-0">
                    EN
                  </div>
                  <div>
                    <div className="text-sm font-bold text-text flex items-center gap-2">
                      <span>English (Standard)</span>
                      {(formData.appLanguage || 'en') === 'en' && <Check className="w-4 h-4 text-primary" />}
                    </div>
                    <p className="text-xs text-text-secondary mt-1">
                      Full system menus, student certificates, fee receipts, and exports in English.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFormData({ ...formData, appLanguage: 'hi' });
                    updateSettings({ appLanguage: 'hi' });
                    showToast('पोर्टल भाषा हिंदी में सेट हो गई है!', 'success');
                  }}
                  className={`p-5 rounded-2xl border text-left cursor-pointer transition-all flex items-start gap-3.5 ${
                    formData.appLanguage === 'hi'
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs'
                      : 'border-border hover:border-primary/40 bg-surface2/40'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center font-bold text-sm flex-shrink-0">
                    हिं
                  </div>
                  <div>
                    <div className="text-sm font-bold text-text flex items-center gap-2">
                      <span>हिन्दी (Hindi)</span>
                      {formData.appLanguage === 'hi' && <Check className="w-4 h-4 text-primary" />}
                    </div>
                    <p className="text-xs text-text-secondary mt-1">
                      कक्षा, विद्यार्थी सूची, और शिक्षक डैशबोर्ड में हिंदी शब्दों की अनुकूलता।
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}


          {/* === SECTION 6: DATA BACKUP & RESTORE === */}
          {activeSection === 'backup' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <RefreshCw className="w-5 h-5 text-primary" />
                    <span>Database Backup & Data Restoration</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Download full offline snapshot of your school directory or restore from a previous JSON backup.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 rounded-2xl border border-border bg-surface2/40 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Download className="w-5 h-5 text-primary" />
                    <span className="text-sm font-bold text-text">Export Full Database Backup</span>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Downloads an encrypted JSON backup file containing all student records, fee ledger history, and attendance records.
                  </p>
                  <button
                    type="button"
                    onClick={exportAllDataJson}
                    className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download JSON Backup</span>
                  </button>
                </div>

                <div className="p-5 rounded-2xl border border-border bg-surface2/40 space-y-3">
                  <div className="flex items-center gap-2.5">
                    <Upload className="w-5 h-5 text-primary" />
                    <span className="text-sm font-bold text-text">Restore From JSON File</span>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed">
                    Select a previously exported JSON backup file to restore records into your active session.
                  </p>
                  <label className="w-full py-2.5 rounded-xl bg-surface2 hover:bg-border border border-border text-text font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 text-primary" />
                    <span>Select Backup File</span>
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={handleJsonImport}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* === SECTION: SCREEN PIN LOCK & SECURITY === */}
          {activeSection === 'pinlock' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <Lock className="w-5 h-5 text-primary" />
                    <span>Screen PIN Lock & Session Security • सुरक्षा पिन लॉक</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Configure 4-digit security PIN to lock your desk and prevent unauthorized access.
                  </p>
                </div>
              </div>

              {/* Quick Lock Now Banner */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-700 text-white shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="font-extrabold text-sm flex items-center justify-center sm:justify-start gap-2">
                    <Shield className="w-4 h-4 text-emerald-300" />
                    <span>Instant Screen Lock (तुरंत स्क्रीन लॉक करें)</span>
                  </div>
                  <p className="text-xs text-blue-100 leading-relaxed max-w-lg">
                    When stepping away from your computer, lock the portal immediately. Unlocking requires entering your 4-digit PIN.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => lockScreenNow()}
                  className="px-5 py-2.5 rounded-xl bg-white text-blue-800 font-black text-xs shadow-md hover:bg-blue-50 transition-all active:scale-95 cursor-pointer flex items-center gap-2 shrink-0"
                >
                  <Lock className="w-4 h-4 text-blue-800" />
                  <span>Lock Screen Now</span>
                </button>
              </div>

              {/* Change 4-Digit Security PIN Form */}
              <form onSubmit={handleUpdateScreenPin} className="p-6 rounded-2xl border border-border bg-surface2/40 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-text flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-primary" />
                    <span>Change 4-Digit PIN (4-अंकीय सुरक्षा पिन बदलें)</span>
                  </h4>
                  <span className="text-[11px] text-text-muted">Default PIN: 1234</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-text mb-1.5">Current PIN</label>
                    <input
                      type="password"
                      maxLength={4}
                      value={pinCurrent}
                      onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, ''))}
                      placeholder="Current 4-digit PIN"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-border text-xs text-text font-mono font-bold focus:outline-none focus:border-primary text-center tracking-widest"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text mb-1.5">New 4-Digit PIN</label>
                    <input
                      type="password"
                      maxLength={4}
                      value={pinNew}
                      onChange={(e) => setPinNew(e.target.value.replace(/\D/g, ''))}
                      placeholder="New 4-digit PIN"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-border text-xs text-text font-mono font-bold focus:outline-none focus:border-primary text-center tracking-widest"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text mb-1.5">Confirm New PIN</label>
                    <input
                      type="password"
                      maxLength={4}
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
                      placeholder="Repeat 4-digit PIN"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-surface border border-border text-xs text-text font-mono font-bold focus:outline-none focus:border-primary text-center tracking-widest"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Save New Security PIN</span>
                  </button>
                </div>
              </form>

              {/* Auto-Lock Settings */}
              <div className="p-5 rounded-2xl border border-border bg-surface2/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-text flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-primary" />
                      <span>Inactivity Auto-Lock (निष्क्रियता पर स्वतः लॉक)</span>
                    </div>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Automatically locks your screen if no keyboard or mouse activity is detected.
                    </p>
                  </div>
                  <select
                    value={autoLockMins}
                    onChange={(e) => handleAutoLockChange(e.target.value)}
                    className="px-3.5 py-2 rounded-xl bg-surface border border-border text-xs text-text font-bold focus:outline-none focus:border-primary cursor-pointer"
                  >
                    <option value="0">Disabled (Never Lock)</option>
                    <option value="5">After 5 Minutes</option>
                    <option value="15">After 15 Minutes</option>
                    <option value="30">After 30 Minutes</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* === SECTION: HELP & SUPPORT DESK === */}
          {activeSection === 'help' && (
            <div className="bg-white dark:bg-surface border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-border pb-4">
                <div>
                  <h2 className="text-base font-bold text-text flex items-center gap-2">
                    <HelpCircle className="w-5 h-5 text-primary" />
                    <span>Help & Technical Support • सहायता और सहायता केंद्र</span>
                  </h2>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Official hotlines, WhatsApp assistance, instant FAQs, and technical inquiries.
                  </p>
                </div>
              </div>

              {/* Quick Contact Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* 1. Helpline Call */}
                <a
                  href={`tel:${settings.mobile || settings.phone || '9876543210'}`}
                  className="p-5 rounded-2xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 hover:bg-blue-100/50 transition-all flex flex-col justify-between space-y-3 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-blue-950 dark:text-blue-300">Helpline / Principal Hotline</div>
                    <div className="text-sm font-black text-text font-mono mt-0.5">
                      {settings.mobile || settings.phone || '+91 98765 43210'}
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-blue-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>Call Now</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </a>

                {/* 2. WhatsApp Support */}
                <a
                  href={`https://wa.me/91${(settings.mobile || '9876543210').replace(/\D/g, '')}?text=${encodeURIComponent('Hello School Support, I need assistance with the portal.')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-5 rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 hover:bg-emerald-100/50 transition-all flex flex-col justify-between space-y-3 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-emerald-950 dark:text-emerald-300">WhatsApp Help Desk</div>
                    <div className="text-xs text-text-secondary mt-0.5">
                      Chat directly for instant technical solutions
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-emerald-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>Chat on WhatsApp</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </div>
                </a>

                {/* 3. Official Email */}
                <a
                  href={`mailto:${settings.email || 'support@school.com'}?subject=Support%20Inquiry`}
                  className="p-5 rounded-2xl border border-purple-200 dark:border-purple-900/50 bg-purple-50/50 dark:bg-purple-950/20 hover:bg-purple-100/50 transition-all flex flex-col justify-between space-y-3 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-purple-950 dark:text-purple-300">Official Support Email</div>
                    <div className="text-xs text-text font-mono truncate mt-0.5">
                      {settings.email || 'support@school.com'}
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-purple-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>Send Email</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </a>
              </div>

              {/* Searchable FAQ Accordion */}
              <div className="space-y-3 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-sm font-black text-text flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-primary" />
                    <span>Frequently Asked Questions (अक्सर पूछे जाने वाले प्रश्न)</span>
                  </h3>
                  <input
                    type="text"
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    placeholder="Search questions... प्रश्न खोजें"
                    className="px-3.5 py-1.5 rounded-xl bg-surface2 border border-border text-xs text-text focus:outline-none focus:border-primary max-w-xs"
                  />
                </div>

                <div className="space-y-2">
                  {[
                    {
                      q: 'अंकपत्र (Marksheet) पर कक्षा अध्यापक के हस्ताक्षर कैसे आएंगे?',
                      a: 'अध्यापक प्रोफाइल में डिजिटल हस्ताक्षर अपलोड करें। Principal द्वारा शिक्षक को संबंधित कक्षा का "Designated Class Teacher" बनाए जाने पर उस कक्षा के सभी विद्यार्थियों के अंकपत्र पर शिक्षक का हस्ताक्षर स्वतः प्रिंट हो जाएगा।'
                    },
                    {
                      q: 'क्या शिक्षक सभी कक्षाओं के परीक्षा अंक (Enter Marks) दर्ज कर सकते हैं?',
                      a: 'हाँ, यदि Principal ने शिक्षक की प्रोफाइल में "Class Access Permissions" को "All Classes" पर सेट किया है तो वह सभी कक्षाओं में अंक प्रविष्टि कर सकते हैं।'
                    },
                    {
                      q: 'स्क्रीन पिन लॉक (Screen PIN Lock) कैसे काम करता है?',
                      a: 'यह 4-अंकीय त्वरित सुरक्षा लॉक है। आप सेटिंग्स से "Lock Screen Now" दबाकर या ऑटो-लॉक टाइमर सेट करके स्क्रीन लॉक कर सकते हैं। डिफ़ॉल्ट पिन 1234 है जिसे आप कभी भी बदल सकते हैं।'
                    },
                    {
                      q: 'कक्षा 1 से नीचे (Nursery, LKG, UKG) में ग्रेड कैसे दर्ज करें?',
                      a: 'प्री-प्राइमरी कक्षाओं के लिए रिजल्ट प्रविष्टि में "Number vs Grade" टॉगल दिया गया है, जिससे आप अंक अथवा सीधे A+, A, B ग्रेड भर सकते हैं।'
                    },
                    {
                      q: 'छात्रों को अगली कक्षा में पदोन्नति (Promote Students) कैसे करें?',
                      a: 'छात्र प्रबंधन (Students) पेज पर ऊपर "Promote Class" बटन दिया गया है, जिससे किसी भी कक्षा के सभी छात्रों को नए शैक्षणिक सत्र में एक क्लिक में प्रमोट किया जा सकता है।'
                    },
                    {
                      q: 'ऑफलाइन काम करने पर डेटा कब सिंक होता है?',
                      a: 'पोर्टल ऑफलाइन मोड में पूरी तरह काम करता है। इंटरनेट चालू होते ही सभी नए छात्र, उपस्थिति व अंक सुरक्षित क्लाउड डेटाबेस पर रीयल-टाइम में सिंक हो जाते हैं।'
                    }
                  ]
                    .filter(faq => !faqSearch.trim() || faq.q.toLowerCase().includes(faqSearch.toLowerCase()) || faq.a.toLowerCase().includes(faqSearch.toLowerCase()))
                    .map((faq, idx) => {
                      const isExp = expandedFaq === idx;
                      return (
                        <div key={idx} className="rounded-2xl border border-border bg-surface2/30 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setExpandedFaq(isExp ? null : idx)}
                            className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-surface2/60 transition-colors cursor-pointer"
                          >
                            <span className="font-bold text-xs text-text flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] shrink-0">
                                {idx + 1}
                              </span>
                              <span>{faq.q}</span>
                            </span>
                            <ChevronDown className={`w-4 h-4 text-text-secondary transition-transform ${isExp ? 'rotate-180' : ''}`} />
                          </button>
                          {isExp && (
                            <div className="px-4 pb-4 pt-1 text-xs text-text-secondary leading-relaxed border-t border-border/50 bg-white dark:bg-surface">
                              {faq.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Submit Support Query / Ticket Form */}
              <form onSubmit={handleSendSupportTicket} className="p-5 rounded-2xl border border-border bg-surface2/40 space-y-4 pt-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-text flex items-center gap-2">
                    <Send className="w-3.5 h-3.5 text-primary" />
                    <span>Submit Query / Support Ticket (सहायता अनुरोध भेजें)</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => setIsHelpFeedbackOpen(true)}
                    className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                  >
                    Open Full Legal & Help Center →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-text mb-1">Issue Category (समस्या श्रेणी)</label>
                    <select
                      value={supportTicket.category}
                      onChange={(e) => setSupportTicket({ ...supportTicket, category: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl bg-surface border border-border text-xs text-text font-bold focus:outline-none focus:border-primary cursor-pointer"
                    >
                      <option value="Marksheet & Results">Marksheet & Results (अंकपत्र व परीक्षा)</option>
                      <option value="Student Admissions">Student Admissions (छात्र नामांकन)</option>
                      <option value="Fee Ledger & WhatsApp">Fee Ledger & WhatsApp (शुल्क व रसीद)</option>
                      <option value="ID Cards & Admit Cards">ID Cards & Admit Cards (पहचान पत्र)</option>
                      <option value="General Support">General Support (सामान्य सहायता)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text mb-1">Subject (विषय)</label>
                    <input
                      type="text"
                      placeholder="Brief summary of query..."
                      value={supportTicket.subject}
                      onChange={(e) => setSupportTicket({ ...supportTicket, subject: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl bg-surface border border-border text-xs text-text focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-text mb-1">Description (विस्तार से लिखें)</label>
                  <textarea
                    rows={3}
                    placeholder="Describe your question or requirement..."
                    value={supportTicket.message}
                    onChange={(e) => setSupportTicket({ ...supportTicket, message: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-surface border border-border text-xs text-text focus:outline-none focus:border-primary resize-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={supportTicket.submitting}
                    className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{supportTicket.submitting ? 'Submitting...' : 'Submit Support Ticket'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}




        </div>
      </div>

      {/* Recrop Logo Modal */}
      {isLogoCropperOpen && logoToCrop && (
        <ImageCropperModal
          isOpen={isLogoCropperOpen}
          imageSrc={logoToCrop}
          title="Crop & Align Institute Logo"
          initialAspect="1:1"
          onClose={() => setIsLogoCropperOpen(false)}
          onCropComplete={handleLogoCropComplete}
        />
      )}

      {/* Teacher Signature Crop Modal */}
      {isTeacherSigCropperOpen && teacherSigToCrop && (
        <ImageCropperModal
          isOpen={isTeacherSigCropperOpen}
          imageSrc={teacherSigToCrop}
          title="Crop Teacher Signature"
          initialAspect="3:1"
          onClose={() => setIsTeacherSigCropperOpen(false)}
          onCropComplete={async (croppedUrl) => {
            setIsTeacherSigCropperOpen(false);
            setTeacherSignature(croppedUrl);
            showToast('Signature cropped! Click Save to confirm.', 'success');
          }}
        />
      )}

      {/* Recrop Stamp Modal */}
      {isStampCropperOpen && stampToCrop && (
        <ImageCropperModal
          isOpen={isStampCropperOpen}
          imageSrc={stampToCrop}
          title={formData.appLanguage === 'hi' ? 'स्कूल मुहर क्रॉप करें' : 'Crop School Stamp'}
          initialAspect="1:1"
          onClose={() => setIsStampCropperOpen(false)}
          onCropComplete={handleStampCropComplete}
        />
      )}
    </div>
  );
}

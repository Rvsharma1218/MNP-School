'use client';

import React, { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Globe,
  Megaphone,
  Image as ImageIcon,
  Users,
  Star,
  Plus,
  Trash2,
  Edit,
  Save,
  Upload,
  X,
  ArrowRight,
  Radio,
  AlertTriangle,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { getActiveSchoolId, useSchoolStore } from '../lib/store';
import { compressImageFile } from './StudentDocumentsSection';

/** Writes Website CMS array data to schoolDirectory and mirrors to school-level website_content. */
async function syncWebsiteCollectionDoc(dirDocId, contentDocId, items, schoolId) {
  await Promise.all([
    setDoc(doc(db, 'schoolDirectory', dirDocId), { items }, { merge: true }),
    setDoc(doc(db, 'schools', schoolId, 'website_content', contentDocId), { items }, { merge: true }).catch(() => {}),
  ]);
}

export default function WebsiteCmsView() {
  const { showToast, navigate } = useSchoolStore();
  const schoolId = getActiveSchoolId() || 'SCHOOL_007';

  const [activeTab, setActiveTab] = useState('banners'); // banners | gallery | leadership | reviews

  const [config, setConfig] = useState({
    admissionBanner: { isAdmissionOpen: true, headline: '', headlineHi: '', subheadline: '', subheadlineHi: '', session: '2026-27', classes: 'Nursery to 8th', tagText: '', phone: '', whatsapp: '' },
    flashNotice: { enabled: false, badge: 'FLASH NOTICE', badgeHi: 'नवीन सूचना', text: '', textHi: '' },
    popupAlert: { enabled: false, badge: 'SCHOOL ANNOUNCEMENT', title: 'Official Notice', message: '', messageHi: '', actionText: 'Apply Online →' },
  });
  const [galleryItems, setGalleryItems] = useState([]);
  const [leadershipItems, setLeadershipItems] = useState([]);
  const [reviewItems, setReviewItems] = useState([]);

  // Add/Edit Modals
  const [galleryModal, setGalleryModal] = useState(null); // { index: number|null, data: {} }
  const [leaderModal, setLeaderModal] = useState(null);
  const [reviewModal, setReviewModal] = useState(null);

  useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, 'schoolDirectory', 'website_config'), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        setConfig((prev) => ({
          admissionBanner: { ...prev.admissionBanner, ...(d.admissionBanner || {}) },
          flashNotice: { ...prev.flashNotice, ...(d.flashNotice || {}) },
          popupAlert: { ...prev.popupAlert, ...(d.popupAlert || {}) },
        }));
      }
    });
    const unsubGallery = onSnapshot(doc(db, 'schoolDirectory', 'website_gallery'), (snap) => {
      const items = snap.exists() ? snap.data()?.items : [];
      setGalleryItems(Array.isArray(items) ? items : []);
    });
    const unsubLeader = onSnapshot(doc(db, 'schoolDirectory', 'website_leadership'), (snap) => {
      const items = snap.exists() ? snap.data()?.items : [];
      setLeadershipItems(Array.isArray(items) ? items : []);
    });
    const unsubReviews = onSnapshot(doc(db, 'schoolDirectory', 'website_reviews'), (snap) => {
      const items = snap.exists() ? snap.data()?.items : [];
      setReviewItems(Array.isArray(items) ? items : []);
    });
    return () => {
      unsubConfig();
      unsubGallery();
      unsubLeader();
      unsubReviews();
    };
  }, []);

  const saveConfigSection = async (key, value, label) => {
    try {
      await setDoc(
        doc(db, 'schoolDirectory', 'website_config'),
        { [key]: { ...value, updatedAt: serverTimestamp() } },
        { merge: true }
      );
      showToast(`${label} updated live on website!`, 'success');
    } catch (err) {
      showToast(`Failed to save ${label}: ${err.message}`, 'error');
    }
  };

  const handleSaveGalleryItem = async (e) => {
    e.preventDefault();
    if (!galleryModal) return;
    const { index, data } = galleryModal;
    if (!data.imageUrl?.trim()) {
      showToast('Please upload a photo or paste an Image URL.', 'error');
      return;
    }
    const item = {
      id: data.id || `gal_${Date.now()}`,
      title: (data.title || '').trim() || 'Campus Photo',
      titleEn: (data.title || '').trim() || 'Campus Photo',
      titleHi: (data.titleHi || '').trim(),
      description: (data.description || '').trim(),
      descriptionEn: (data.description || '').trim(),
      descriptionHi: (data.descriptionHi || '').trim(),
      category: (data.category || 'campus').trim().toLowerCase(),
      imageUrl: data.imageUrl.trim(),
      date: data.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    const next = [...galleryItems];
    if (index !== null && index >= 0) next[index] = item;
    else next.unshift(item);

    try {
      await syncWebsiteCollectionDoc('website_gallery', 'gallery', next, schoolId);
      setGalleryModal(null);
      showToast('Website gallery updated live!', 'success');
    } catch (err) {
      showToast(`Gallery save failed: ${err.message}`, 'error');
    }
  };

  const handleDeleteGalleryItem = async (idx) => {
    if (!window.confirm('Delete this photo from the public website gallery?')) return;
    try {
      await syncWebsiteCollectionDoc('website_gallery', 'gallery', galleryItems.filter((_, i) => i !== idx), schoolId);
      showToast('Photo removed from website gallery.', 'success');
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  const handleSaveLeader = async (e) => {
    e.preventDefault();
    if (!leaderModal) return;
    const { index, data } = leaderModal;
    if (!data.name?.trim()) {
      showToast('Please enter member name.', 'error');
      return;
    }
    const item = {
      id: data.id || `lead_${Date.now()}`,
      name: data.name.trim(),
      nameHi: (data.nameHi || '').trim(),
      role: (data.role || '').trim(),
      roleHi: (data.roleHi || '').trim(),
      subtitle: (data.subtitle || '').trim(),
      subtitleHi: (data.subtitleHi || '').trim(),
      photoUrl: (data.photoUrl || '').trim(),
      avatarUrl: (data.photoUrl || '').trim(),
      bio: (data.bio || '').trim(),
      bioHi: (data.bioHi || '').trim(),
      footerText: (data.footerText || '').trim(),
    };
    const next = [...leadershipItems];
    if (index !== null && index >= 0) next[index] = item;
    else next.push(item);

    try {
      await syncWebsiteCollectionDoc('website_leadership', 'leadership', next, schoolId);
      setLeaderModal(null);
      showToast('Leadership profile updated live!', 'success');
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error');
    }
  };

  const handleDeleteLeader = async (idx) => {
    if (!window.confirm('Remove this leadership profile from the public website?')) return;
    try {
      await syncWebsiteCollectionDoc('website_leadership', 'leadership', leadershipItems.filter((_, i) => i !== idx), schoolId);
      showToast('Profile removed.', 'success');
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewModal) return;
    const { index, data } = reviewModal;
    if (!data.authorName?.trim() || !data.text?.trim()) {
      showToast('Please fill parent name and review text.', 'error');
      return;
    }
    const item = {
      id: data.id || `rev_${Date.now()}`,
      authorName: data.authorName.trim(),
      authorNameHi: (data.authorNameHi || '').trim(),
      relation: (data.relation || 'Parent').trim(),
      relationHi: (data.relationHi || '').trim(),
      rating: Number(data.rating) || 5,
      text: data.text.trim(),
      textHi: (data.textHi || '').trim(),
      date: data.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    const next = [...reviewItems];
    if (index !== null && index >= 0) next[index] = item;
    else next.unshift(item);

    try {
      await syncWebsiteCollectionDoc('website_reviews', 'reviews', next, schoolId);
      setReviewModal(null);
      showToast('Review published on website!', 'success');
    } catch (err) {
      showToast(`Save failed: ${err.message}`, 'error');
    }
  };

  const handleDeleteReview = async (idx) => {
    if (!window.confirm('Delete this review from the public website?')) return;
    try {
      await syncWebsiteCollectionDoc('website_reviews', 'reviews', reviewItems.filter((_, i) => i !== idx), schoolId);
      showToast('Review removed.', 'success');
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-text flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-amber-500/15 text-amber-600">
              <Globe className="w-5 h-5" />
            </span>
            <span>Live Website CMS Manager</span>
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Update website banners, flash news ticker, popup alerts, gallery photos, leadership &amp; reviews in real time
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/notices')}
          className="px-4 py-2 rounded-xl bg-surface2 hover:bg-border text-text font-bold text-xs flex items-center gap-1.5 border border-border cursor-pointer self-start"
        >
          <Megaphone className="w-4 h-4 text-primary" />
          <span>Manage Website Notices</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-card border border-border">
        {[
          { id: 'banners', label: 'Banners & Alerts', icon: Radio },
          { id: 'gallery', label: `Gallery (${galleryItems.length})`, icon: ImageIcon },
          { id: 'leadership', label: `Leadership (${leadershipItems.length})`, icon: Users },
          { id: 'reviews', label: `Reviews (${reviewItems.length})`, icon: Star },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-all ${
                active ? 'bg-primary text-white shadow-sm' : 'text-text-secondary hover:bg-surface2'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: BANNERS & ALERTS */}
      {activeTab === 'banners' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Admission Banner */}
          <div className="p-5 rounded-2xl bg-card border border-border space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm text-text">Admission Banner</h3>
              <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!config.admissionBanner.isAdmissionOpen}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, admissionBanner: { ...c.admissionBanner, isAdmissionOpen: e.target.checked } }))
                  }
                />
                <span>Open</span>
              </label>
            </div>
            <input
              placeholder="Headline (English)"
              value={config.admissionBanner.headline || ''}
              onChange={(e) => setConfig((c) => ({ ...c, admissionBanner: { ...c.admissionBanner, headline: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <input
              placeholder="Headline (Hindi)"
              value={config.admissionBanner.headlineHi || ''}
              onChange={(e) => setConfig((c) => ({ ...c, admissionBanner: { ...c.admissionBanner, headlineHi: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <input
              placeholder="Session (e.g. 2026-27)"
              value={config.admissionBanner.session || ''}
              onChange={(e) => setConfig((c) => ({ ...c, admissionBanner: { ...c.admissionBanner, session: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <input
              placeholder="Classes (e.g. Nursery to 8th)"
              value={config.admissionBanner.classes || ''}
              onChange={(e) => setConfig((c) => ({ ...c, admissionBanner: { ...c.admissionBanner, classes: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <button
              type="button"
              onClick={() => saveConfigSection('admissionBanner', config.admissionBanner, 'Admission Banner')}
              className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Publish Banner</span>
            </button>
          </div>

          {/* Flash News Ticker */}
          <div className="p-5 rounded-2xl bg-card border border-border space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm text-text">Flash News Ticker</h3>
              <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!config.flashNotice.enabled}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, flashNotice: { ...c.flashNotice, enabled: e.target.checked } }))
                  }
                />
                <span>Enabled</span>
              </label>
            </div>
            <input
              placeholder="Badge (e.g. FLASH NOTICE)"
              value={config.flashNotice.badge || ''}
              onChange={(e) => setConfig((c) => ({ ...c, flashNotice: { ...c.flashNotice, badge: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <textarea
              rows={2}
              placeholder="Ticker Announcement (English)"
              value={config.flashNotice.text || ''}
              onChange={(e) => setConfig((c) => ({ ...c, flashNotice: { ...c.flashNotice, text: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <textarea
              rows={2}
              placeholder="Ticker Announcement (Hindi)"
              value={config.flashNotice.textHi || ''}
              onChange={(e) => setConfig((c) => ({ ...c, flashNotice: { ...c.flashNotice, textHi: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <button
              type="button"
              onClick={() => saveConfigSection('flashNotice', config.flashNotice, 'Flash News Ticker')}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Publish Ticker</span>
            </button>
          </div>

          {/* Emergency Popup Alert */}
          <div className="p-5 rounded-2xl bg-card border border-border space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm text-text flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-500" />
                <span>Popup Alert</span>
              </h3>
              <label className="flex items-center gap-1.5 font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!config.popupAlert.enabled}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, popupAlert: { ...c.popupAlert, enabled: e.target.checked } }))
                  }
                />
                <span>Enabled</span>
              </label>
            </div>
            <input
              placeholder="Popup Title"
              value={config.popupAlert.title || ''}
              onChange={(e) => setConfig((c) => ({ ...c, popupAlert: { ...c.popupAlert, title: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <textarea
              rows={2}
              placeholder="Message (English)"
              value={config.popupAlert.message || ''}
              onChange={(e) => setConfig((c) => ({ ...c, popupAlert: { ...c.popupAlert, message: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <textarea
              rows={2}
              placeholder="Message (Hindi)"
              value={config.popupAlert.messageHi || ''}
              onChange={(e) => setConfig((c) => ({ ...c, popupAlert: { ...c.popupAlert, messageHi: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <button
              type="button"
              onClick={() => saveConfigSection('popupAlert', config.popupAlert, 'Popup Alert')}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Publish Popup</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: GALLERY */}
      {activeTab === 'gallery' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setGalleryModal({ index: null, data: { title: '', titleHi: '', category: 'campus', imageUrl: '', description: '' } })}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Gallery Photo</span>
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {galleryItems.map((item, idx) => (
              <div key={item.id || idx} className="rounded-2xl bg-card border border-border overflow-hidden flex flex-col">
                <img src={item.imageUrl || item.src} alt={item.title} className="w-full h-40 object-cover bg-slate-900" />
                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-bold uppercase">{item.category || 'campus'}</span>
                    <div className="font-bold text-xs text-text mt-1 truncate">{item.title}</div>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setGalleryModal({ index: idx, data: { ...item } })}
                      className="p-1.5 rounded-lg bg-surface2 hover:bg-border text-text cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGalleryItem(idx)}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LEADERSHIP */}
      {activeTab === 'leadership' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setLeaderModal({ index: null, data: { name: '', nameHi: '', role: '', roleHi: '', subtitle: '', photoUrl: '', bio: '' } })}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Leadership Profile</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {leadershipItems.map((m, idx) => (
              <div key={m.id || idx} className="p-4 rounded-2xl bg-card border border-border flex gap-3 items-start">
                <img
                  src={m.photoUrl || m.avatarUrl || '/logo.png'}
                  alt={m.name}
                  className="w-14 h-14 rounded-xl object-cover border border-border flex-shrink-0 bg-surface2"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-text truncate">{m.name}</div>
                  <div className="text-[11px] font-semibold text-primary truncate">{m.role}</div>
                  <p className="text-[11px] text-text-secondary line-clamp-2 mt-1">{m.bio}</p>
                  <div className="flex justify-end gap-1.5 mt-2">
                    <button type="button" onClick={() => setLeaderModal({ index: idx, data: { ...m } })} className="p-1.5 rounded-lg bg-surface2 hover:bg-border text-text cursor-pointer"><Edit className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleDeleteLeader(idx)} className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: REVIEWS */}
      {activeTab === 'reviews' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setReviewModal({ index: null, data: { authorName: '', relation: 'Parent', rating: 5, text: '' } })}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Parent Review</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviewItems.map((rev, idx) => (
              <div key={rev.id || idx} className="p-4 rounded-2xl bg-card border border-border space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-text">{rev.authorName}</div>
                    <div className="text-[11px] text-text-secondary">{rev.relation} • {'★'.repeat(Number(rev.rating) || 5)}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setReviewModal({ index: idx, data: { ...rev } })} className="p-1.5 rounded-lg bg-surface2 hover:bg-border text-text cursor-pointer"><Edit className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleDeleteReview(idx)} className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">&ldquo;{rev.text}&rdquo;</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gallery Modal */}
      {galleryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form onSubmit={handleSaveGalleryItem} className="bg-card border border-border rounded-2xl max-w-md w-full p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 className="font-bold text-sm text-text">{galleryModal.index !== null ? 'Edit Gallery Photo' : 'Add Gallery Photo'}</h3>
              <button type="button" onClick={() => setGalleryModal(null)} className="p-1 rounded-lg bg-surface2 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input
              placeholder="Title (English) *"
              value={galleryModal.data.title || ''}
              onChange={(e) => setGalleryModal((m) => ({ ...m, data: { ...m.data, title: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
              required
            />
            <input
              placeholder="Category (campus, sports, events, class, projects)"
              value={galleryModal.data.category || ''}
              onChange={(e) => setGalleryModal((m) => ({ ...m, data: { ...m.data, category: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <input
              placeholder="Image URL (or upload file below)"
              value={galleryModal.data.imageUrl || ''}
              onChange={(e) => setGalleryModal((m) => ({ ...m, data: { ...m.data, imageUrl: e.target.value } }))}
              className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Photo File</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    compressImageFile(file, (url) => setGalleryModal((m) => ({ ...m, data: { ...m.data, imageUrl: url } })), (msg) => showToast(msg, 'error'));
                  }
                }}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setGalleryModal(null)} className="px-4 py-2 rounded-xl bg-surface2 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Save Photo</button>
            </div>
          </form>
        </div>
      )}

      {/* Leadership Modal */}
      {leaderModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form onSubmit={handleSaveLeader} className="bg-card border border-border rounded-2xl max-w-md w-full p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 className="font-bold text-sm text-text">{leaderModal.index !== null ? 'Edit Profile' : 'Add Leadership Profile'}</h3>
              <button type="button" onClick={() => setLeaderModal(null)} className="p-1 rounded-lg bg-surface2 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input placeholder="Name *" value={leaderModal.data.name || ''} onChange={(e) => setLeaderModal((m) => ({ ...m, data: { ...m.data, name: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" required />
            <input placeholder="Role / Designation *" value={leaderModal.data.role || ''} onChange={(e) => setLeaderModal((m) => ({ ...m, data: { ...m.data, role: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" required />
            <textarea rows={3} placeholder="Biography" value={leaderModal.data.bio || ''} onChange={(e) => setLeaderModal((m) => ({ ...m, data: { ...m.data, bio: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" />
            <input placeholder="Photo URL (or upload below)" value={leaderModal.data.photoUrl || ''} onChange={(e) => setLeaderModal((m) => ({ ...m, data: { ...m.data, photoUrl: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" />
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Photo</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    compressImageFile(file, (url) => setLeaderModal((m) => ({ ...m, data: { ...m.data, photoUrl: url } })), (msg) => showToast(msg, 'error'));
                  }
                }}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setLeaderModal(null)} className="px-4 py-2 rounded-xl bg-surface2 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Save Profile</button>
            </div>
          </form>
        </div>
      )}

      {/* Review Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form onSubmit={handleSaveReview} className="bg-card border border-border rounded-2xl max-w-md w-full p-5 space-y-3 text-xs shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <h3 className="font-bold text-sm text-text">{reviewModal.index !== null ? 'Edit Review' : 'Add Parent Review'}</h3>
              <button type="button" onClick={() => setReviewModal(null)} className="p-1 rounded-lg bg-surface2 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <input placeholder="Parent / Author Name *" value={reviewModal.data.authorName || ''} onChange={(e) => setReviewModal((m) => ({ ...m, data: { ...m.data, authorName: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" required />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Relation (e.g. Father of Class 5 Student)" value={reviewModal.data.relation || ''} onChange={(e) => setReviewModal((m) => ({ ...m, data: { ...m.data, relation: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" />
              <select value={reviewModal.data.rating || 5} onChange={(e) => setReviewModal((m) => ({ ...m, data: { ...m.data, rating: Number(e.target.value) } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text">
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Stars</option>)}
              </select>
            </div>
            <textarea rows={3} placeholder="Review message *" value={reviewModal.data.text || ''} onChange={(e) => setReviewModal((m) => ({ ...m, data: { ...m.data, text: e.target.value } }))} className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-text" required />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReviewModal(null)} className="px-4 py-2 rounded-xl bg-surface2 font-bold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Save Review</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

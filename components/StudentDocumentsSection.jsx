'use client';

import React, { useRef, useState } from 'react';
import { Eye, FileText, Plus, Trash2, Upload, Download, X, FolderOpen } from 'lucide-react';

/** Compresses an image File to a JPEG data URL (max width 1000px) for Firestore/profile storage. */
export function compressImageFile(file, onResult, onError) {
  if (!file || !file.type?.startsWith('image/')) {
    onError?.('Please select a valid image file (JPG/PNG/WebP).');
    return;
  }
  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;
      const maxWidth = 1000;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      onResult(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => onResult(event.target.result);
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
}

const COMMON_DOC_PRESETS = [
  'Birth Certificate',
  'Transfer Certificate (TC)',
  'Marksheet',
  'Caste Certificate',
  'Domicile Certificate',
  'Parent Aadhaar',
];

/**
 * Shared reusable editor/viewer for unlimited custom student documents (manual name + photo).
 * Works in both Add/Edit Student modal (form state) and Student Profile modal (instant save).
 */
export default function StudentDocumentsSection({
  documents = [],
  onChange,
  showToast,
  allowDownload = false,
  compact = false,
}) {
  const fileInputRef = useRef(null);
  const [isAdding, setIsAdding] = useState(false);
  const [docName, setDocName] = useState('');
  const [docPhoto, setDocPhoto] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);

  const normalizedDocs = Array.isArray(documents) ? documents : [];

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      compressImageFile(
        file,
        (dataUrl) => setDocPhoto(dataUrl),
        (errMsg) => showToast?.(errMsg, 'error')
      );
    }
    e.target.value = '';
  };

  const handleSaveNewDoc = () => {
    const cleanName = docName.trim();
    if (!cleanName) {
      showToast?.('Please enter a document name.', 'error');
      return;
    }
    if (!docPhoto) {
      showToast?.('Please attach a photo for this document.', 'error');
      return;
    }
    const next = [
      ...normalizedDocs,
      {
        id: `doc_${Date.now()}`,
        name: cleanName,
        photoPath: docPhoto,
        photoUrl: docPhoto,
        addedAt: new Date().toISOString(),
      },
    ];
    onChange(next);
    setDocName('');
    setDocPhoto('');
    setIsAdding(false);
    showToast?.(`"${cleanName}" attached!`, 'success');
  };

  const handleRemoveDoc = (idx) => {
    const next = normalizedDocs.filter((_, i) => i !== idx);
    onChange(next);
  };

  return (
    <div className="p-4 rounded-xl bg-surface2/50 border border-border space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/50">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-primary" />
          <div>
            <h4 className="text-xs font-bold text-text uppercase tracking-wider">
              Other Documents ({normalizedDocs.length})
            </h4>
            <p className="text-[10px] text-text-muted">
              Add Birth Certificate, TC, Marksheet, or any custom document with manual name
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsAdding(prev => !prev)}
          className="px-3 py-1.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAdding ? 'Close Form' : 'Add Document'}</span>
        </button>
      </div>

      {isAdding && (
        <div className="p-3 rounded-xl bg-card border border-primary/30 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-[11px] font-bold text-text mb-1">Document Name *</label>
              <input
                type="text"
                placeholder="e.g. Birth Certificate, TC, Marksheet"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-surface2 border border-border text-xs text-text focus:outline-none focus:border-primary font-semibold"
              />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {COMMON_DOC_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDocName(preset)}
                    className="px-2 py-0.5 rounded-md bg-surface2 hover:bg-border text-[10px] font-semibold text-text-secondary cursor-pointer transition-colors"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3 bg-surface2/50 p-2.5 rounded-xl border border-dashed border-border">
              {docPhoto ? (
                <img
                  src={docPhoto}
                  alt="Preview"
                  className="w-16 h-12 rounded-lg object-cover border border-border flex-shrink-0"
                />
              ) : (
                <div className="w-16 h-12 rounded-lg bg-surface2 border border-border flex items-center justify-center text-text-muted flex-shrink-0">
                  <FileText className="w-5 h-5 opacity-60" />
                </div>
              )}
              <div className="flex-1 min-w-0 space-y-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFilePick}
                  className="hidden"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{docPhoto ? 'Change Photo' : 'Attach Photo'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveNewDoc}
                    className="px-3 py-1 rounded-lg bg-primary hover:bg-primary-dark text-white text-[11px] font-bold cursor-pointer"
                  >
                    Save Doc
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {normalizedDocs.length === 0 ? (
        <div className="p-3 rounded-xl bg-card/60 border border-dashed border-border text-center text-[11px] text-text-muted">
          No extra documents attached yet. Click &ldquo;Add Document&rdquo; to upload as many documents as needed.
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-2.5`}>
          {normalizedDocs.map((doc, idx) => {
            const imgSrc = doc.photoPath || doc.photoUrl || doc.url;
            return (
              <div
                key={doc.id || `${doc.name}_${idx}`}
                className="flex items-center justify-between gap-3 bg-card p-2.5 rounded-xl border border-border"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    onClick={() => setPreviewDoc({ name: doc.name, src: imgSrc })}
                    className="relative w-16 h-12 rounded-lg overflow-hidden border border-border bg-slate-900 cursor-pointer group flex-shrink-0"
                    title={`View ${doc.name}`}
                  >
                    <img src={imgSrc} alt={doc.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                      <Eye className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-text truncate">{doc.name}</div>
                    <span className="text-[10px] text-emerald-600 font-bold uppercase">Attached</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewDoc({ name: doc.name, src: imgSrc })}
                    className="p-1.5 rounded-lg bg-surface2 hover:bg-border text-text cursor-pointer"
                    title="View Full Document"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  {allowDownload && imgSrc && (
                    <a
                      href={imgSrc}
                      download={`${(doc.name || 'document').replace(/\s+/g, '_')}.jpg`}
                      className="p-1.5 rounded-lg bg-surface2 hover:bg-border text-text cursor-pointer"
                      title="Download Document"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveDoc(idx)}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                    title="Delete Document"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewDoc && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-card border border-border rounded-2xl max-w-3xl w-full p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <span className="font-bold text-sm text-text">{previewDoc.name}</span>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 rounded-lg bg-surface2 text-text-muted hover:text-text cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-border bg-slate-950 flex items-center justify-center p-2">
              <img src={previewDoc.src} alt={previewDoc.name} className="max-h-[65vh] w-auto object-contain rounded-lg" />
            </div>
            <div className="flex items-center justify-end gap-2">
              <a
                href={previewDoc.src}
                download={`${(previewDoc.name || 'document').replace(/\s+/g, '_')}.jpg`}
                className="px-3.5 py-1.5 rounded-xl bg-surface2 hover:bg-border text-text text-xs font-bold flex items-center gap-1.5 border border-border"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

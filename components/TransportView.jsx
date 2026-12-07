'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  Bus,
  Plus,
  Search,
  MapPin,
  Phone,
  Edit,
  Trash2,
  Download,
  X,
  IndianRupee,
  Users,
  UserCheck,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { getActiveSchoolId, useSchoolStore } from '../lib/store';

const PRESET_STOPS = [
  'Main Campus Gate',
  'Station Chowk',
  'Main Market Siwan',
  'Hospital Road',
  'Mora Mairi Chowk',
  'Bhagwaanpur Bus Stop',
  'NH-28 Bypass Crossing',
  'Gandhi Maidan Area',
];

const PRESET_VEHICLES = [
  'School Bus #01 (BR-29-A-1234)',
  'School Bus #02 (BR-29-B-5678)',
  'School Van #01 (BR-29-C-9012)',
  'School Van #02 (BR-29-D-3456)',
];

export default function TransportView() {
  const { students, settings, updateStudent, showToast } = useSchoolStore();
  const schoolId = getActiveSchoolId() || 'SCHOOL_007';

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStop, setSelectedStop] = useState('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [syncToFeeStructure, setSyncToFeeStructure] = useState(true);
  const [form, setForm] = useState({
    studentId: '',
    pickupStop: PRESET_STOPS[0],
    vehicleNumber: PRESET_VEHICLES[0],
    driverName: 'Ramesh Kumar',
    driverMobile: '9876543210',
    monthlyFee: '600',
    assignedDate: new Date().toISOString().split('T')[0],
  });

  useEffect(() => {
    const cacheKey = `school_transport_roster_${schoolId}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) setRecords(parsed);
      }
    } catch {}

    const colRef = collection(db, 'schools', schoolId, 'transport');
    const unsub = onSnapshot(
      colRef,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.studentName || '').localeCompare(b.studentName || ''));
        setRecords(list);
        setLoading(false);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(list));
        } catch {}
      },
      (err) => {
        console.warn('[TransportView] listener note:', err?.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [schoolId]);

  const uniqueStops = useMemo(() => {
    const s = new Set(records.map((r) => (r.pickupStop || '').trim()).filter(Boolean));
    return ['All', ...Array.from(s).sort()];
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedStop !== 'All' && (r.pickupStop || '').trim() !== selectedStop) return false;
      if (!q) return true;
      return (
        (r.studentName || '').toLowerCase().includes(q) ||
        (r.rollNumber || '').toLowerCase().includes(q) ||
        (r.pickupStop || '').toLowerCase().includes(q) ||
        (r.vehicleNumber || '').toLowerCase().includes(q) ||
        (r.driverName || '').toLowerCase().includes(q)
      );
    });
  }, [records, selectedStop, searchQuery]);

  const totalMonthlyRevenue = useMemo(
    () => records.reduce((sum, r) => sum + (Number(r.monthlyFee) || 0), 0),
    [records]
  );

  const uniqueVehiclesCount = useMemo(
    () => new Set(records.map((r) => (r.vehicleNumber || '').trim()).filter(Boolean)).size,
    [records]
  );

  const openAddModal = () => {
    const assignedIds = new Set(records.map((r) => r.studentId));
    const defaultStu = students.find((s) => !assignedIds.has(s.id)) || students[0] || null;
    setEditingRecord(null);
    setSyncToFeeStructure(true);
    setForm({
      studentId: defaultStu?.id || '',
      pickupStop: PRESET_STOPS[0],
      vehicleNumber: PRESET_VEHICLES[0],
      driverName: 'Ramesh Kumar',
      driverMobile: '9876543210',
      monthlyFee: '600',
      assignedDate: new Date().toISOString().split('T')[0],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (rec) => {
    setEditingRecord(rec);
    setSyncToFeeStructure(false);
    setForm({
      studentId: rec.studentId || rec.id,
      pickupStop: rec.pickupStop || PRESET_STOPS[0],
      vehicleNumber: rec.vehicleNumber || PRESET_VEHICLES[0],
      driverName: rec.driverName || '',
      driverMobile: rec.driverMobile || '',
      monthlyFee: String(rec.monthlyFee ?? 600),
      assignedDate: rec.assignedDate || new Date().toISOString().split('T')[0],
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === form.studentId || s.studentId === form.studentId);
    if (!stu && !editingRecord) {
      showToast('Please select a student.', 'error');
      return;
    }
    const targetId = editingRecord?.studentId || stu.id;
    const feeNum = Math.max(0, Number(form.monthlyFee) || 0);
    const payload = {
      id: targetId,
      studentId: targetId,
      studentName: stu?.name || editingRecord?.studentName || 'Student',
      className: stu
        ? stu.studentType === 'school'
          ? `Class ${stu.className || ''}${stu.section ? ` - ${stu.section}` : ''}`
          : stu.course || ''
        : editingRecord?.className || '',
      rollNumber: stu?.rollNumber || editingRecord?.rollNumber || 'N/A',
      parentMobile: stu?.mobile || editingRecord?.parentMobile || '',
      pickupStop: form.pickupStop.trim() || PRESET_STOPS[0],
      vehicleNumber: form.vehicleNumber.trim() || PRESET_VEHICLES[0],
      driverName: form.driverName.trim() || 'Driver',
      driverMobile: form.driverMobile.trim(),
      monthlyFee: feeNum,
      assignedDate: form.assignedDate || new Date().toISOString().split('T')[0],
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'schools', schoolId, 'transport', targetId), payload, { merge: true });
      if (syncToFeeStructure && stu) {
        const nextFs = { ...(stu.feeStructure || {}), transportFee: feeNum };
        await updateStudent(stu.id, { ...stu, feeStructure: nextFs });
      }
      setIsModalOpen(false);
      showToast(
        editingRecord
          ? `Transport details updated for ${payload.studentName}.`
          : `${payload.studentName} assigned to ${payload.vehicleNumber}.`,
        'success'
      );
    } catch (err) {
      showToast(`Failed to save transport record: ${err.message}`, 'error');
    }
  };

  const handleDelete = async (rec) => {
    if (!window.confirm(`Remove ${rec.studentName} from school transport roster?`)) return;
    try {
      await deleteDoc(doc(db, 'schools', schoolId, 'transport', rec.id || rec.studentId));
      showToast(`Removed ${rec.studentName} from transport.`, 'success');
    } catch (err) {
      showToast(`Delete failed: ${err.message}`, 'error');
    }
  };

  const exportRosterPDF = () => {
    if (filteredRecords.length === 0) {
      showToast('No transport records to export.', 'warning');
      return;
    }
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const schoolName = (settings?.instituteName || settings?.schoolName || 'Mission Navodaya Public School').toUpperCase();
    pdf.setFillColor(13, 148, 136);
    pdf.rect(0, 0, 210, 28, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text(schoolName, 105, 11, { align: 'center' });
    pdf.setFontSize(10);
    pdf.text(`SCHOOL TRANSPORT & BUS ROUTE ROSTER (${selectedStop === 'All' ? 'ALL ROUTES' : selectedStop})`, 105, 19, { align: 'center' });
    pdf.setFontSize(8);
    pdf.text(`Generated: ${new Date().toLocaleDateString('en-GB')} • Students: ${filteredRecords.length} • Monthly Total: Rs. ${totalMonthlyRevenue.toLocaleString('en-IN')}`, 105, 25, { align: 'center' });

    let y = 36;
    const cols = [10, 48, 30, 42, 42, 24];
    const headers = ['S.N', 'Student Name', 'Class', 'Pickup Stop', 'Vehicle & Driver', 'Fee/Mo'];
    const drawHeader = () => {
      pdf.setFillColor(241, 245, 249);
      pdf.rect(12, y, 186, 7, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(8);
      pdf.setTextColor(15, 23, 42);
      let x = 13;
      headers.forEach((h, i) => {
        pdf.text(h, x, y + 4.8);
        x += cols[i];
      });
      y += 7;
    };
    drawHeader();

    pdf.setFont('helvetica', 'normal');
    filteredRecords.forEach((r, idx) => {
      if (y > 276) {
        pdf.addPage();
        y = 16;
        drawHeader();
        pdf.setFont('helvetica', 'normal');
      }
      pdf.setDrawColor(226, 232, 240);
      pdf.line(12, y + 6.5, 198, y + 6.5);
      pdf.setTextColor(30, 41, 59);
      pdf.setFontSize(7.5);
      let x = 13;
      const cells = [
        String(idx + 1),
        String(r.studentName || '').slice(0, 24),
        String(r.className || '').slice(0, 16),
        String(r.pickupStop || '').slice(0, 22),
        `${String(r.vehicleNumber || '').slice(0, 16)} (${r.driverName || ''})`.slice(0, 24),
        `Rs.${Number(r.monthlyFee) || 0}`,
      ];
      cells.forEach((val, i) => {
        pdf.text(val, x, y + 4.5);
        x += cols[i];
      });
      y += 6.5;
    });

    pdf.save(`Transport_Roster_${selectedStop.replace(/\s+/g, '_')}.pdf`);
    showToast('Transport Roster PDF downloaded!', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-text flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-teal-500/15 text-teal-600">
              <Bus className="w-5 h-5" />
            </span>
            <span>Transport &amp; Bus Route Manager</span>
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            Manage school buses, stops, drivers, student transport assignments, and bus fees
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={exportRosterPDF}
            className="px-3.5 py-2 rounded-xl bg-surface2 hover:bg-border text-text font-bold text-xs flex items-center gap-1.5 border border-border cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 text-teal-600" />
            <span>Export Roster PDF</span>
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Assign Student</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-between text-text-secondary text-xs font-bold">
            <span>Students Using Bus</span>
            <Users className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-black text-text mt-1">{records.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-between text-text-secondary text-xs font-bold">
            <span>Monthly Transport Fee</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">₹{totalMonthlyRevenue.toLocaleString('en-IN')}</div>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-between text-text-secondary text-xs font-bold">
            <span>Active Vehicles</span>
            <Bus className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-text mt-1">{uniqueVehiclesCount}</div>
        </div>
        <div className="p-4 rounded-2xl bg-card border border-border">
          <div className="flex items-center justify-between text-text-secondary text-xs font-bold">
            <span>Pickup Stops</span>
            <MapPin className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-text mt-1">{Math.max(0, uniqueStops.length - 1)}</div>
        </div>
      </div>

      {/* Search + Route Filter */}
      <div className="p-4 rounded-2xl bg-card border border-border space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search student, roll no, pickup stop, vehicle or driver..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface2 border border-border text-xs text-text focus:outline-none focus:border-teal-600"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {uniqueStops.map((stop) => (
            <button
              key={stop}
              type="button"
              onClick={() => setSelectedStop(stop)}
              className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                selectedStop === stop
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-surface2 text-text-secondary hover:bg-border'
              }`}
            >
              {stop}
            </button>
          ))}
        </div>
      </div>

      {/* Transport Roster List */}
      {loading ? (
        <div className="p-10 text-center text-xs text-text-muted">Loading transport roster...</div>
      ) : filteredRecords.length === 0 ? (
        <div className="p-10 text-center bg-card rounded-2xl border border-dashed border-border space-y-2">
          <Bus className="w-10 h-10 text-teal-600/50 mx-auto" />
          <div className="text-sm font-bold text-text">No Transport Assignments Found</div>
          <p className="text-xs text-text-muted">Click &ldquo;Assign Student&rdquo; to allocate a student to a school bus or van route.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredRecords.map((rec) => (
            <div key={rec.id} className="p-4 rounded-2xl bg-card border border-border space-y-3 hover:border-teal-500/40 transition-colors">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-text">{rec.studentName}</h3>
                  <p className="text-[11px] text-text-secondary">
                    {rec.className} • Roll: {rec.rollNumber || 'N/A'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 font-black text-xs">
                  ₹{Number(rec.monthlyFee) || 0}/mo
                </span>
              </div>

              <div className="space-y-1.5 text-xs bg-surface2/50 p-3 rounded-xl border border-border/60">
                <div className="flex items-center gap-2 text-text">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                  <span className="font-semibold truncate">{rec.pickupStop}</span>
                </div>
                <div className="flex items-center gap-2 text-text-secondary">
                  <Bus className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                  <span className="truncate">{rec.vehicleNumber}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-text-secondary">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <UserCheck className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                    <span>{rec.driverName}</span>
                  </span>
                  {rec.driverMobile && (
                    <a href={`tel:${rec.driverMobile}`} className="text-teal-600 font-bold hover:underline inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {rec.driverMobile}
                    </a>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                {rec.parentMobile ? (
                  <a href={`tel:${rec.parentMobile}`} className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" /> Parent: {rec.parentMobile}
                  </a>
                ) : <span />}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(rec)}
                    className="p-1.5 rounded-lg bg-surface2 hover:bg-border text-text cursor-pointer"
                    title="Edit"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rec)}
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                    title="Remove"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleSave}
            className="bg-card border border-border rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2">
                <Bus className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-base text-text">
                  {editingRecord ? 'Edit Transport Assignment' : 'Assign Student to Transport'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg bg-surface2 text-text-muted hover:text-text cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {!editingRecord && (
                <div>
                  <label className="block font-bold text-text mb-1">Student *</label>
                  <select
                    value={form.studentId}
                    onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text font-semibold"
                    required
                  >
                    <option value="">-- Select Student --</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.studentType === 'school' ? `Class ${s.className || ''}` : s.course || ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-text mb-1">Pickup Stop / Route *</label>
                <input
                  list="transport-stop-presets"
                  value={form.pickupStop}
                  onChange={(e) => setForm((f) => ({ ...f, pickupStop: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text font-semibold"
                  required
                />
                <datalist id="transport-stop-presets">
                  {PRESET_STOPS.map((s) => <option key={s} value={s} />)}
                </datalist>
              </div>

              <div>
                <label className="block font-bold text-text mb-1">Vehicle Number *</label>
                <input
                  list="transport-vehicle-presets"
                  value={form.vehicleNumber}
                  onChange={(e) => setForm((f) => ({ ...f, vehicleNumber: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text font-semibold"
                  required
                />
                <datalist id="transport-vehicle-presets">
                  {PRESET_VEHICLES.map((v) => <option key={v} value={v} />)}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-text mb-1">Driver Name</label>
                  <input
                    value={form.driverName}
                    onChange={(e) => setForm((f) => ({ ...f, driverName: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text"
                  />
                </div>
                <div>
                  <label className="block font-bold text-text mb-1">Driver Mobile</label>
                  <input
                    type="tel"
                    value={form.driverMobile}
                    onChange={(e) => setForm((f) => ({ ...f, driverMobile: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-text mb-1">Monthly Transport Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.monthlyFee}
                    onChange={(e) => setForm((f) => ({ ...f, monthlyFee: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-text mb-1">Assigned Date</label>
                  <input
                    type="date"
                    value={form.assignedDate}
                    onChange={(e) => setForm((f) => ({ ...f, assignedDate: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-surface2 border border-border text-text"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={syncToFeeStructure}
                  onChange={(e) => setSyncToFeeStructure(e.target.checked)}
                  className="rounded border-border text-teal-600"
                />
                <span className="text-[11px] font-semibold text-text-secondary">
                  Also update student&apos;s recurring Monthly Transport Fee in Fee Structure
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-surface2 text-text font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs cursor-pointer"
              >
                {editingRecord ? 'Save Changes' : 'Save Assignment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Gender, Student, StudentStatus } from '../types/tuition';
import { getTranslations, Language } from '../utils/i18n';

interface StudentFormModalProps {
  lang: Language;
  isOpen: boolean;
  editingStudent: Student | null;
  nextStudentId: string;
  defaultMonthlyFee: number;
  existingClasses: string[];
  onClose: () => void;
  onSubmit: (student: Student, isEdit: boolean) => Promise<void>;
}

export const StudentFormModal: React.FC<StudentFormModalProps> = ({
  lang,
  isOpen,
  editingStudent,
  nextStudentId,
  defaultMonthlyFee,
  existingClasses,
  onClose,
  onSubmit,
}) => {
  const t = getTranslations(lang);
  const [studentId, setStudentId] = useState(nextStudentId);
  const [studentName, setStudentName] = useState('');
  const [gender, setGender] = useState<Gender>('Male');
  const [phone, setPhone] = useState('');
  const [classGroup, setClassGroup] = useState('');
  const [monthlyFee, setMonthlyFee] = useState(defaultMonthlyFee);
  const [registrationDate, setRegistrationDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState<StudentStatus>('Active');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingStudent) {
      setStudentId(editingStudent.studentId);
      setStudentName(editingStudent.studentName);
      setGender(editingStudent.gender);
      setPhone(editingStudent.phone);
      setClassGroup(editingStudent.classGroup);
      setMonthlyFee(editingStudent.monthlyFee);
      setRegistrationDate(editingStudent.registrationDate);
      setStatus(editingStudent.status);
      setNotes(editingStudent.notes);
    } else {
      setStudentId(nextStudentId);
      setStudentName('');
      setGender('Male');
      setPhone('');
      setClassGroup(existingClasses[0] || 'Grade 1');
      setMonthlyFee(defaultMonthlyFee);
      setRegistrationDate(new Date().toISOString().slice(0, 10));
      setStatus('Active');
      setNotes('');
    }
  }, [isOpen, editingStudent, nextStudentId, defaultMonthlyFee, existingClasses]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) return;
    setIsSaving(true);
    try {
      await onSubmit(
        {
          studentId: studentId.trim(),
          studentName: studentName.trim(),
          gender,
          phone: phone.trim(),
          classGroup: classGroup.trim() || 'General',
          monthlyFee: Number(monthlyFee) || 0,
          registrationDate,
          status,
          notes: notes.trim(),
          rowNumber: editingStudent?.rowNumber,
        },
        Boolean(editingStudent)
      );
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingStudent
              ? t.modals.editStudentTitle
              : t.modals.addStudentTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label={t.common.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.studentIdAuto}
              </label>
              <input
                type="text"
                readOnly
                value={studentId}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.studentNameReq}
              </label>
              <input
                type="text"
                required
                placeholder="Sokha Chan"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.gender}
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                <option value="Male">{t.common.male}</option>
                <option value="Female">{t.common.female}</option>
                <option value="Other">{t.common.other}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.phone}
              </label>
              <input
                type="tel"
                placeholder="012 345 678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.classGroupReq}
              </label>
              <input
                type="text"
                required
                list="class-suggestions"
                placeholder="Grade 10A"
                value={classGroup}
                onChange={(e) => setClassGroup(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              <datalist id="class-suggestions">
                {existingClasses.map((cls) => (
                  <option key={cls} value={cls} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.monthlyFeeReq}
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={monthlyFee}
                onChange={(e) =>
                  setMonthlyFee(parseFloat(e.target.value) || 0)
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.modals.regDate}
              </label>
              <input
                type="date"
                required
                value={registrationDate}
                onChange={(e) => setRegistrationDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.status}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StudentStatus)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                <option value="Active">{t.common.active}</option>
                <option value="Inactive">{t.common.inactive}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.common.notes}
            </label>
            <textarea
              rows={2}
              placeholder={t.modals.notesPlaceholder}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {isSaving
                ? t.modals.savingToSheets
                : editingStudent
                ? t.modals.reviewSaveChanges
                : t.modals.saveStudent}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

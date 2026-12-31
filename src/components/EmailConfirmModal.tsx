import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  Loader2,
  Mail,
  Paperclip,
  Pencil,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CvSource, PendingEmailDraft } from '../types';
import { downloadTailoredPdf } from '../lib/pdf';

interface EmailConfirmModalProps {
  draft: PendingEmailDraft | null;
  isSending: boolean;
  hasGmailToken: boolean;
  onConfirmSend: (editedDraft: PendingEmailDraft) => void;
  onConnectAndSend: (editedDraft: PendingEmailDraft) => void;
  onChangeCvSource?: (source: CvSource, draft: PendingEmailDraft) => void;
  onSaveGeneratedCv?: (cvText: string, draft: PendingEmailDraft) => Promise<boolean>;
  onPreviewPdf?: (url: string, filename: string) => void;
  onCancel: () => void;
}

export const EmailConfirmModal: React.FC<EmailConfirmModalProps> = ({
  draft,
  isSending,
  hasGmailToken,
  onConfirmSend,
  onConnectAndSend,
  onChangeCvSource,
  onSaveGeneratedCv,
  onPreviewPdf,
  onCancel,
}) => {
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [selectedCv, setSelectedCv] = useState<CvSource>('portfolio');
  const [attachCv, setAttachCv] = useState(true);
  const [attachCoverLetter, setAttachCoverLetter] = useState(false);
  const [generatedCvText, setGeneratedCvText] = useState('');
  const [isEditingCv, setIsEditingCv] = useState(false);
  const [isSavingCv, setIsSavingCv] = useState(false);
  const [cvSavedOk, setCvSavedOk] = useState(false);

  useEffect(() => {
    if (draft) {
      setRecipient(draft.recipient || '');
      setSubject(draft.subject || '');
      setBodyText(draft.bodyText || '');
      setSelectedCv(draft.selectedCvSource || 'portfolio');
      setAttachCv(draft.attachCv !== false);
      setAttachCoverLetter(Boolean(draft.attachCoverLetter));
      setGeneratedCvText(draft.generatedCvText || '');
      setIsEditingCv(false);
      setCvSavedOk(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id]);

  if (!draft) return null;

  const cvDirty = generatedCvText !== (draft.generatedCvText || '');

  const currentDraft: PendingEmailDraft = {
    ...draft,
    recipient: recipient.trim(),
    subject: subject.trim(),
    bodyText,
    selectedCvSource: selectedCv,
    attachCv,
    attachCoverLetter,
    generatedCvText: generatedCvText || draft.generatedCvText,
  };

  const canSubmit = Boolean(recipient.trim() && subject.trim() && bodyText.trim());
  const hasCvChoice = Boolean(draft.portfolioCvFilename || draft.generatedCvFilename);
  const hasCoverLetter = Boolean(draft.coverLetterFilename && draft.coverLetterText);

  const handlePickCv = (source: CvSource) => {
    setSelectedCv(source);
    if (onChangeCvSource) onChangeCvSource(source, draft);
  };

  const chosenFilename =
    selectedCv === 'generated'
      ? draft.generatedCvFilename || draft.portfolioCvFilename
      : draft.portfolioCvFilename || draft.generatedCvFilename;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-confirm-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-blue-700" />
            <h2
              id="email-confirm-title"
              className="font-display text-sm font-semibold text-slate-900"
            >
              পাঠানোর আগে ইমেইল, সিভি ও সিগনেচার যাচাই করুন
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="বন্ধ করুন"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-sm text-slate-700">
          {draft.summaryLines[0] && (
            <div className="text-xs font-medium text-slate-500 truncate">
              {draft.summaryLines[0]}
            </div>
          )}

          {/* CV Attachment Picker Before Sending */}
          {hasCvChoice && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                  <Paperclip className="h-3.5 w-3.5 text-blue-700" />
                  <span>ইমেইলের সাথে কোন সিভি PDF সংযুক্ত হবে?</span>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={attachCv}
                    onChange={(e) => setAttachCv(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>সিভি PDF অ্যাটাচ করুন</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setAttachCv(true);
                    handlePickCv('portfolio');
                  }}
                  className={`rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selectedCv === 'portfolio'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-900">
                      {selectedCv === 'portfolio' && <Check className="h-3 w-3 text-blue-700" />}
                      পোর্টফোলিও সিভি
                    </span>
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                      মূল অগ্রাধিকার
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                    {draft.portfolioCvFilename || 'আপলোড করা নেই'}
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!draft.generatedCvFilename}
                  onClick={() => {
                    setAttachCv(true);
                    handlePickCv('generated');
                  }}
                  className={`rounded-md border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedCv === 'generated'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-900">
                      {selectedCv === 'generated' && <Check className="h-3 w-3 text-blue-700" />}
                      তৈরিকৃত সিভি
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      বিকল্প
                    </span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                    {draft.generatedCvFilename || 'এখনো তৈরি হয়নি'}
                  </div>
                </button>
              </div>

              {hasCoverLetter && (
                <label className="flex cursor-pointer items-center gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                  <input
                    type="checkbox"
                    checked={attachCoverLetter}
                    onChange={(e) => setAttachCoverLetter(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="truncate">
                    কভার লেটার PDF-ও সংযুক্ত করুন:{' '}
                    <strong className="font-mono text-[10px]">{draft.coverLetterFilename}</strong>
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                {attachCv ? (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-800 min-w-0">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate">
                      সরাসরি সংযুক্ত হবে:{' '}
                      <strong className="font-mono text-[10px]">{chosenFilename}</strong>
                      {attachCoverLetter ? ' + কভার লেটার PDF' : ''}
                    </span>
                  </span>
                ) : (
                  <span className="text-amber-800 font-medium">
                    সিভি PDF সংযুক্ত করা হচ্ছে না (শুধু টেক্সট ইমেইল যাবে)
                  </span>
                )}

                {selectedCv === 'portfolio' && draft.portfolioCvUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      onPreviewPdf?.(
                        draft.portfolioCvUrl!,
                        draft.portfolioCvFilename || 'Portfolio_CV.pdf'
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline shrink-0 cursor-pointer"
                  >
                    <span>পিডিএফ দেখুন</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                ) : selectedCv === 'generated' && draft.generatedCvFilename ? (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsEditingCv((prev) => !prev)}
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{isEditingCv ? 'এডিটর বন্ধ' : 'সিভি এডিট'}</span>
                    </button>
                    {generatedCvText && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadTailoredPdf({
                            filename: draft.generatedCvFilename!,
                            content: generatedCvText,
                          })
                        }
                        className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>ডাউনলোড</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>

              {selectedCv === 'generated' && isEditingCv && (
                <div className="mt-1 space-y-2 rounded-md border border-blue-200 bg-white p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800">
                      তৈরিকৃত সিভির লেখা এডিট করুন (এই লেখাই PDF হিসেবে সংযুক্ত হবে)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {cvSavedOk && !cvDirty && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                          <Check className="h-3 w-3" />
                          সেভ হয়েছে
                        </span>
                      )}
                      {onSaveGeneratedCv && (
                        <button
                          type="button"
                          disabled={isSavingCv || !cvDirty}
                          onClick={async () => {
                            setIsSavingCv(true);
                            try {
                              const ok = await onSaveGeneratedCv(generatedCvText, currentDraft);
                              if (ok) {
                                setCvSavedOk(true);
                                setTimeout(() => setCvSavedOk(false), 2000);
                              }
                            } finally {
                              setIsSavingCv(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          {isSavingCv ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Save className="h-3 w-3" />
                          )}
                          <span>{isSavingCv ? 'সেভ হচ্ছে...' : 'সেভ করুন'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={8}
                    value={generatedCvText}
                    onChange={(e) => setGeneratedCvText(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-slate-50/40 p-2.5 font-mono text-[11px] leading-relaxed text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600">প্রাপকের ইমেইল (To)</label>
            <input
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="hr@company.com"
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">বিষয় (Subject)</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-600">
                ইমেইল বার্তা ও সিগনেচার (প্রয়োজনে এডিট করুন)
              </label>
              <span className="text-[10px] font-medium text-emerald-700">
                সিগনেচার যুক্ত করা হয়েছে
              </span>
            </div>
            <textarea
              rows={10}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-700 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[11px] font-medium text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              আপনি নিচের <strong>পাঠান</strong> বাটনে ক্লিক না করা পর্যন্ত কোনো ইমেইল পাঠানো হবে না।
            </span>
          </div>

          {!hasGmailToken && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Gmail এখনো সংযুক্ত করা হয়নি। ইমেইল পাঠাতে নিচে Google দিয়ে সাইন ইন করুন।
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSending}
            className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            বাতিল
          </button>

          {hasGmailToken ? (
            <button
              type="button"
              onClick={() => onConfirmSend(currentDraft)}
              disabled={isSending || !canSubmit}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>{isSending ? 'সিভিসহ পাঠানো হচ্ছে...' : 'আমি নিশ্চিত — Gmail দিয়ে পাঠান'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onConnectAndSend(currentDraft)}
              disabled={isSending || !canSubmit}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>{isSending ? 'সংযুক্ত হচ্ছে...' : 'সাইন ইন করে সিভিসহ পাঠান'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

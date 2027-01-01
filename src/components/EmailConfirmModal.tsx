import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  FileEdit,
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
import { buildGmailWebComposeUrl } from '../lib/gmail';

export interface DraftFeedback {
  tone: 'success' | 'error';
  text: string;
  needsReauth?: boolean;
  draftId?: string;
}

interface EmailConfirmModalProps {
  draft: PendingEmailDraft | null;
  isSending: boolean;
  isSigningIn: boolean;
  isSavingDraft: boolean;
  hasGmailToken: boolean;
  draftFeedback: DraftFeedback | null;
  onSaveGmailDraft: (editedDraft: PendingEmailDraft) => void;
  onConnectAndSaveDraft: (editedDraft: PendingEmailDraft) => void;
  onReauthAndSaveDraft: (editedDraft: PendingEmailDraft) => void;
  onConfirmSend: (editedDraft: PendingEmailDraft) => void;
  onConnectAndSend: (editedDraft: PendingEmailDraft) => void;
  onChangeCvSource?: (source: CvSource, draft: PendingEmailDraft) => void;
  onSaveGeneratedCv?: (cvText: string, draft: PendingEmailDraft) => Promise<boolean>;
  onSaveEmailEdits?: (subject: string, bodyText: string, draft: PendingEmailDraft) => Promise<boolean>;
  onPreviewPdf?: (url: string, filename: string) => void;
  onCancel: () => void;
}

export const EmailConfirmModal: React.FC<EmailConfirmModalProps> = ({
  draft,
  isSending,
  isSigningIn,
  isSavingDraft,
  hasGmailToken,
  draftFeedback,
  onSaveGmailDraft,
  onConnectAndSaveDraft,
  onReauthAndSaveDraft,
  onConfirmSend,
  onConnectAndSend,
  onChangeCvSource,
  onSaveGeneratedCv,
  onSaveEmailEdits,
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
  const [isSavingEmailEdits, setIsSavingEmailEdits] = useState(false);
  const [emailSavedOk, setEmailSavedOk] = useState(false);
  const [confirmSendArmed, setConfirmSendArmed] = useState(false);
  const [showDirectSend, setShowDirectSend] = useState(false);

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
      setEmailSavedOk(false);
      setConfirmSendArmed(false);
      setShowDirectSend(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id]);

  // Any edit disarms the final send confirmation so nothing can ever go out before review
  useEffect(() => {
    setConfirmSendArmed(false);
  }, [recipient, subject, bodyText, selectedCv, attachCv, attachCoverLetter]);

  if (!draft) return null;

  const cvDirty = generatedCvText !== (draft.generatedCvText || '');
  const emailDirty =
    subject !== (draft.subject || '') || bodyText !== (draft.bodyText || '');
  const isBusy = isSending || isSavingDraft || isSigningIn;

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

  const gmailComposeUrl = buildGmailWebComposeUrl({
    to: recipient,
    subject,
    bodyText,
  });

  const handleSaveDraftClick = () => {
    if (hasGmailToken) {
      onSaveGmailDraft(currentDraft);
    } else {
      onConnectAndSaveDraft(currentDraft);
    }
  };

  const handleFinalSendClick = () => {
    if (!confirmSendArmed) {
      setConfirmSendArmed(true);
      return;
    }
    if (hasGmailToken) {
      onConfirmSend(currentDraft);
    } else {
      onConnectAndSend(currentDraft);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-confirm-title"
    >
      <div className="flex h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:h-auto sm:max-h-[92vh] sm:rounded-xl">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-300" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex min-w-0 items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-blue-700" />
            <h2
              id="email-confirm-title"
              className="truncate font-display text-sm font-semibold text-slate-900"
            >
              ইমেইল ড্রাফট এডিট ও যাচাই
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="বন্ধ করুন"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4 text-sm text-slate-700 sm:px-5">
          {draft.summaryLines[0] && (
            <div className="truncate text-xs font-medium text-slate-500">
              {draft.summaryLines[0]}
            </div>
          )}

          {/* Safe Draft Notice */}
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/75 px-3 py-2.5 text-xs leading-relaxed text-emerald-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <span>
              এখানে সবকিছু <strong>এডিট করে আগে Gmail ড্রাফটে সেভ</strong> করতে পারবেন — সরাসরি
              ইমেইল যাবে না। আপনি নিজে <strong>নিশ্চিত</strong> না করা পর্যন্ত কিছুই পাঠানো হবে না।
            </span>
          </div>

          {/* Recipient */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              প্রাপকের ইমেইল (To)
            </label>
            <input
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="hr@company.com"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-mono text-[15px] text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:min-h-[38px] sm:py-2 sm:text-xs"
            />
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              বিষয় (Subject) — এডিটযোগ্য
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-[15px] text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:min-h-[38px] sm:py-2 sm:text-xs"
            />
          </div>

          {/* Editable Body */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700">
                ইমেইল বার্তা ও সিগনেচার (সরাসরি এডিট করুন)
              </label>
              <div className="flex items-center gap-2">
                {emailSavedOk && !emailDirty && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    অ্যাপে সেভ হয়েছে
                  </span>
                )}
                {onSaveEmailEdits && (draft.jobId || draft.applicationId) && emailDirty && (
                  <button
                    type="button"
                    disabled={isSavingEmailEdits}
                    onClick={async () => {
                      setIsSavingEmailEdits(true);
                      try {
                        const ok = await onSaveEmailEdits(subject, bodyText, currentDraft);
                        if (ok) {
                          setEmailSavedOk(true);
                          setTimeout(() => setEmailSavedOk(false), 2000);
                        }
                      } finally {
                        setIsSavingEmailEdits(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingEmailEdits ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Save className="h-3 w-3" />
                    )}
                    <span>এডিট সেভ</span>
                  </button>
                )}
              </div>
            </div>
            <textarea
              rows={9}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-blue-300 bg-white p-3 text-[15px] leading-relaxed text-slate-800 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 focus:outline-none sm:font-mono sm:text-xs"
            />
          </div>

          {/* CV Attachment Picker */}
          {hasCvChoice && (
            <div className="space-y-2.5 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-950">
                  <Paperclip className="h-3.5 w-3.5 text-blue-700" />
                  <span>কোন সিভি PDF সংযুক্ত হবে?</span>
                </div>
                <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={attachCv}
                    onChange={(e) => setAttachCv(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>PDF অ্যাটাচ করুন</span>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setAttachCv(true);
                    handlePickCv('portfolio');
                  }}
                  className={`min-h-[52px] rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selectedCv === 'portfolio'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                      {selectedCv === 'portfolio' && <Check className="h-3.5 w-3.5 text-blue-700" />}
                      পোর্টফোলিও সিভি
                    </span>
                    <span className="text-[10px] font-semibold text-blue-700">অগ্রাধিকার</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-600">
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
                  className={`min-h-[52px] rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedCv === 'generated'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                      {selectedCv === 'generated' && <Check className="h-3.5 w-3.5 text-blue-700" />}
                      তৈরিকৃত সিভি
                    </span>
                    <span className="text-[10px] font-medium text-slate-500">বিকল্প</span>
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[11px] text-slate-600">
                    {draft.generatedCvFilename || 'এখনো তৈরি হয়নি'}
                  </div>
                </button>
              </div>

              {hasCoverLetter && (
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={attachCoverLetter}
                    onChange={(e) => setAttachCoverLetter(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span className="truncate">
                    কভার লেটার PDF-ও যোগ করুন:{' '}
                    <strong className="font-mono text-[11px]">{draft.coverLetterFilename}</strong>
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                {attachCv ? (
                  <span className="inline-flex min-w-0 items-center gap-1 font-medium text-emerald-800">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate">
                      সংযুক্ত হবে: <strong className="font-mono text-[11px]">{chosenFilename}</strong>
                      {attachCoverLetter ? ' + কভার লেটার' : ''}
                    </span>
                  </span>
                ) : (
                  <span className="font-medium text-amber-800">
                    শুধু টেক্সট ইমেইল (PDF ছাড়া)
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
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer"
                  >
                    <span>পিডিএফ দেখুন</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                ) : selectedCv === 'generated' && draft.generatedCvFilename ? (
                  <div className="flex shrink-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setIsEditingCv((prev) => !prev)}
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{isEditingCv ? 'বন্ধ' : 'সিভি এডিট'}</span>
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
                        <Download className="h-3.5 w-3.5" />
                        <span>ডাউনলোড</span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>

              {selectedCv === 'generated' && isEditingCv && (
                <div className="mt-1 space-y-2 rounded-lg border border-blue-200 bg-white p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800">
                      তৈরিকৃত সিভির লেখা এডিট করুন
                    </span>
                    <div className="flex items-center gap-2">
                      {cvSavedOk && !cvDirty && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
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
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          {isSavingCv ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Save className="h-3 w-3" />
                          )}
                          <span>{isSavingCv ? 'সেভ হচ্ছে...' : 'সেভ'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    rows={8}
                    value={generatedCvText}
                    onChange={(e) => setGeneratedCvText(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50/40 p-3 font-mono text-[14px] leading-relaxed text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none sm:text-[11px]"
                  />
                </div>
              )}
            </div>
          )}

          {!hasGmailToken && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Gmail এখনো সংযুক্ত করা হয়নি। নিচে <strong>Gmail ড্রাফটে সেভ</strong> বাটনে চাপলে
              Google সাইন ইন করে আপনার ড্রাফটে সেভ হয়ে যাবে।
            </div>
          )}

          {draftFeedback && (
            <div
              className={`rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
                draftFeedback.tone === 'success'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {draftFeedback.tone === 'success' ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div className="flex-1 space-y-2">
                  <div>{draftFeedback.text}</div>
                  {draftFeedback.tone === 'success' && (
                    <a
                      href="https://mail.google.com/mail/u/0/#drafts"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Gmail Drafts ফোল্ডার খুলুন</span>
                    </a>
                  )}
                  {draftFeedback.needsReauth && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onReauthAndSaveDraft(currentDraft)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isSigningIn ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileEdit className="h-3.5 w-3.5" />
                      )}
                      <span>অনুমতি আপডেট করে ড্রাফটে সেভ করুন</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {showDirectSend && confirmSendArmed && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="space-y-1">
                <div>
                  চূড়ান্ত নিশ্চিতকরণ: <strong>{recipient || 'প্রাপক'}</strong> ঠিকানায় এখনই
                  ইমেইলটি সরাসরি চলে যাবে।
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmSendArmed(false)}
                  className="text-[11px] font-semibold text-amber-900 underline cursor-pointer"
                >
                  না, আমি আরও এডিট করব
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer — Draft-First: NEVER sends unless explicitly unlocked & confirmed twice */}
        <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe sm:px-5 sm:py-3.5">
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={handleSaveDraftClick}
              disabled={isBusy || !canSubmit}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer sm:min-h-[38px] sm:w-auto sm:text-xs"
            >
              {isSavingDraft || (isSigningIn && !isSending) ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileEdit className="h-4 w-4" />
              )}
              <span>
                {isSavingDraft
                  ? 'ড্রাফট সেভ হচ্ছে...'
                  : isSigningIn && !isSending
                    ? 'Google সাইন ইন হচ্ছে...'
                    : hasGmailToken
                      ? 'Gmail ড্রাফটে সেভ করুন (পাঠাবে না)'
                      : 'সাইন ইন করে ড্রাফটে সেভ করুন'}
              </span>
            </button>

            <a
              href={gmailComposeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 sm:min-h-[38px] sm:w-auto"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Gmail-এ খুলে এডিট করুন</span>
            </a>

            <button
              type="button"
              onClick={onCancel}
              disabled={isBusy}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer sm:min-h-[38px] sm:w-auto"
            >
              বন্ধ করুন
            </button>
          </div>

          {/* Direct send is strictly opt-in and collapsed by default */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {!showDirectSend ? (
              <button
                type="button"
                onClick={() => {
                  setShowDirectSend(true);
                  setConfirmSendArmed(false);
                }}
                className="text-[11px] font-medium text-slate-500 underline hover:text-slate-800 cursor-pointer"
              >
                এডিট শেষ হয়েছে? সরাসরি পাঠানোর অপশন দেখান
              </button>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowDirectSend(false);
                    setConfirmSendArmed(false);
                  }}
                  className="text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  লুকান (আমি শুধু ড্রাফট রাখব)
                </button>
                <button
                  type="button"
                  onClick={handleFinalSendClick}
                  disabled={isBusy || !canSubmit}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer sm:min-h-[34px] ${
                    confirmSendArmed
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-slate-800 hover:bg-slate-900'
                  }`}
                >
                  {isSending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isSending
                      ? 'পাঠানো হচ্ছে...'
                      : confirmSendArmed
                        ? 'হ্যাঁ, এখনই পাঠান'
                        : 'এখন সরাসরি পাঠান'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

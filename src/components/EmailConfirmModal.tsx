import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Mail, X } from 'lucide-react';
import type { CvSource, PendingEmailDraft } from '../types';
import { downloadTailoredPdf } from '../lib/pdf';

interface EmailConfirmModalProps {
  draft: PendingEmailDraft | null;
  isSending: boolean;
  hasGmailToken: boolean;
  onConfirmSend: (editedDraft: PendingEmailDraft) => void;
  onConnectAndSend: (editedDraft: PendingEmailDraft) => void;
  onChangeCvSource?: (source: CvSource, draft: PendingEmailDraft) => void;
  onCancel: () => void;
}

export const EmailConfirmModal: React.FC<EmailConfirmModalProps> = ({
  draft,
  isSending,
  hasGmailToken,
  onConfirmSend,
  onConnectAndSend,
  onChangeCvSource,
  onCancel,
}) => {
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [selectedCv, setSelectedCv] = useState<CvSource>('portfolio');

  useEffect(() => {
    if (draft) {
      setRecipient(draft.recipient || '');
      setSubject(draft.subject || '');
      setBodyText(draft.bodyText || '');
      setSelectedCv(draft.selectedCvSource || 'portfolio');
    }
  }, [draft]);

  if (!draft) return null;

  const currentDraft: PendingEmailDraft = {
    ...draft,
    recipient: recipient.trim(),
    subject: subject.trim(),
    bodyText,
    selectedCvSource: selectedCv,
  };

  const canSubmit = Boolean(recipient.trim() && subject.trim() && bodyText.trim());
  const hasCvChoice = Boolean(draft.portfolioCvFilename || draft.generatedCvFilename);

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
              Gmail দিয়ে রিক্রুটারকে ইমেইল পাঠান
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

          {/* CV Priority Picker Before Sending */}
          {hasCvChoice && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-2">
              <div className="text-xs font-semibold text-blue-950">
                পাঠানোর আগে বেছে নিন — কোন সিভি সংযুক্ত করবেন?
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handlePickCv('portfolio')}
                  className={`rounded-md border px-3 py-2 text-left transition-colors cursor-pointer ${
                    selectedCv === 'portfolio'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-900">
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
                  onClick={() => handlePickCv('generated')}
                  className={`rounded-md border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                    selectedCv === 'generated'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-900">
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

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-blue-900">
                <span className="inline-flex items-center gap-1 min-w-0">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-blue-700" />
                  <span className="truncate">
                    ইমেইলে যুক্ত করার জন্য:{' '}
                    <strong className="font-mono text-[10px]">{chosenFilename}</strong>
                  </span>
                </span>
                {selectedCv === 'portfolio' && draft.portfolioCvUrl ? (
                  <a
                    href={draft.portfolioCvUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline shrink-0"
                  >
                    <span>পিডিএফ খুলুন</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : selectedCv === 'generated' && draft.generatedCvText && draft.generatedCvFilename ? (
                  <button
                    type="button"
                    onClick={() =>
                      downloadTailoredPdf({
                        filename: draft.generatedCvFilename!,
                        content: draft.generatedCvText!,
                      })
                    }
                    className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline shrink-0 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>ডাউনলোড</span>
                  </button>
                ) : null}
              </div>
              <p className="text-[10px] text-slate-600">
                নোট: Gmail API দিয়ে টেক্সট ইমেইল সরাসরি যাবে — আপনার নির্বাচিত সিভি পিডিএফটি ডাউনলোড করে
                প্রয়োজনে অ্যাটাচ করতে বা Gmail সেন্ড বক্সে ফরওয়ার্ড করতে পারবেন।
              </p>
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
            <label className="block text-xs font-medium text-slate-600">ইমেইল বার্তা (Message)</label>
            <textarea
              rows={8}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-700 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {!hasGmailToken && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Gmail এখনো সংযুক্ত করা হয়নি। সরাসরি ইমেইল পাঠাতে নিচে Google দিয়ে সাইন ইন করুন।
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 px-5 py-3.5">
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
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {isSending ? 'পাঠানো হচ্ছে...' : 'Gmail দিয়ে পাঠান'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onConnectAndSend(currentDraft)}
              disabled={isSending || !canSubmit}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {isSending ? 'সংযুক্ত হচ্ছে...' : 'সাইন ইন করে পাঠান'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Mail, X } from 'lucide-react';
import type { PendingEmailDraft } from '../types';

interface EmailConfirmModalProps {
  draft: PendingEmailDraft | null;
  isSending: boolean;
  hasGmailToken: boolean;
  onConfirmSend: (editedDraft: PendingEmailDraft) => void;
  onConnectAndSend: (editedDraft: PendingEmailDraft) => void;
  onCancel: () => void;
}

export const EmailConfirmModal: React.FC<EmailConfirmModalProps> = ({
  draft,
  isSending,
  hasGmailToken,
  onConfirmSend,
  onConnectAndSend,
  onCancel,
}) => {
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');

  useEffect(() => {
    if (draft) {
      setRecipient(draft.recipient || '');
      setSubject(draft.subject || '');
      setBodyText(draft.bodyText || '');
    }
  }, [draft]);

  if (!draft) return null;

  const currentDraft: PendingEmailDraft = {
    ...draft,
    recipient: recipient.trim(),
    subject: subject.trim(),
    bodyText,
  };

  const canSubmit = Boolean(recipient.trim() && subject.trim() && bodyText.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-confirm-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-blue-700" />
            <h2
              id="email-confirm-title"
              className="font-display text-sm font-semibold text-slate-900"
            >
              Email Recruiter via Gmail
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 px-5 py-4 text-sm text-slate-700">
          {draft.summaryLines[0] && (
            <div className="text-xs text-slate-500 truncate">{draft.summaryLines[0]}</div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600">To</label>
            <input
              type="email"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="hr@company.com"
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Message</label>
            <textarea
              rows={9}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-700 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {!hasGmailToken && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Gmail is not connected yet. Sign in with Google below to send this email directly.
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
            Cancel
          </button>

          {hasGmailToken ? (
            <button
              type="button"
              onClick={() => onConfirmSend(currentDraft)}
              disabled={isSending || !canSubmit}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {isSending ? 'Sending...' : 'Send via Gmail'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onConnectAndSend(currentDraft)}
              disabled={isSending || !canSubmit}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {isSending ? 'Connecting...' : 'Sign in & Send'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  X,
  ExternalLink,
  CalendarClock,
  CheckCircle2,
  Trash2,
  Mail,
  FileText,
  Sparkles,
  Phone,
  Copy,
  Download,
  Linkedin,
  RefreshCw,
  CheckSquare,
  Square,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import type {
  ApplicationRecord,
  ApplicationStatus,
  DealPriority,
  FollowUpChannel,
} from '../types';
import {
  CHANNEL_LABELS_BN,
  METHOD_LABELS_BN,
  PRIORITY_LABELS_BN,
  STATUS_LABELS_BN,
  formatCleanDomain,
  formatDateBn,
  formatSalaryBn,
} from '../lib/bn';
import { buildRecruiterFollowUpDraft } from '../lib/gmail';

interface ApplicationDrawerProps {
  application: ApplicationRecord | null;
  candidateName: string;
  candidatePhone?: string;
  candidatePortfolio?: string;
  candidateLinkedin?: string;
  onClose: () => void;
  onUpdateApplication: (
    id: string,
    patch: Partial<ApplicationRecord>,
    triggerEmailOnStatusChange?: boolean
  ) => Promise<void>;
  onLogFollowUp: (
    id: string,
    channel: FollowUpChannel,
    note: string,
    nextFollowUpDays: number
  ) => Promise<void>;
  onSendFollowUpEmail: (
    app: ApplicationRecord,
    subject: string,
    body: string,
    recipientOverride?: string
  ) => void;
  onPersonalizeApplication: (id: string) => Promise<void>;
  onEnrichApplication: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const ALL_STATUSES: ApplicationStatus[] = [
  'Saved',
  'Applied',
  'Screening',
  'Interview',
  'Offer',
  'Rejected',
  'Withdrawn',
];

const FOLLOWUP_CHANNELS: FollowUpChannel[] = [
  'Email',
  'Phone',
  'WhatsApp',
  'LinkedIn',
  'Portal',
];

type DocTab = 'cv' | 'cover' | 'outreach';

export const ApplicationDrawer: React.FC<ApplicationDrawerProps> = ({
  application,
  candidateName,
  candidatePhone,
  candidatePortfolio,
  candidateLinkedin,
  onClose,
  onUpdateApplication,
  onLogFollowUp,
  onSendFollowUpEmail,
  onPersonalizeApplication,
  onEnrichApplication,
  onDelete,
}) => {
  const [status, setStatus] = useState<ApplicationStatus>('Applied');
  const [priority, setPriority] = useState<DealPriority>('Medium');
  const [nextAction, setNextAction] = useState('');
  const [recruiterName, setRecruiterName] = useState('');
  const [recruiterEmail, setRecruiterEmail] = useState('');
  const [recruiterPhone, setRecruiterPhone] = useState('');
  const [companyLinkedinUrl, setCompanyLinkedinUrl] = useState('');
  const [recruiterLinkedinUrl, setRecruiterLinkedinUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [followUpChannel, setFollowUpChannel] = useState<FollowUpChannel>('Email');
  const [followUpNote, setFollowUpNote] = useState('');
  const [nextDays, setNextDays] = useState(2);
  const [docTab, setDocTab] = useState<DocTab>('cv');
  const [isSaving, setIsSaving] = useState(false);
  const [isPersonalizing, setIsPersonalizing] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [copiedTab, setCopiedTab] = useState<DocTab | null>(null);

  useEffect(() => {
    if (application) {
      setStatus(application.status);
      setPriority(application.priority || 'Medium');
      setNextAction(application.nextAction || '');
      setRecruiterName(application.recruiterName || '');
      setRecruiterEmail(application.recruiterEmail || '');
      setRecruiterPhone(application.recruiterPhone || '');
      setCompanyLinkedinUrl(application.companyLinkedinUrl || '');
      setRecruiterLinkedinUrl(application.recruiterLinkedinUrl || '');
      setNotes(application.notes || '');
      setNextFollowUpDate(
        application.nextFollowUpAt ? application.nextFollowUpAt.slice(0, 10) : ''
      );
      setNextDays(application.followUpCadenceDays || 2);
      setFollowUpChannel(application.lastFollowUpChannel || 'Email');
      setFollowUpNote('');
    }
  }, [application]);

  if (!application) return null;

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const nextFollowUpIso = nextFollowUpDate
        ? new Date(`${nextFollowUpDate}T14:00:00Z`).toISOString()
        : null;
      await onUpdateApplication(
        application.id,
        {
          status,
          priority,
          nextAction: nextAction.trim(),
          recruiterName: recruiterName.trim(),
          recruiterEmail: recruiterEmail.trim(),
          recruiterPhone: recruiterPhone.trim(),
          companyLinkedinUrl: companyLinkedinUrl.trim(),
          recruiterLinkedinUrl: recruiterLinkedinUrl.trim(),
          notes: notes.trim(),
          nextFollowUpAt: nextFollowUpIso,
          followUpCompleted: nextFollowUpIso === null,
        },
        status !== application.status
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickFollowUp = async () => {
    setIsSaving(true);
    try {
      await onLogFollowUp(
        application.id,
        followUpChannel,
        followUpNote.trim() ||
          `${application.jobTitle} (${application.company}) — ${followUpChannel} ফলো-আপ সম্পন্ন হয়েছে।`,
        nextDays
      );
      setFollowUpNote('');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePersonalize = async () => {
    setIsPersonalizing(true);
    try {
      await onPersonalizeApplication(application.id);
    } finally {
      setIsPersonalizing(false);
    }
  };

  const handleEnrich = async () => {
    setIsEnriching(true);
    try {
      await onEnrichApplication(application.id);
    } finally {
      setIsEnriching(false);
    }
  };

  const handleComposeRecruiterFollowUp = () => {
    const draft = buildRecruiterFollowUpDraft(application, {
      fullName: candidateName,
      phone: candidatePhone,
      portfolioUrl: candidatePortfolio,
      linkedinUrl: candidateLinkedin,
    });
    onSendFollowUpEmail(application, draft.subject, draft.body, recruiterEmail.trim());
  };

  const activeDocText =
    docTab === 'cv'
      ? application.personalizedCvText || ''
      : docTab === 'cover'
        ? application.personalizedCoverLetter || application.tailoredCoverNote
        : application.personalizedColdEmail || '';

  const handleCopyDoc = async () => {
    if (!activeDocText) return;
    await navigator.clipboard.writeText(activeDocText);
    setCopiedTab(docTab);
    setTimeout(() => setCopiedTab(null), 2000);
  };

  const downloadAsPdf = (content: string, docLabel: string) => {
    if (!content.trim()) return;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 42;
    const maxLineWidth = pageWidth - margin * 2;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(candidateName, margin, margin);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${docLabel} — ${application.jobTitle} at ${application.company}`, margin, margin + 16);

    doc.setDrawColor(203, 213, 225);
    doc.line(margin, margin + 24, pageWidth - margin, margin + 24);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);

    const lines = doc.splitTextToSize(content.replace(/\r\n/g, '\n'), maxLineWidth);
    let y = margin + 44;
    const lineHeight = 14;

    for (const line of lines) {
      if (y > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(String(line), margin, y);
      y += lineHeight;
    }

    const safeName = candidateName.replace(/\s+/g, '_');
    const safeCompany = application.company.replace(/[^a-zA-Z0-9]+/g, '_');
    const safeDoc = docLabel.replace(/\s+/g, '_');
    doc.save(`${safeName}_${safeCompany}_${safeDoc}.pdf`);
  };

  const downloadAsTxt = (content: string, docLabel: string) => {
    if (!content.trim()) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = candidateName.replace(/\s+/g, '_');
    const safeCompany = application.company.replace(/[^a-zA-Z0-9]+/g, '_');
    const safeDoc = docLabel.replace(/\s+/g, '_');
    a.href = url;
    a.download = `${safeName}_${safeCompany}_${safeDoc}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const phoneClean = recruiterPhone.replace(/[^+\d]/g, '');
  const whatsappUrl = phoneClean
    ? `https://wa.me/${phoneClean.replace(/^\+/, '').replace(/^01/, '8801')}`
    : '';

  const hasTailoredDocs = Boolean(application.personalizedCvText?.trim());
  const hasEmailSent = application.timeline.some((evt) => evt.type === 'EMAIL_SENT');
  const hasSubmitted = application.status !== 'Saved' || hasEmailSent;
  const hasFollowedUp = (application.followUpCount || 0) > 0;
  const checklistDoneCount = [hasTailoredDocs, hasSubmitted, hasFollowedUp].filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/35">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative z-50 flex h-full w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900 truncate">
              {application.jobTitle}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{application.company}</span>
              <span aria-hidden="true">·</span>
              <span>{application.location}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatSalaryBn(
                  application.salaryMin,
                  application.salaryMax,
                  application.salaryCurrency || 'BDT'
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{application.skillMatchPct}% মিল</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={application.applyUrl}
              target="_blank"
              rel="noreferrer"
              title={application.applyUrl}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-slate-50"
            >
              <span className="font-mono text-[11px]">
                {formatCleanDomain(application.applyUrl)}
              </span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="বিস্তারিত প্যানেল বন্ধ করুন"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* One-Click Apply Checklist */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                দ্রুত আবেদন চেকলিস্ট
              </h3>
              <span className="rounded bg-white border border-slate-200 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                {checklistDoneCount}/3 সম্পন্ন
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {/* Step 1: Tailor & Download */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  {hasTailoredDocs ? (
                    <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-300 shrink-0" />
                  )}
                  <span className={hasTailoredDocs ? 'text-slate-900 font-medium' : 'text-slate-600'}>
                    ১. এই পদের জন্য কাস্টম CV ও Cover Letter তৈরি/ডাউনলোড
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!hasTailoredDocs ? (
                    <button
                      type="button"
                      onClick={handlePersonalize}
                      disabled={isPersonalizing}
                      className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                    >
                      {isPersonalizing ? 'তৈরি হচ্ছে...' : 'AI তৈরি করুন'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => downloadAsPdf(application.personalizedCvText || '', 'CV')}
                      className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>CV PDF</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Step 2: Submit on Portal or Send via Gmail */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  {hasSubmitted ? (
                    <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-300 shrink-0" />
                  )}
                  <span className={hasSubmitted ? 'text-slate-900 font-medium' : 'text-slate-600'}>
                    ২. পোর্টালে আবেদন জমা দিন অথবা Gmail-এ ইমেইল পাঠান
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={application.applyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span>পোর্টাল খুলুন</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={handleComposeRecruiterFollowUp}
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <Mail className="h-3 w-3" />
                    <span>Gmail</span>
                  </button>
                  {application.status === 'Saved' && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateApplication(application.id, { status: 'Applied' }, false)
                      }
                      className="rounded bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      আবেদন সম্পন্ন
                    </button>
                  )}
                </div>
              </div>

              {/* Step 3: LinkedIn Follow + Follow-Up */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  {hasFollowedUp ? (
                    <CheckSquare className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-300 shrink-0" />
                  )}
                  <span className={hasFollowedUp ? 'text-slate-900 font-medium' : 'text-slate-600'}>
                    ৩. LinkedIn-এ HR ফলো ও ফলো-আপ লগ করুন
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={
                      recruiterLinkedinUrl ||
                      `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                        `${application.company} HR Recruiter Talent Acquisition`
                      )}`
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-slate-50"
                  >
                    <Linkedin className="h-3 w-3" />
                    <span>HR খুঁজুন</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      onLogFollowUp(
                        application.id,
                        'LinkedIn',
                        `${application.company} recruiter outreach & LinkedIn follow`,
                        2
                      )
                    }
                    className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    লগ (+২ দিন)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* AI Personalized CV & Cover Letter Studio */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/35 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-700" />
                  <span>টেমপ্লেট ভিত্তিক Personalized CV ও Cover Letter</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  আপনার আপলোডকৃত CV টেমপ্লেট অনুসরণ করে এই পদের জন্য কাস্টম CV, Cover Letter ও
                  Outreach Email তৈরি করুন।
                </p>
              </div>
              <button
                type="button"
                onClick={handlePersonalize}
                disabled={isPersonalizing}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {isPersonalizing
                    ? 'AI তৈরি করছে...'
                    : application.personalizedCvText
                      ? 'পুনরায় কাস্টমাইজ করুন'
                      : 'AI দিয়ে CV ও Cover Letter তৈরি করুন'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/70 pb-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'cv', label: 'Personalized CV' },
                    { id: 'cover', label: 'Cover Letter' },
                    { id: 'outreach', label: 'Follow-Up / Cold Email' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDocTab(t.id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      docTab === t.id
                        ? 'bg-blue-700 text-white'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeDocText && (
                  <button
                    type="button"
                    onClick={handleCopyDoc}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedTab === docTab ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                )}
                {activeDocText && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadAsTxt(
                        activeDocText,
                        docTab === 'cv' ? 'CV' : docTab === 'cover' ? 'Cover_Letter' : 'Outreach_Email'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <FileText className="h-3 w-3" />
                    <span>TXT</span>
                  </button>
                )}
                {activeDocText && (docTab === 'cv' || docTab === 'cover') && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadAsPdf(
                        activeDocText,
                        docTab === 'cv' ? 'CV' : 'Cover_Letter'
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>PDF ডাউনলোড</span>
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-700 whitespace-pre-wrap">
              {activeDocText ||
                'উপরের "AI দিয়ে CV ও Cover Letter তৈরি করুন" বাটনে ক্লিক করলে এই চাকরির জন্য কাস্টমাইজড CV এবং কভার লেটার এখানে প্রদর্শিত হবে।'}
            </div>
          </div>

          {/* Recruiter & Company Outreach Hub */}
          <form onSubmit={handleSaveDetails} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                রিক্রুটার, ফোন নম্বর ও LinkedIn যোগাযোগ
              </h3>
              <button
                type="button"
                onClick={handleEnrich}
                disabled={isEnriching}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isEnriching ? 'animate-spin' : ''}`} />
                <span>{isEnriching ? 'খোঁজা হচ্ছে...' : 'জব পেজ থেকে কনট্যাক্ট খুঁজুন'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  আবেদনের ধাপ (CRM Stage)
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS_BN[s]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  পরবর্তী ফলো-আপের তারিখ
                </label>
                <input
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  অগ্রাধিকার (Priority)
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as DealPriority)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="High">{PRIORITY_LABELS_BN.High}</option>
                  <option value="Medium">{PRIORITY_LABELS_BN.Medium}</option>
                  <option value="Low">{PRIORITY_LABELS_BN.Low}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  পরবর্তী করণীয় (Next Action)
                </label>
                <input
                  type="text"
                  value={nextAction}
                  onChange={(e) => setNextAction(e.target.value)}
                  placeholder="যেমন: Follow-Up #2: HR-কে কল দিন"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  রিক্রুটার / HR নাম
                </label>
                <input
                  type="text"
                  value={recruiterName}
                  onChange={(e) => setRecruiterName(e.target.value)}
                  placeholder="যেমন: Talent Acquisition Lead"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  রিক্রুটার / কোম্পানির ইমেইল
                </label>
                <input
                  type="email"
                  value={recruiterEmail}
                  onChange={(e) => setRecruiterEmail(e.target.value)}
                  placeholder="hr@company.com"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  সরাসরি ফোন / WhatsApp নম্বর
                </label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="text"
                    value={recruiterPhone}
                    onChange={(e) => setRecruiterPhone(e.target.value)}
                    placeholder="+8801XXXXXXXXX"
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {phoneClean && (
                    <a
                      href={`tel:${phoneClean}`}
                      title="সরাসরি কল করুন"
                      className="inline-flex items-center justify-center rounded-md border border-slate-200 px-2.5 text-slate-700 hover:bg-slate-50"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-700" />
                    </a>
                  )}
                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center rounded-md border border-slate-200 px-2.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      WA
                    </a>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  কোম্পানি LinkedIn পেজ
                </label>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="url"
                    value={companyLinkedinUrl}
                    onChange={(e) => setCompanyLinkedinUrl(e.target.value)}
                    placeholder="https://www.linkedin.com/company/..."
                    className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {(companyLinkedinUrl || application.company) && (
                    <a
                      href={
                        companyLinkedinUrl ||
                        `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(
                          application.company
                        )}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      title="LinkedIn-এ কোম্পানি ফলো করুন"
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100 whitespace-nowrap"
                    >
                      <Linkedin className="h-3 w-3" />
                      <span>Follow</span>
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">
                HR / Hiring Manager খুঁজতে ও LinkedIn-এ মেসেজ দিতে:
              </span>
              <a
                href={
                  recruiterLinkedinUrl ||
                  `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                    `${application.company} HR Recruiter Talent Acquisition`
                  )}`
                }
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
              >
                <Linkedin className="h-3.5 w-3.5" />
                <span>{application.company}-এর HR / Recruiter খুঁজুন</span>
              </a>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                আবেদন ও ইন্টারভিউ নোট
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="আলোচনার বিষয়, কল রেসপন্স বা পরবর্তী করণীয় লিখুন..."
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => onDelete(application.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>আবেদন মুছে ফেলুন</span>
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {isSaving ? 'সংরক্ষণ হচ্ছে...' : 'অবস্থা ও যোগাযোগ সংরক্ষণ করুন'}
              </button>
            </div>
          </form>

          {/* Frequent Follow-Up Action Center */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                <CalendarClock className="h-4 w-4 text-slate-500" />
                <span>নিয়মিত ফলো-আপ অ্যাকশন ({application.followUpCount || 0} বার সম্পন্ন)</span>
              </h3>

              <button
                type="button"
                onClick={handleComposeRecruiterFollowUp}
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Gmail-এ রিক্রুটারকে ইমেইল পাঠান</span>
              </button>
            </div>

            <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-600 mr-1">মাধ্যম:</span>
                {FOLLOWUP_CHANNELS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => setFollowUpChannel(ch)}
                    className={`rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                      followUpChannel === ch
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {CHANNEL_LABELS_BN[ch]}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={followUpNote}
                onChange={(e) => setFollowUpNote(e.target.value)}
                placeholder="ফলো-আপের নোট (যেমন: LinkedIn-এ HR ফলো করা হয়েছে বা কল করা হয়েছে)..."
                className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <span>পরবর্তী ফলো-আপ</span>
                  <select
                    value={nextDays}
                    onChange={(e) => setNextDays(Number(e.target.value))}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900"
                  >
                    <option value={1}>১ কর্মদিবস পর (দ্রুত)</option>
                    <option value={2}>২ কর্মদিবস পর (প্রস্তাবিত)</option>
                    <option value={3}>৩ কর্মদিবস পর</option>
                    <option value={5}>৫ কর্মদিবস পর</option>
                    <option value={0}>ফলো-আপ সমাপ্ত</option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handleQuickFollowUp}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>ফলো-আপ লগ করুন</span>
                </button>
              </div>
            </div>
          </div>

          {/* Resume Summary & Timeline */}
          <div className="border-t border-slate-200 pt-5 space-y-2.5">
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
              <FileText className="h-4 w-4 text-slate-500" />
              <span>সংযুক্ত ফাইল ও দক্ষতা সামঞ্জস্য</span>
            </h3>
            <div className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">{application.resumeFilename}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{METHOD_LABELS_BN[application.submissionMethod]}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>
                মিলে যাওয়া দক্ষতা:{' '}
                {application.matchedSkills.join(', ') || 'সাধারণ সামঞ্জস্য'}
              </span>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              কার্যক্রমের টাইমলাইন
            </h3>
            <div className="space-y-3">
              {application.timeline.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-start justify-between gap-4 border-b border-slate-100 pb-2.5 last:border-b-0"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900">{evt.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">{evt.detail}</div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                    {formatDateBn(evt.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Mail,
  Phone,
  MessageSquare,
  Linkedin,
  ExternalLink,
  RefreshCw,
  Globe,
  MapPin,
  Trash2,
  Check,
  Briefcase,
  User,
  CalendarClock,
  Loader2,
  Pencil,
  Save,
  X,
  FileText,
  Sparkles,
} from 'lucide-react';
import type {
  ApplicationRecord,
  ApplicationStatus,
  FollowUpChannel,
} from '../types';
import { formatCleanDomain } from '../lib/bn';
import { buildWhatsAppUrl, getWebOnlyHref } from '../lib/webLink';

interface OverviewPipelineViewProps {
  applications: ApplicationRecord[];
  candidateName?: string;
  candidatePhone?: string;
  isLoading: boolean;
  focusedApplicationId: string | null;
  onClearFocus: () => void;
  onQuickStatusChange: (app: ApplicationRecord, newStatus: ApplicationStatus) => Promise<void>;
  onUpdateApplication: (
    id: string,
    patch: Partial<ApplicationRecord>,
    triggerEmail?: boolean
  ) => Promise<void>;
  onEnrichApplication: (id: string) => Promise<void>;
  onLogFollowUp: (
    id: string,
    channel: FollowUpChannel,
    note: string,
    nextFollowUpDays: number
  ) => Promise<void>;
  onSendFollowUpEmail: (app: ApplicationRecord) => void;
  onOpenPrepareKit: (app: ApplicationRecord) => void;
  onDeleteApplication: (id: string) => Promise<void>;
  onNavigateToJobs: () => void;
}

type FilterMode = 'All' | 'Due' | 'Applied' | 'Screening' | 'Interview' | 'Offer' | 'Rejected';

const FILTER_TABS: Array<{ id: FilterMode; label: string }> = [
  { id: 'All', label: 'সব' },
  { id: 'Due', label: 'আজকের ফলো-আপ' },
  { id: 'Applied', label: 'আবেদনকৃত' },
  { id: 'Screening', label: 'রিপ্লাই পেয়েছি' },
  { id: 'Interview', label: 'ইন্টারভিউ' },
  { id: 'Offer', label: 'অফার' },
  { id: 'Rejected', label: 'বাতিল' },
];

const STATUS_OPTIONS: Array<{ value: ApplicationStatus; label: string }> = [
  { value: 'Applied', label: 'আবেদনকৃত' },
  { value: 'Screening', label: 'রিপ্লাই পেয়েছি' },
  { value: 'Interview', label: 'ইন্টারভিউ' },
  { value: 'Offer', label: 'অফার' },
  { value: 'Rejected', label: 'বাতিল' },
];

const CHANNEL_LABEL_BN: Record<FollowUpChannel, string> = {
  Phone: 'কল',
  WhatsApp: 'হোয়াটসঅ্যাপ',
  Email: 'ইমেইল',
  LinkedIn: 'লিংকডইন',
  Portal: 'পোর্টাল',
};

function isFollowUpDue(app: ApplicationRecord): boolean {
  if (!app.nextFollowUpAt || app.followUpCompleted) return false;
  if (app.status === 'Rejected' || app.status === 'Withdrawn' || app.status === 'Offer') {
    return false;
  }
  return new Date(app.nextFollowUpAt).getTime() <= Date.now() + 24 * 3600 * 1000;
}

function isOverdue(app: ApplicationRecord): boolean {
  if (!app.nextFollowUpAt || app.followUpCompleted) return false;
  if (app.status === 'Rejected' || app.status === 'Withdrawn' || app.status === 'Offer') {
    return false;
  }
  return new Date(app.nextFollowUpAt).getTime() < Date.now() - 6 * 3600 * 1000;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return 'নির্ধারিত নয়';
  return new Date(iso).toLocaleDateString('bn-BD', {
    month: 'short',
    day: 'numeric',
  });
}

function formatShortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('bn-BD', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatSimpleSalary(
  min: number | null,
  max: number | null,
  currency: string = 'BDT'
): string {
  if (!min && !max) return '';
  const sym = currency === 'BDT' ? '৳' : currency === 'USD' ? '$' : `${currency} `;
  const fmt = (n: number) => `${sym}${n.toLocaleString('en-US')}`;
  if (min && max && min !== max) return `${fmt(min)}–${fmt(max)}`;
  if (min) return `${fmt(min)}+`;
  return `সর্বোচ্চ ${fmt(max!)}`;
}

interface ChasingCardProps {
  app: ApplicationRecord;
  candidateName?: string;
  candidatePhone?: string;
  isFocused: boolean;
  onQuickStatusChange: (app: ApplicationRecord, newStatus: ApplicationStatus) => Promise<void>;
  onUpdateApplication: (id: string, patch: Partial<ApplicationRecord>) => Promise<void>;
  onEnrichApplication: (id: string) => Promise<void>;
  onLogFollowUp: (
    id: string,
    channel: FollowUpChannel,
    note: string,
    nextFollowUpDays: number
  ) => Promise<void>;
  onSendFollowUpEmail: (app: ApplicationRecord) => void;
  onOpenPrepareKit: (app: ApplicationRecord) => void;
  onDeleteApplication: (id: string) => Promise<void>;
}

const RecruiterChasingCard: React.FC<ChasingCardProps> = ({
  app,
  candidateName,
  candidatePhone,
  isFocused,
  onQuickStatusChange,
  onUpdateApplication,
  onEnrichApplication,
  onLogFollowUp,
  onSendFollowUpEmail,
  onOpenPrepareKit,
  onDeleteApplication,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLogging, setIsLogging] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [recruiterName, setRecruiterName] = useState(app.recruiterName || '');
  const [recruiterEmail, setRecruiterEmail] = useState(app.recruiterEmail || '');
  const [recruiterPhone, setRecruiterPhone] = useState(app.recruiterPhone || '');
  const [companyWebsite, setCompanyWebsite] = useState(app.companyWebsite || '');
  const [companyAddress, setCompanyAddress] = useState(app.companyAddress || '');

  useEffect(() => {
    setRecruiterName(app.recruiterName || '');
    setRecruiterEmail(app.recruiterEmail || '');
    setRecruiterPhone(app.recruiterPhone || '');
    setCompanyWebsite(app.companyWebsite || '');
    setCompanyAddress(app.companyAddress || '');
  }, [
    app.recruiterName,
    app.recruiterEmail,
    app.recruiterPhone,
    app.companyWebsite,
    app.companyAddress,
  ]);

  useEffect(() => {
    if (isFocused && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isFocused]);

  const phoneClean = (app.recruiterPhone || '').replace(/[^+\d]/g, '');
  const waSignoff = [candidateName?.trim(), candidatePhone?.trim() ? `(${candidatePhone.trim()})` : '']
    .filter(Boolean)
    .join(' ');
  const waText =
    (app.followUpCount || 0) > 0
      ? app.preparedKit?.followUpScript ||
        `Hello ${app.recruiterName || `${app.company} HR team`}, following up on my application for ${app.jobTitle} at ${app.company}. Let me know if we can connect briefly.${waSignoff ? ` — ${waSignoff}` : ''}`
      : app.preparedKit?.chatOrCallScript ||
        `Hello ${app.recruiterName || `${app.company} HR team`}, I just applied for ${app.jobTitle} at ${app.company} (${app.applyUrl}). Would love to connect briefly.${waSignoff ? ` — ${waSignoff}` : ''}`;
  const waUrl = buildWhatsAppUrl({ phone: app.recruiterPhone, text: waText });
  const companyLinkedin =
    app.companyLinkedinUrl ||
    `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(
      app.company
    )}`;
  const findHrLinkedin =
    app.recruiterLinkedinUrl ||
    `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
      `${app.company} HR Recruiter Talent Acquisition`
    )}`;
  const googleHrUrl = `https://www.google.com/search?q=${encodeURIComponent(
    `"${app.company}" HR email phone Bangladesh`
  )}`;

  const due = isFollowUpDue(app);
  const overdue = isOverdue(app);
  const salaryStr = formatSimpleSalary(app.salaryMin, app.salaryMax, app.salaryCurrency);
  const logs = app.followUpLogs || [];
  const chosenCvSource =
    app.selectedCvSource || app.preparedKit?.selectedCvSource || 'portfolio';

  const handleSaveContact = async () => {
    setIsSaving(true);
    try {
      await onUpdateApplication(app.id, {
        recruiterName: recruiterName.trim(),
        recruiterEmail: recruiterEmail.trim(),
        recruiterPhone: recruiterPhone.trim(),
        companyWebsite: companyWebsite.trim(),
        companyAddress: companyAddress.trim(),
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFetchInfo = async () => {
    setIsEnriching(true);
    try {
      await onEnrichApplication(app.id);
    } finally {
      setIsEnriching(false);
    }
  };

  const handleQuickLog = async (channel: FollowUpChannel, nextDays = 2) => {
    setIsLogging(true);
    try {
      const label = CHANNEL_LABEL_BN[channel] || channel;
      const note =
        noteInput.trim() || `${label} ফলো-আপ করা হয়েছে — ${app.recruiterName || app.company}`;
      await onLogFollowUp(app.id, channel, note, nextDays);
      setNoteInput('');
    } finally {
      setIsLogging(false);
    }
  };

  const handleMarkDone = async () => {
    await onUpdateApplication(app.id, {
      followUpCompleted: true,
      nextFollowUpAt: null,
    });
  };

  const handleSnooze = async (days: number) => {
    const nextDate = new Date(Date.now() + days * 24 * 3600 * 1000).toISOString();
    await onUpdateApplication(app.id, {
      followUpCompleted: false,
      nextFollowUpAt: nextDate,
    });
  };

  const websiteHref =
    app.companyWebsite && !/^https?:\/\//i.test(app.companyWebsite)
      ? `https://${app.companyWebsite}`
      : app.companyWebsite;

  return (
    <div
      ref={cardRef}
      className={`rounded-lg border bg-white p-5 space-y-4 transition-colors ${
        isFocused
          ? 'border-blue-600 ring-2 ring-blue-100'
          : overdue
            ? 'border-red-200'
            : due
              ? 'border-amber-200'
              : 'border-slate-200'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900">
              {app.jobTitle}
            </h3>
            {app.roleCategory === 'Sales & Marketing' && (
              <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                সেলস / মার্কেটিং / বিডি
              </span>
            )}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
              যোগাযোগ #{app.followUpCount || 0}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                chosenCvSource === 'generated'
                  ? 'border border-slate-200 bg-slate-50 text-slate-700'
                  : 'border border-blue-200 bg-blue-50 text-blue-800'
              }`}
            >
              {chosenCvSource === 'generated'
                ? 'তৈরিকৃত সিভি'
                : 'পোর্টফোলিও সিভি (মূল)'}
            </span>
            {overdue ? (
              <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                সময় পার হয়েছে ({formatShortDate(app.nextFollowUpAt)})
              </span>
            ) : due ? (
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                আজ ফলো-আপ বাকি
              </span>
            ) : app.nextFollowUpAt && !app.followUpCompleted ? (
              <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                <CalendarClock className="h-3 w-3" />
                পরবর্তী: {formatShortDate(app.nextFollowUpAt)}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">{app.company}</span>
            <span className="text-slate-300">·</span>
            <span>{app.location}</span>
            {salaryStr && (
              <>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-slate-700">{salaryStr}</span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <a
              href={getWebOnlyHref(app.applyUrl)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-700 hover:underline"
            >
              <span>{formatCleanDomain(app.applyUrl)}</span>
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
            {app.resumeFilename && (
              <>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                  <FileText className="h-3 w-3" />
                  <span className="max-w-[220px] truncate">{app.resumeFilename}</span>
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="আবেদনের অবস্থা"
            value={app.status}
            onChange={(e) => onQuickStatusChange(app, e.target.value as ApplicationStatus)}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none cursor-pointer"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onDeleteApplication(app.id)}
                className="rounded bg-red-600 px-2 py-1.5 text-[11px] font-medium text-white hover:bg-red-700 cursor-pointer"
              >
                মুছুন
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded border border-slate-200 px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                বাতিল
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="তালিকা থেকে সরান"
              title="সরান"
              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Company & Recruiter Info Box */}
      <div className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-600">
            কোম্পানি ও রিক্রুটারের তথ্য
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFetchInfo}
              disabled={isEnriching}
              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
            >
              {isEnriching ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              <span>{isEnriching ? 'খোঁজা হচ্ছে...' : 'তথ্য আনুন'}</span>
            </button>

            {!isEditing ? (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
                <span>তথ্য এডিট</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSaveContact}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-3 w-3" />
                  <span>{isSaving ? 'সেভ হচ্ছে...' : 'সেভ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  aria-label="বাতিল"
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="text"
              value={recruiterName}
              onChange={(e) => setRecruiterName(e.target.value)}
              placeholder="রিক্রুটার / এইচআর-এর নাম"
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="email"
              value={recruiterEmail}
              onChange={(e) => setRecruiterEmail(e.target.value)}
              placeholder="ব্যক্তিগত / এইচআর ইমেইল"
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={recruiterPhone}
              onChange={(e) => setRecruiterPhone(e.target.value)}
              placeholder="ফোন / হোয়াটসঅ্যাপ (+8801...)"
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={companyWebsite}
              onChange={(e) => setCompanyWebsite(e.target.value)}
              placeholder="কোম্পানির ওয়েবসাইট (https://...)"
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={companyAddress}
              onChange={(e) => setCompanyAddress(e.target.value)}
              placeholder="অফিসের ঠিকানা"
              className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none sm:col-span-2 lg:col-span-2"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex items-center gap-2 text-slate-700">
              <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">
                {app.recruiterName ? (
                  <strong className="font-medium text-slate-900">{app.recruiterName}</strong>
                ) : (
                  <span className="text-slate-400">রিক্রুটারের নাম যোগ করা হয়নি</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 text-slate-700">
              <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate font-mono text-[11px]">
                {app.recruiterEmail ? (
                  <span className="text-blue-700">{app.recruiterEmail}</span>
                ) : (
                  <span className="font-sans text-slate-400">ইমেইল পাওয়া যায়নি</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 text-slate-700">
              <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate font-mono text-[11px]">
                {app.recruiterPhone ? (
                  <span className="text-emerald-700">{app.recruiterPhone}</span>
                ) : (
                  <span className="font-sans text-slate-400">ফোন নম্বর পাওয়া যায়নি</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 text-slate-700">
              <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              {websiteHref ? (
                <a
                  href={websiteHref}
                  target="_blank"
                  rel="noreferrer"
                  className="truncate text-blue-700 hover:underline"
                >
                  {formatCleanDomain(websiteHref)}
                </a>
              ) : (
                <span className="text-slate-400">ওয়েবসাইট পাওয়া যায়নি</span>
              )}
            </div>

            <div className="flex items-center gap-2 text-slate-700 sm:col-span-2 lg:col-span-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate">{app.companyAddress || app.location}</span>
            </div>
          </div>
        )}

        {app.companySummary && (
          <p className="border-t border-slate-200 pt-2 text-[11px] leading-relaxed text-slate-600 line-clamp-2">
            {app.companySummary}
          </p>
        )}
      </div>

      {/* Direct Chasing Action Buttons */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <button
          type="button"
          onClick={() => onOpenPrepareKit(app)}
          className="col-span-2 inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-blue-700" />
          <span>সিভি বেছে নিন / এডিট ও স্ক্রিপ্ট</span>
        </button>

        <button
          type="button"
          onClick={() => onSendFollowUpEmail(app)}
          className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer"
        >
          <Mail className="h-3.5 w-3.5" />
          <span>ইমেইল ড্রাফট</span>
        </button>

        {phoneClean ? (
          <a
            href={`tel:${phoneClean}`}
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <Phone className="h-3.5 w-3.5" />
            <span>কল করুন</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5" />
            <span>+ ফোন নম্বর যোগ</span>
          </button>
        )}

        <a
          href={waUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>{phoneClean ? 'হোয়াটসঅ্যাপ' : 'হোয়াটসঅ্যাপে পাঠান'}</span>
        </a>

        <a
          href={companyLinkedin}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Linkedin className="h-3.5 w-3.5 text-blue-700" />
          <span>কোম্পানি লিংকডইন</span>
        </a>

        <a
          href={findHrLinkedin}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <User className="h-3.5 w-3.5 text-blue-700" />
          <span>এইচআর খুঁজুন</span>
        </a>

        <a
          href={googleHrUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <span>গুগল এইচআর</span>
        </a>
      </div>

      {/* Quick Follow-Up Log Strip */}
      <div className="border-t border-slate-100 pt-3 space-y-2.5">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="দ্রুত নোট লিখুন (যেমন: এইচআর-কে কল করেছি, মঙ্গলবার আবার কথা বলতে বলেছেন)..."
            className="flex-1 min-h-[44px] sm:min-h-[34px] rounded-md border border-slate-200 bg-white px-3 py-2 text-[15px] sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={isLogging}
              onClick={() => handleQuickLog('Phone', 2)}
              className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              কল করেছি
            </button>
            <button
              type="button"
              disabled={isLogging}
              onClick={() => handleQuickLog('WhatsApp', 2)}
              className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              হোয়াটসঅ্যাপ
            </button>
            <button
              type="button"
              disabled={isLogging}
              onClick={() => handleQuickLog('Email', 2)}
              className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              ইমেইল
            </button>
            <button
              type="button"
              disabled={isLogging}
              onClick={() => handleQuickLog('LinkedIn', 2)}
              className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              লিংকডইন মেসেজ
            </button>

            <span className="mx-0.5 text-slate-200">|</span>

            <button
              type="button"
              onClick={() => handleSnooze(2)}
              className="rounded px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              +২ দিন
            </button>
            <button
              type="button"
              onClick={() => handleSnooze(3)}
              className="rounded px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              +৩ দিন
            </button>
            {!app.followUpCompleted && (
              <button
                type="button"
                onClick={handleMarkDone}
                className="inline-flex items-center gap-0.5 rounded px-2 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer"
              >
                <Check className="h-3 w-3" />
                <span>সম্পন্ন</span>
              </button>
            )}
          </div>
        </div>

        {/* Recent Follow-Up Log Entries */}
        {logs.length > 0 && (
          <div className="space-y-1 pl-1">
            {logs.slice(0, 4).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-baseline gap-2 text-[11px] text-slate-600"
              >
                <span className="text-[10px] text-slate-400">
                  {formatShortDateTime(entry.timestamp)}
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                  {CHANNEL_LABEL_BN[entry.channel] || entry.channel}
                </span>
                <span className="text-slate-700">{entry.note}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const OverviewPipelineView: React.FC<OverviewPipelineViewProps> = ({
  applications,
  candidateName,
  candidatePhone,
  isLoading,
  focusedApplicationId,
  onClearFocus,
  onQuickStatusChange,
  onUpdateApplication,
  onEnrichApplication,
  onLogFollowUp,
  onSendFollowUpEmail,
  onOpenPrepareKit,
  onDeleteApplication,
  onNavigateToJobs,
}) => {
  const [filterMode, setFilterMode] = useState<FilterMode>('All');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (focusedApplicationId) {
      setFilterMode('All');
      setSearchQuery('');
      const timer = setTimeout(() => {
        onClearFocus();
      }, 4500);
      return () => clearTimeout(timer);
    }
  }, [focusedApplicationId, onClearFocus]);

  const metrics = useMemo(() => {
    const dueCount = applications.filter(isFollowUpDue).length;
    const withContact = applications.filter(
      (a) => Boolean(a.recruiterEmail?.trim()) || Boolean(a.recruiterPhone?.trim())
    ).length;
    const totalTouches = applications.reduce((sum, a) => sum + (a.followUpCount || 0), 0);
    return {
      applied: applications.length,
      dueCount,
      withContact,
      totalTouches,
    };
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications
      .filter((app) => {
        if (filterMode === 'Due') {
          if (!isFollowUpDue(app)) return false;
        } else if (filterMode !== 'All' && app.status !== filterMode) {
          return false;
        }
        if (!q) return true;
        return (
          app.jobTitle.toLowerCase().includes(q) ||
          app.company.toLowerCase().includes(q) ||
          (app.recruiterName || '').toLowerCase().includes(q) ||
          (app.recruiterEmail || '').toLowerCase().includes(q) ||
          (app.recruiterPhone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (focusedApplicationId) {
          if (a.id === focusedApplicationId) return -1;
          if (b.id === focusedApplicationId) return 1;
        }
        return new Date(b.appliedAt).getTime() - new Date(a.appliedAt).getTime();
      });
  }, [applications, filterMode, searchQuery, focusedApplicationId]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-lg border border-slate-200 bg-white"
            />
          ))}
        </div>
        <div className="h-56 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact 4-Stat Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">মোট আবেদন</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.applied}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFilterMode('Due')}
          className="rounded-lg border border-slate-200 bg-white px-4 py-3.5 text-left hover:border-amber-300 transition-colors cursor-pointer"
        >
          <div className="text-[11px] font-medium text-slate-500">ফলো-আপ বাকি</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              metrics.dueCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {metrics.dueCount}
          </div>
        </button>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">ইমেইল / ফোন আছে</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {metrics.withContact}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-3.5">
          <div className="text-[11px] font-medium text-slate-500">মোট যোগাযোগ</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {metrics.totalTouches}
          </div>
        </div>
      </div>

      {/* Filter Strip + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-lg bg-slate-100 p-1">
          {FILTER_TABS.map((tab) => {
            const active = filterMode === tab.id;
            const count =
              tab.id === 'All'
                ? applications.length
                : tab.id === 'Due'
                  ? metrics.dueCount
                  : applications.filter((a) => a.status === tab.id).length;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`min-h-[40px] sm:min-h-[34px] shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-1 font-mono text-[11px] text-slate-400">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="কোম্পানি, রিক্রুটার, ফোন খুঁজুন..."
            className="w-full min-h-[44px] sm:min-h-[36px] rounded-md border border-slate-200 bg-white py-2 pl-8 pr-3 text-[15px] sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Chasing Cards List */}
      {filteredApps.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
          <Briefcase className="h-8 w-8 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">
            এখানে এখনো কোনো ফলো-আপ নেই
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            <strong>চাকরি</strong> পেজ থেকে যেকোনো চাকরিতে <strong>প্রস্তুতি ও আবেদন</strong> খুলে{' '}
            <strong>আবেদন করেছি — ফলো-আপে নিন</strong> চাপলে কোম্পানি ও রিক্রুটারের তথ্যসহ এখানে চলে
            আসবে।
          </p>
          <button
            type="button"
            onClick={onNavigateToJobs}
            className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer"
          >
            বাংলাদেশের চাকরি দেখুন
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredApps.map((app) => (
            <RecruiterChasingCard
              key={app.id}
              app={app}
              candidateName={candidateName}
              candidatePhone={candidatePhone}
              isFocused={focusedApplicationId === app.id}
              onQuickStatusChange={onQuickStatusChange}
              onUpdateApplication={onUpdateApplication}
              onEnrichApplication={onEnrichApplication}
              onLogFollowUp={onLogFollowUp}
              onSendFollowUpEmail={onSendFollowUpEmail}
              onOpenPrepareKit={onOpenPrepareKit}
              onDeleteApplication={onDeleteApplication}
            />
          ))}
        </div>
      )}
    </div>
  );
};

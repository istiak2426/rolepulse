import React, { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  CheckCircle2,
  X,
  Phone,
  Mail,
  Building2,
  ArrowRight,
  Loader2,
  Copy,
  Check,
  Sparkles,
  ImagePlus,
  Link2,
} from 'lucide-react';
import type { EvaluatedJob, RoleCategory, SyncMeta } from '../types';

interface JobFeedViewProps {
  jobs: EvaluatedJob[];
  syncMeta: SyncMeta;
  preferredRoleCategories?: string[];
  preferredKeywords?: string;
  isSyncing: boolean;
  isApplyingJobId: string | null;
  onPrepareJob: (job: EvaluatedJob) => void;
  onGoToFollowUp: (applicationId: string) => void;
  onExtractJob: (payload: { url?: string; file?: File | null }) => Promise<boolean>;
  onImportJob: (payload: {
    applyUrl: string;
    title: string;
    company: string;
    location: string;
    workMode: 'Remote' | 'Hybrid' | 'On-site';
    salaryMin?: number;
    salaryMax?: number;
    skillsText: string;
    description: string;
    recruiterEmail?: string;
    recruiterPhone?: string;
  }) => Promise<void>;
}

type CategoryTab = 'ALL' | 'PREFERRED' | RoleCategory;

function formatSimpleSalary(
  min: number | null,
  max: number | null,
  currency: string = 'BDT'
): string {
  if (!min && !max) return 'আলোচনা সাপেক্ষে / উল্লেখ নেই';
  const sym = currency === 'BDT' ? '৳' : currency === 'USD' ? '$' : `${currency} `;
  const fmt = (n: number) => `${sym}${n.toLocaleString('en-US')}`;
  if (min && max && min !== max) return `${fmt(min)}–${fmt(max)}${currency === 'BDT' ? '/মাস' : ''}`;
  if (min) return `${fmt(min)}+${currency === 'BDT' ? '/মাস' : ''}`;
  return `সর্বোচ্চ ${fmt(max!)}${currency === 'BDT' ? '/মাস' : ''}`;
}

export const JobFeedView: React.FC<JobFeedViewProps> = ({
  jobs,
  syncMeta,
  preferredRoleCategories = [],
  preferredKeywords = '',
  isSyncing,
  isApplyingJobId,
  onPrepareJob,
  onGoToFollowUp,
  onExtractJob,
  onImportJob,
}) => {
  const hasPreferences =
    preferredRoleCategories.length > 0 || Boolean(preferredKeywords.trim());
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('ALL');
  const [searchText, setSearchText] = useState('');
  const [showAddLink, setShowAddLink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Quick Extract Bar state (image upload / paste / drag-drop + URL)
  const [captureUrl, setCaptureUrl] = useState('');
  const [captureFile, setCaptureFile] = useState<File | null>(null);
  const [capturePreview, setCapturePreview] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const [importUrl, setImportUrl] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [importCompany, setImportCompany] = useState('');
  const [importLocation, setImportLocation] = useState('Dhaka, Bangladesh');
  const [importRecruiterEmail, setImportRecruiterEmail] = useState('');
  const [importRecruiterPhone, setImportRecruiterPhone] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const attachCaptureFile = (file: File | null) => {
    if (capturePreview) {
      URL.revokeObjectURL(capturePreview);
    }
    if (file && file.type.startsWith('image/')) {
      setCaptureFile(file);
      setCapturePreview(URL.createObjectURL(file));
    } else {
      setCaptureFile(null);
      setCapturePreview(null);
    }
  };

  const handleExtractSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captureUrl.trim() && !captureFile) return;
    setIsExtracting(true);
    try {
      const ok = await onExtractJob({
        url: captureUrl.trim() || undefined,
        file: captureFile,
      });
      if (ok) {
        setCaptureUrl('');
        attachCaptureFile(null);
      }
    } finally {
      setIsExtracting(false);
    }
  };

  const keywordTokens = useMemo(
    () =>
      preferredKeywords
        .split(',')
        .map((k) => k.trim().toLowerCase())
        .filter((k) => k.length >= 2),
    [preferredKeywords]
  );

  const isJobPreferred = (job: EvaluatedJob): boolean => {
    const catMatch =
      preferredRoleCategories.length > 0 &&
      preferredRoleCategories.includes(job.roleCategory || 'Tech');
    const kwMatch =
      keywordTokens.length > 0 &&
      keywordTokens.some(
        (kw) =>
          job.title.toLowerCase().includes(kw) ||
          job.description.toLowerCase().includes(kw) ||
          job.requiredSkills.some((s) => s.toLowerCase().includes(kw))
      );
    return catMatch || kwMatch;
  };

  const counts = useMemo(() => {
    const sales = jobs.filter((j) => (j.roleCategory || 'Tech') === 'Sales & Marketing').length;
    const tech = jobs.filter((j) => (j.roleCategory || 'Tech') === 'Tech').length;
    const preferred = hasPreferences ? jobs.filter(isJobPreferred).length : 0;
    return { all: jobs.length, sales, tech, preferred };
  }, [jobs, preferredRoleCategories, keywordTokens, hasPreferences]);

  const filteredJobs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return jobs
      .filter((job) => {
        if (categoryTab === 'PREFERRED' && !isJobPreferred(job)) {
          return false;
        }
        if (
          categoryTab !== 'ALL' &&
          categoryTab !== 'PREFERRED' &&
          (job.roleCategory || 'Tech') !== categoryTab
        ) {
          return false;
        }
        if (!q) return true;
        return (
          job.title.toLowerCase().includes(q) ||
          job.company.toLowerCase().includes(q) ||
          job.location.toLowerCase().includes(q) ||
          job.source.toLowerCase().includes(q) ||
          (job.recruiterEmail || '').toLowerCase().includes(q) ||
          (job.recruiterPhone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (hasPreferences) {
          const aPref = isJobPreferred(a) ? 0 : 1;
          const bPref = isJobPreferred(b) ? 0 : 1;
          if (aPref !== bPref) return aPref - bPref;
        }

        const aBd = (a.region || 'Bangladesh') === 'Bangladesh' ? 0 : 1;
        const bBd = (b.region || 'Bangladesh') === 'Bangladesh' ? 0 : 1;
        if (aBd !== bBd) return aBd - bBd;

        if (a.evaluation.skillMatchPct !== b.evaluation.skillMatchPct) {
          return b.evaluation.skillMatchPct - a.evaluation.skillMatchPct;
        }

        return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
      });
  }, [jobs, categoryTab, searchText, preferredRoleCategories, keywordTokens, hasPreferences]);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim() || !importTitle.trim() || !importCompany.trim()) return;
    setIsImporting(true);
    try {
      await onImportJob({
        applyUrl: importUrl.trim(),
        title: importTitle.trim(),
        company: importCompany.trim(),
        location: importLocation.trim() || 'Dhaka, Bangladesh',
        workMode: 'On-site',
        skillsText: '',
        description: '',
        recruiterEmail: importRecruiterEmail.trim() || undefined,
        recruiterPhone: importRecruiterPhone.trim() || undefined,
      });
      setImportUrl('');
      setImportTitle('');
      setImportCompany('');
      setImportRecruiterEmail('');
      setImportRecruiterPhone('');
      setShowAddLink(false);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Quick Capture Bar: Upload Circular Screenshot / Paste Image or Insert Job Link */}
      <form
        onSubmit={handleExtractSubmit}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped && dropped.type.startsWith('image/')) {
            attachCaptureFile(dropped);
          }
        }}
        onPaste={(e) => {
          const items = Array.from(e.clipboardData?.items || []);
          const imgItem = items.find((it) => it.type.startsWith('image/'));
          if (imgItem) {
            const pastedFile = imgItem.getAsFile();
            if (pastedFile) {
              attachCaptureFile(pastedFile);
            }
          }
        }}
        className={`rounded-lg border bg-white p-4 space-y-2.5 transition-colors ${
          isDragOver ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-100' : 'border-blue-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              ছবি আপলোড করুন অথবা চাকরির লিংক দিন
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-600">
              ফেসবুক/হোয়াটসঅ্যাপ সার্কুলারের ছবি আপলোড (বা পেস্ট) করুন অথবা যেকোনো চাকরির লিংক দিন — প্রয়োজনীয় তথ্য বের করে সরাসরি সিভি পাঠানো ও ফলো-আপ ধাপে নিয়ে যাবে।
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddLink((v) => !v)}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
          >
            {showAddLink ? 'ম্যানুয়াল ফর্ম বন্ধ করুন' : 'ম্যানুয়ালি লিখুন'}
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={captureUrl}
              onChange={(e) => setCaptureUrl(e.target.value)}
              placeholder="যেকোনো চাকরির লিংক পেস্ট করুন (যেমন: https://bdjobs.com/...)"
              disabled={isExtracting}
              className="w-full rounded-md border border-slate-200 bg-slate-50/60 py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0">
            <ImagePlus className="h-3.5 w-3.5 text-blue-700" />
            <span>{captureFile ? 'ছবি বদলান' : 'ছবি আপলোড'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={isExtracting}
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                attachCaptureFile(file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>

          <button
            type="submit"
            disabled={isExtracting || (!captureUrl.trim() && !captureFile)}
            className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isExtracting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>তথ্য সংগ্রহ হচ্ছে...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <span>তথ্য বের করে শুরু করুন</span>
              </>
            )}
          </button>
        </div>

        {captureFile && capturePreview && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50/50 px-2.5 py-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={capturePreview}
                alt="আপলোড করা সার্কুলারের প্রিভিউ"
                className="h-10 w-10 rounded border border-slate-200 object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-slate-900">
                  {captureFile.name}
                </div>
                <div className="text-[10px] text-slate-500">
                  {(captureFile.size / 1024).toFixed(0)} KB · প্রস্তুত, এখন ডান পাশের বাটনে চাপ দিন
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => attachCaptureFile(null)}
              aria-label="ছবি সরান"
              className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </form>

      {/* Top Bar: Category Tabs + Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-lg bg-slate-100 p-1">
          {hasPreferences && (
            <button
              type="button"
              onClick={() => setCategoryTab('PREFERRED')}
              className={`min-h-[40px] sm:min-h-[34px] shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                categoryTab === 'PREFERRED'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-blue-700 hover:bg-white/70'
              }`}
            >
              আমার পছন্দের{' '}
              <span
                className={`ml-1 font-mono text-[11px] ${
                  categoryTab === 'PREFERRED' ? 'text-blue-100' : 'text-blue-500'
                }`}
              >
                {counts.preferred}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCategoryTab('ALL')}
            className={`min-h-[40px] sm:min-h-[34px] shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              categoryTab === 'ALL'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সব <span className="ml-1 font-mono text-[11px] text-slate-400">{counts.all}</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoryTab('Sales & Marketing')}
            className={`min-h-[40px] sm:min-h-[34px] shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              categoryTab === 'Sales & Marketing'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            সেলস ও মার্কেটিং{' '}
            <span className="ml-1 font-mono text-[11px] text-slate-400">{counts.sales}</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoryTab('Tech')}
            className={`min-h-[40px] sm:min-h-[34px] shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              categoryTab === 'Tech'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            আইটি / নেটওয়ার্কিং / সফটওয়্যার{' '}
            <span className="ml-1 font-mono text-[11px] text-slate-400">{counts.tech}</span>
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="পদের নাম, কোম্পানি খুঁজুন..."
            className="w-full min-h-[44px] sm:min-h-[36px] rounded-md border border-slate-200 bg-white py-2 pl-8 pr-3 text-[15px] sm:text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Add Job Link Form */}
      {showAddLink && (
        <form
          onSubmit={handleImportSubmit}
          className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">
              বাংলাদেশের নতুন চাকরির লিংক নিজে যোগ করুন
            </h2>
            <button
              type="button"
              onClick={() => setShowAddLink(false)}
              aria-label="বন্ধ করুন"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <input
              type="url"
              required
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="চাকরির ওয়েব লিংক (https://...)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="পদের নাম *"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={importCompany}
              onChange={(e) => setImportCompany(e.target.value)}
              placeholder="কোম্পানির নাম *"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={importLocation}
              onChange={(e) => setImportLocation(e.target.value)}
              placeholder="লোকেশন (Dhaka, Bangladesh)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="email"
              value={importRecruiterEmail}
              onChange={(e) => setImportRecruiterEmail(e.target.value)}
              placeholder="রিক্রুটার ইমেইল (ঐচ্ছিক)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={importRecruiterPhone}
              onChange={(e) => setImportRecruiterPhone(e.target.value)}
              placeholder="রিক্রুটার ফোন (ঐচ্ছিক)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddLink(false)}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isImporting}
              className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isImporting ? 'সেভ হচ্ছে...' : 'চাকরি যোগ করুন'}
            </button>
          </div>
        </form>
      )}

      {/* Bangla instruction line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 px-0.5">
        <span>
          যেকোনো চাকরিতে <strong className="font-semibold text-slate-800">প্রস্তুতি ও আবেদন</strong>{' '}
          বাটনে ক্লিক করুন — আগে ঠিক করুন কোন সিভি যাবে (আপনার মূল পোর্টফোলিও সিভি অগ্রাধিকার পাবে),
          চাইলে তৈরিকৃত সিভি ও কভার লেটার এডিট করুন, তারপর <strong className="font-semibold text-slate-800">ফলো-আপ</strong>-এ নিয়ে যান।
        </span>
        {syncMeta.lastSyncedAt && (
          <span className="font-mono text-slate-500">
            দেখানো হচ্ছে {filteredJobs.length} / মোট {jobs.length}টি · আপডেট:{' '}
            {new Date(syncMeta.lastSyncedAt).toLocaleString('en-GB', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        )}
      </div>

      {/* Job List */}
      {isSyncing && jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
          <p className="mt-3 text-xs font-medium text-slate-700">
            বাংলাদেশের সেলস, মার্কেটিং, বিজনেস ডেভেলপমেন্ট ও আইটি চাকরি লোড হচ্ছে...
          </p>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
          <Building2 className="h-7 w-7 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">কোনো চাকরি পাওয়া যায়নি</h3>
          <p className="mt-1 text-xs text-slate-500">
            সার্চ খালি করুন অথবা উপরে <strong>নতুন চাকরি আনুন</strong> বাটনে ক্লিক করুন।
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {filteredJobs.map((job) => {
            const isSales = (job.roleCategory || 'Tech') === 'Sales & Marketing';
            const isBusy = isApplyingJobId === job.id;

            return (
              <div
                key={job.id}
                className="flex flex-col justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70 transition-colors sm:flex-row sm:items-center sm:px-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {job.title}
                    </h3>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        isSales
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {isSales ? 'সেলস / মার্কেটিং / বিডি' : 'আইটি / নেটওয়ার্কিং / সফটওয়্যার'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{job.company}</span>
                    <span className="text-slate-300">·</span>
                    <span>{job.location}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-700">
                      {formatSimpleSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}
                    </span>
                  </div>

                  {/* Exact URL row — opens pre-click suggestion before launching browser web link */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onPrepareJob(job)}
                      title={`লিংক খোলার আগে করণীয় দেখুন: ${job.applyUrl}`}
                      className="max-w-md truncate font-mono text-left text-blue-700 hover:underline cursor-pointer"
                    >
                      {job.applyUrl}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(job.applyUrl);
                        setCopiedId(job.id);
                        setTimeout(() => setCopiedId((c) => (c === job.id ? null : c)), 1600);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      {copiedId === job.id ? (
                        <>
                          <Check className="h-2.5 w-2.5 text-emerald-600" />
                          <span>কপি হয়েছে</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-2.5 w-2.5" />
                          <span>লিংক কপি</span>
                        </>
                      )}
                    </button>
                    {job.preparedKit && (
                      <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        {job.preparedKit.selectedCvSource === 'generated'
                          ? 'তৈরিকৃত সিভি নির্বাচিত'
                          : 'পোর্টফোলিও সিভি নির্বাচিত'}
                      </span>
                    )}
                  </div>

                  {(job.recruiterEmail || job.recruiterPhone) && (
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
                      {job.recruiterEmail && (
                        <span className="inline-flex items-center gap-1 font-mono text-blue-700">
                          <Mail className="h-3 w-3" />
                          {job.recruiterEmail}
                        </span>
                      )}
                      {job.recruiterPhone && (
                        <span className="inline-flex items-center gap-1 font-mono text-emerald-700">
                          <Phone className="h-3 w-3" />
                          {job.recruiterPhone}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid w-full grid-cols-2 gap-2 shrink-0 sm:flex sm:w-auto sm:items-center">
                  <button
                    type="button"
                    onClick={() => onPrepareJob(job)}
                    className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    <span>ওয়েব লিংক</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>

                  {job.alreadyApplied && job.applicationId ? (
                    <button
                      type="button"
                      onClick={() => onGoToFollowUp(job.applicationId!)}
                      className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>ফলো-আপ</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onPrepareJob(job)}
                      className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>সেভ হচ্ছে...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>প্রস্তুতি ও আবেদন</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

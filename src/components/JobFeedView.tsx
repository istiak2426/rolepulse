import React, { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  CheckCircle2,
  Plus,
  X,
  Phone,
  Mail,
  Building2,
  ArrowRight,
  Loader2,
  Copy,
  Check,
  Sparkles,
} from 'lucide-react';
import type { EvaluatedJob, RoleCategory, SyncMeta } from '../types';

interface JobFeedViewProps {
  jobs: EvaluatedJob[];
  syncMeta: SyncMeta;
  isSyncing: boolean;
  isApplyingJobId: string | null;
  onPrepareJob: (job: EvaluatedJob) => void;
  onGoToFollowUp: (applicationId: string) => void;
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

type CategoryTab = 'ALL' | RoleCategory;

function formatSimpleSalary(
  min: number | null,
  max: number | null,
  currency: string = 'BDT'
): string {
  if (!min && !max) return 'Negotiable / Not listed';
  const sym = currency === 'BDT' ? '৳' : currency === 'USD' ? '$' : `${currency} `;
  const fmt = (n: number) => `${sym}${n.toLocaleString('en-US')}`;
  if (min && max && min !== max) return `${fmt(min)}–${fmt(max)}${currency === 'BDT' ? '/mo' : ''}`;
  if (min) return `${fmt(min)}+${currency === 'BDT' ? '/mo' : ''}`;
  return `Up to ${fmt(max!)}${currency === 'BDT' ? '/mo' : ''}`;
}

export const JobFeedView: React.FC<JobFeedViewProps> = ({
  jobs,
  syncMeta,
  isSyncing,
  isApplyingJobId,
  onPrepareJob,
  onGoToFollowUp,
  onImportJob,
}) => {
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('ALL');
  const [searchText, setSearchText] = useState('');
  const [showAddLink, setShowAddLink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [importUrl, setImportUrl] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [importCompany, setImportCompany] = useState('');
  const [importLocation, setImportLocation] = useState('Dhaka, Bangladesh');
  const [importRecruiterEmail, setImportRecruiterEmail] = useState('');
  const [importRecruiterPhone, setImportRecruiterPhone] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const counts = useMemo(() => {
    const sales = jobs.filter((j) => (j.roleCategory || 'Tech') === 'Sales & Marketing').length;
    const tech = jobs.filter((j) => (j.roleCategory || 'Tech') === 'Tech').length;
    return { all: jobs.length, sales, tech };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return jobs
      .filter((job) => {
        if (categoryTab !== 'ALL' && (job.roleCategory || 'Tech') !== categoryTab) {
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
        // Keep Bangladesh jobs first, then Sales & Marketing first, then newest
        const aBd = (a.region || 'Bangladesh') === 'Bangladesh' ? 0 : 1;
        const bBd = (b.region || 'Bangladesh') === 'Bangladesh' ? 0 : 1;
        if (aBd !== bBd) return aBd - bBd;

        const aSales = a.roleCategory === 'Sales & Marketing' ? 0 : 1;
        const bSales = b.roleCategory === 'Sales & Marketing' ? 0 : 1;
        if (aSales !== bSales) return aSales - bSales;

        return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
      });
  }, [jobs, categoryTab, searchText]);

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
      {/* Simple Top Bar: Category Tabs + Search + Add Link */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setCategoryTab('ALL')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              categoryTab === 'ALL'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All <span className="ml-1 font-mono text-[11px] text-slate-400">{counts.all}</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoryTab('Sales & Marketing')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              categoryTab === 'Sales & Marketing'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sales & Marketing{' '}
            <span className="ml-1 font-mono text-[11px] text-slate-400">{counts.sales}</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoryTab('Tech')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              categoryTab === 'Tech'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            IT / Networking / Software{' '}
            <span className="ml-1 font-mono text-[11px] text-slate-400">{counts.tech}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search title, company..."
              className="w-full rounded-md border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAddLink((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Job Link</span>
          </button>
        </div>
      </div>

      {/* Compact Add Job Link Form */}
      {showAddLink && (
        <form
          onSubmit={handleImportSubmit}
          className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-slate-900">
              Add a Bangladesh job link manually
            </h2>
            <button
              type="button"
              onClick={() => setShowAddLink(false)}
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
              placeholder="Job URL (https://...)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="Job Title *"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              required
              value={importCompany}
              onChange={(e) => setImportCompany(e.target.value)}
              placeholder="Company Name *"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={importLocation}
              onChange={(e) => setImportLocation(e.target.value)}
              placeholder="Location (Dhaka, Bangladesh)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="email"
              value={importRecruiterEmail}
              onChange={(e) => setImportRecruiterEmail(e.target.value)}
              placeholder="Recruiter Email (optional)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <input
              type="text"
              value={importRecruiterPhone}
              onChange={(e) => setImportRecruiterPhone(e.target.value)}
              placeholder="Recruiter Phone (optional)"
              className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddLink(false)}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isImporting}
              className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isImporting ? 'Saving...' : 'Add Job'}
            </button>
          </div>
        </form>
      )}

      {/* Subtle helper line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
        <span>
          Click <strong className="font-semibold text-slate-700">Prepare &amp; Apply</strong> to
          read the full circular, recreate your tailored CV PDF, cover letter, and exact scripts —
          then move it to <strong className="font-semibold text-slate-700">Follow-Up</strong>.
        </span>
        {syncMeta.lastSyncedAt && (
          <span className="font-mono">
            {filteredJobs.length} showing · {jobs.length} BD jobs
          </span>
        )}
      </div>

      {/* Job List */}
      {isSyncing && jobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white py-16 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
          <p className="mt-3 text-xs font-medium text-slate-700">
            Fetching Bangladesh Sales, Marketing, BD & IT jobs...
          </p>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
          <Building2 className="h-7 w-7 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-900">No jobs found</h3>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or click Refresh BD Jobs above.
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
                      {isSales ? 'Sales / Marketing / BD' : 'IT / Network / Software'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{job.company}</span>
                    <span className="text-slate-300">·</span>
                    <span>{job.location}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-slate-700">
                      {formatSimpleSalary(job.salaryMin, job.salaryMax, job.salaryCurrency)}
                    </span>
                  </div>

                  {/* Exact URL row — opens pre-click suggestion before launching browser web link */}
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onPrepareJob(job)}
                      title={`See what to do before opening ${job.applyUrl}`}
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
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-2.5 w-2.5" />
                          <span>Copy URL</span>
                        </>
                      )}
                    </button>
                    {job.preparedKit && (
                      <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        CV & Letter Ready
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

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPrepareJob(job)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    <span>Web Link</span>
                    <ExternalLink className="h-3 w-3" />
                  </button>

                  {job.alreadyApplied && job.applicationId ? (
                    <button
                      type="button"
                      onClick={() => onGoToFollowUp(job.applicationId!)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Follow-Up</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onPrepareJob(job)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Prepare &amp; Apply</span>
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

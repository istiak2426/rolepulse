import React, { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  CheckCircle2,
  Filter,
  Plus,
  Send,
  X,
  Phone,
  Mail,
  Linkedin,
  Sparkles,
  Copy,
  BookmarkPlus,
  Globe,
} from 'lucide-react';
import type {
  CandidateProfile,
  EvaluatedJob,
  JobRegion,
  JobSource,
  RoleCategory,
  SyncMeta,
} from '../types';
import {
  REGION_LABELS_BN,
  SOURCE_LABELS_BN,
  STATUS_LABELS_BN,
  WORK_MODE_LABELS_BN,
  formatCleanDomain,
  formatDateTimeBn,
  formatSalaryBn,
} from '../lib/bn';

const ALL_SYNC_SOURCES: JobSource[] = [
  'Bdjobs Live',
  'SkillJobs BD',
  'Nextjobz BD',
  'LinkedIn Feed',
  'LinkedIn Global',
  'Relocate.me',
  'BerlinStartupJobs',
  'JapanDev',
  'DevKorea',
  'Remotive Live',
  'RemoteOK Live',
  'Jobicy Live',
  'Himalayas Live',
  'WeWorkRemotely Live',
];

const REGION_TABS: Array<{ id: 'ALL' | JobRegion; label: string }> = [
  { id: 'ALL', label: 'সকল দেশ' },
  { id: 'Bangladesh', label: 'বাংলাদেশ' },
  { id: 'Germany', label: 'Germany' },
  { id: 'Japan', label: 'Japan' },
  { id: 'South Korea', label: 'South Korea' },
  { id: 'China', label: 'China' },
  { id: 'Remote', label: 'Global Remote' },
];

const BOSS_ZHIPIN_LINKS = [
  {
    label: 'BOSS直聘: Node.js / 后端',
    url: 'https://www.zhipin.com/web/geek/job?query=Node.js&city=100010000',
  },
  {
    label: 'BOSS直聘: Python 自动化 (上海)',
    url: 'https://www.zhipin.com/web/geek/job?query=Python%E8%87%AA%E5%8A%A8%E5%8C%96&city=101020100',
  },
  {
    label: 'BOSS直聘: SQL / 数据库 / ERP (北京)',
    url: 'https://www.zhipin.com/web/geek/job?query=SQL%20ERP&city=101010100',
  },
  {
    label: 'BOSS直聘: IT运维 / 应用支持 (深圳)',
    url: 'https://www.zhipin.com/web/geek/job?query=IT%E8%BF%90%E7%BB%B4%20%E5%BA%94%E7%94%A8%E6%94%AF%E6%8C%81&city=101280600',
  },
  {
    label: 'BOSS直聘: English / Foreigner (杭州)',
    url: 'https://www.zhipin.com/web/geek/job?query=English%20Software%20Engineer&city=101210100',
  },
];

const GLOBAL_PORTAL_LINKS = [
  { label: 'GermanTechJobs (DE)', url: 'https://germantechjobs.de/' },
  { label: 'Make it in Germany (Visa)', url: 'https://www.make-it-in-germany.com/en/working-in-germany/job-listings' },
  { label: 'TokyoDev (JP)', url: 'https://www.tokyodev.com/jobs' },
  { label: 'GaijinPot Jobs (JP)', url: 'https://jobs.gaijinpot.com/index/index/lang/en?keywords=software+engineer' },
  { label: 'Saramin Korea (KR)', url: 'https://www.saramin.co.kr/zf_user/search/recruit?searchword=software+engineer' },
  { label: 'HiredChina (CN)', url: 'https://www.hiredchina.com/jobs?keyword=software' },
];

interface JobFeedViewProps {
  jobs: EvaluatedJob[];
  profile: CandidateProfile;
  syncMeta: SyncMeta;
  isSyncing: boolean;
  isApplyingJobId: string | null;
  onSyncWithQuery: (
    query: string,
    location: string,
    sources?: JobSource[],
    includeSalesMarketing?: boolean
  ) => Promise<void>;
  onApplySingle: (jobId: string) => Promise<void>;
  onSaveAsCrmLead: (jobId: string) => Promise<void>;
  onOpenApplicationById: (applicationId: string) => void;
  onRunAutoApply: () => Promise<void>;
  onImportLinkedInJob: (payload: {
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
  onToggleUndisclosedSalary: (include: boolean) => Promise<void>;
  onNavigateToProfile: () => void;
}

type JobFilterTab = 'qualified' | 'filtered_out' | 'applied' | 'all';
type CategoryFilter = 'ALL' | RoleCategory;

export const JobFeedView: React.FC<JobFeedViewProps> = ({
  jobs,
  profile,
  syncMeta,
  isSyncing,
  isApplyingJobId,
  onSyncWithQuery,
  onApplySingle,
  onSaveAsCrmLead,
  onOpenApplicationById,
  onRunAutoApply,
  onImportLinkedInJob,
  onToggleUndisclosedSalary,
  onNavigateToProfile,
}) => {
  const [tab, setTab] = useState<JobFilterTab>('qualified');
  const [regionFilter, setRegionFilter] = useState<'ALL' | JobRegion>('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | JobSource>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [searchText, setSearchText] = useState('');
  const [queryInput, setQueryInput] = useState(profile.targetQuery);
  const [locationInput, setLocationInput] = useState(profile.targetLocation);
  const [includeSalesMkt, setIncludeSalesMkt] = useState(
    profile.includeSalesMarketing ?? true
  );
  const [selectedSources, setSelectedSources] = useState<JobSource[]>(
    profile.enabledSources?.length
      ? profile.enabledSources.filter((s) => s !== 'Arbeitnow Live')
      : ALL_SYNC_SOURCES
  );
  const [copiedUrlId, setCopiedUrlId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);

  const [importUrl, setImportUrl] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [importCompany, setImportCompany] = useState('');
  const [importLocation, setImportLocation] = useState('Gulshan, Dhaka, Bangladesh');
  const [importWorkMode, setImportWorkMode] = useState<'Remote' | 'Hybrid' | 'On-site'>(
    'Hybrid'
  );
  const [importSalaryMin, setImportSalaryMin] = useState('45000');
  const [importSalaryMax, setImportSalaryMax] = useState('120000');
  const [importSkills, setImportSkills] = useState('TypeScript, React, Node.js, SQL');
  const [importRecruiterEmail, setImportRecruiterEmail] = useState('');
  const [importRecruiterPhone, setImportRecruiterPhone] = useState('');
  const [importDescription, setImportDescription] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const regionCounts = useMemo(() => {
    const map: Partial<Record<JobRegion, number>> = {};
    for (const j of jobs) {
      const reg = j.region || 'Remote';
      map[reg] = (map[reg] || 0) + 1;
    }
    return map;
  }, [jobs]);

  const sourceCounts = useMemo(() => {
    const map: Partial<Record<JobSource, number>> = {};
    for (const j of jobs) {
      if (regionFilter !== 'ALL' && (j.region || 'Remote') !== regionFilter) continue;
      map[j.source] = (map[j.source] || 0) + 1;
    }
    return map;
  }, [jobs, regionFilter]);

  const jobsScoped = useMemo(() => {
    return jobs.filter((j) => {
      if (regionFilter !== 'ALL' && (j.region || 'Remote') !== regionFilter) return false;
      if (sourceFilter !== 'ALL' && j.source !== sourceFilter) return false;
      if (categoryFilter !== 'ALL' && (j.roleCategory || 'Tech') !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [jobs, regionFilter, sourceFilter, categoryFilter]);

  const counts = useMemo(() => {
    const qualified = jobsScoped.filter(
      (j) => j.evaluation.qualifiesForAutoApply && !j.alreadyApplied
    ).length;
    const filteredOut = jobsScoped.filter(
      (j) => !j.evaluation.qualifiesForAutoApply && !j.alreadyApplied
    ).length;
    const applied = jobsScoped.filter((j) => j.alreadyApplied).length;
    return { qualified, filteredOut, applied, all: jobsScoped.length };
  }, [jobsScoped]);

  const filteredJobs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return jobsScoped.filter((job) => {
      if (tab === 'qualified' && (!job.evaluation.qualifiesForAutoApply || job.alreadyApplied)) {
        return false;
      }
      if (tab === 'filtered_out' && (job.evaluation.qualifiesForAutoApply || job.alreadyApplied)) {
        return false;
      }
      if (tab === 'applied' && !job.alreadyApplied) {
        return false;
      }

      if (!q) return true;
      return (
        job.title.toLowerCase().includes(q) ||
        job.company.toLowerCase().includes(q) ||
        job.location.toLowerCase().includes(q) ||
        job.source.toLowerCase().includes(q) ||
        job.requiredSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [jobsScoped, tab, searchText]);

  const toggleSyncSource = (source: JobSource) => {
    setSelectedSources((prev) => {
      if (prev.includes(source)) {
        return prev.length > 1 ? prev.filter((s) => s !== source) : prev;
      }
      return [...prev, source];
    });
  };

  const handleSearchSync = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSyncWithQuery(queryInput, locationInput, selectedSources, includeSalesMkt);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importUrl.trim() || !importTitle.trim() || !importCompany.trim()) return;
    setIsImporting(true);
    try {
      await onImportLinkedInJob({
        applyUrl: importUrl.trim(),
        title: importTitle.trim(),
        company: importCompany.trim(),
        location: importLocation.trim(),
        workMode: importWorkMode,
        salaryMin: importSalaryMin ? Number(importSalaryMin) : undefined,
        salaryMax: importSalaryMax ? Number(importSalaryMax) : undefined,
        skillsText: importSkills,
        description: importDescription,
        recruiterEmail: importRecruiterEmail.trim() || undefined,
        recruiterPhone: importRecruiterPhone.trim() || undefined,
      });
      setImportUrl('');
      setImportTitle('');
      setImportCompany('');
      setImportRecruiterEmail('');
      setImportRecruiterPhone('');
      setImportDescription('');
      setShowImport(false);
    } finally {
      setIsImporting(false);
    }
  };

  const availableSourceTabs: JobSource[] = [
    ...ALL_SYNC_SOURCES,
    ...(sourceCounts['Imported URL'] ? (['Imported URL'] as JobSource[]) : []),
  ];

  return (
    <div className="space-y-6">
      {/* Search & Multi-Site Sync Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <form
          onSubmit={handleSearchSync}
          className="flex flex-col gap-3 lg:flex-row lg:items-end"
        >
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600">
              চাকরির পদবি / কীওয়ার্ড
            </label>
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Software Engineer, IT Operations, Sales, Marketing, Business Development"
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="w-full lg:w-52">
            <label className="block text-xs font-medium text-slate-600">অবস্থান</label>
            <input
              type="text"
              value={locationInput}
              onChange={(e) => setLocationInput(e.target.value)}
              placeholder="Dhaka, Bangladesh"
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={isSyncing}
              className="rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSyncing ? 'চাকরি আনা হচ্ছে...' : 'সব সাইট থেকে চাকরি আনুন'}
            </button>
            <button
              type="button"
              onClick={() => setShowImport((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>নতুন লিংক যোগ করুন</span>
            </button>
          </div>
        </form>

        {/* Sync Site Checkboxes + Sales & Marketing Track */}
        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-xs font-medium text-slate-600">সিঙ্ক করার জব সাইট:</span>
            {ALL_SYNC_SOURCES.map((source) => {
              const checked = selectedSources.includes(source);
              return (
                <label
                  key={source}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSyncSource(source)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                  />
                  <span>{SOURCE_LABELS_BN[source] || source}</span>
                </label>
              );
            })}
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-800 cursor-pointer">
            <input
              type="checkbox"
              checked={includeSalesMkt}
              onChange={(e) => setIncludeSalesMkt(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
            />
            <span>Sales & Marketing এবং Business Development পদও অন্তর্ভুক্ত করুন</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              সক্রিয় ফিল্টার: {profile.skills.length}টি দক্ষতার মধ্যে ন্যূনতম{' '}
              {profile.minSkillMatchPct}% মিল
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {formatSalaryBn(profile.minSalary, profile.maxSalary, profile.salaryCurrency)}
            </span>
            <span aria-hidden="true">·</span>
            <span>কাজের ধরন: {WORK_MODE_LABELS_BN[profile.preferredWorkMode]}</span>
            <span aria-hidden="true">·</span>
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={profile.includeUndisclosedSalary}
                onChange={(e) => onToggleUndisclosedSalary(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              <span>বেতন অনির্দিষ্ট চাকরিও দেখুন</span>
            </label>
          </div>
          <button
            type="button"
            onClick={onNavigateToProfile}
            className="font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
          >
            CV টেমপ্লেট ও শর্তাবলি পরিবর্তন করুন
          </button>
        </div>
      </div>

      {/* Optional Import Any Job Site Posting Form */}
      {showImport && (
        <form
          onSubmit={handleImportSubmit}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Bdjobs, LinkedIn বা যেকোনো জব সাইটের বিজ্ঞপ্তি যোগ করুন
            </h3>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                চাকরির লিংক (URL)
              </label>
              <input
                type="url"
                required
                value={importUrl}
                onChange={(e) => setImportUrl(e.target.value)}
                placeholder="https://bdjobs.com/h/details/..."
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">পদের নাম</label>
              <input
                type="text"
                required
                value={importTitle}
                onChange={(e) => setImportTitle(e.target.value)}
                placeholder="B2B Sales / Software Engineer"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">প্রতিষ্ঠান</label>
              <input
                type="text"
                required
                value={importCompany}
                onChange={(e) => setImportCompany(e.target.value)}
                placeholder="Company Name"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">অবস্থান</label>
              <input
                type="text"
                value={importLocation}
                onChange={(e) => setImportLocation(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">কাজের ধরন</label>
              <select
                value={importWorkMode}
                onChange={(e) =>
                  setImportWorkMode(e.target.value as 'Remote' | 'Hybrid' | 'On-site')
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Remote">{WORK_MODE_LABELS_BN.Remote}</option>
                <option value="Hybrid">{WORK_MODE_LABELS_BN.Hybrid}</option>
                <option value="On-site">{WORK_MODE_LABELS_BN['On-site']}</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">সর্বনিম্ন বেতন</label>
                <input
                  type="number"
                  value={importSalaryMin}
                  onChange={(e) => setImportSalaryMin(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">সর্বোচ্চ বেতন</label>
                <input
                  type="number"
                  value={importSalaryMax}
                  onChange={(e) => setImportSalaryMax(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                প্রয়োজনীয় দক্ষতা
              </label>
              <input
                type="text"
                value={importSkills}
                onChange={(e) => setImportSkills(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                রিক্রুটার ইমেইল (ঐচ্ছিক)
              </label>
              <input
                type="email"
                value={importRecruiterEmail}
                onChange={(e) => setImportRecruiterEmail(e.target.value)}
                placeholder="hr@company.com"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                সরাসরি ফোন (ঐচ্ছিক)
              </label>
              <input
                type="text"
                value={importRecruiterPhone}
                onChange={(e) => setImportRecruiterPhone(e.target.value)}
                placeholder="+8801XXXXXXXXX"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                সংক্ষিপ্ত বিবরণ
              </label>
              <input
                type="text"
                value={importDescription}
                onChange={(e) => setImportDescription(e.target.value)}
                placeholder="মূল দায়িত্ব..."
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="rounded-md border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={isImporting}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isImporting ? 'যোগ হচ্ছে...' : 'যোগ করে মূল্যায়ন করুন'}
            </button>
          </div>
        </form>
      )}

      {/* BOSS Zhipin (Boss直聘) & Direct Global Portals Launcher */}
      <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
            <Globe className="h-3.5 w-3.5 text-blue-700" />
            <span>BOSS Zhipin (zhipin.com) ও আন্তর্জাতিক পোর্টাল সরাসরি সার্চ</span>
          </div>
          <span className="text-[11px] text-slate-500">
            BOSS Zhipin অটো-স্ক্র্যাপিং ব্লক করে (code 37) — নিচের লিংকে খুলে পছন্দ হলে "নতুন লিংক যোগ করুন"-এ পেস্ট করুন
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {BOSS_ZHIPIN_LINKS.map((item) => (
            <a
              key={item.url}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-medium text-teal-900 hover:bg-teal-100 transition-colors"
            >
              <span>{item.label}</span>
              <ExternalLink className="h-3 w-3 opacity-70" />
            </a>
          ))}
          {GLOBAL_PORTAL_LINKS.map((item) => (
            <a
              key={item.url}
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <span>{item.label}</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          ))}
        </div>
      </div>

      {/* Country / Region Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {REGION_TABS.map((rt) => {
          const count = rt.id === 'ALL' ? jobs.length : regionCounts[rt.id] || 0;
          const active = regionFilter === rt.id;
          return (
            <button
              key={rt.id}
              type="button"
              onClick={() => {
                setRegionFilter(rt.id);
                setSourceFilter('ALL');
              }}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{rt.label}</span>
              <span className="ml-1.5 font-mono text-[11px] opacity-80 tabular-nums">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Source Breakdown + Role Category Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSourceFilter('ALL')}
            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              sourceFilter === 'ALL'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>সকল সাইট</span>
            <span className="ml-1.5 font-mono text-[11px] opacity-75 tabular-nums">
              {jobs.length}
            </span>
          </button>

          {availableSourceTabs.map((source) => {
            const count = sourceCounts[source] || 0;
            if (count === 0) return null;
            const active = sourceFilter === source;
            return (
              <button
                key={source}
                type="button"
                onClick={() => setSourceFilter(source)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span>{SOURCE_LABELS_BN[source] || source}</span>
                <span className="ml-1.5 font-mono text-[11px] opacity-75 tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5 text-xs">
          {(
            [
              { id: 'ALL', label: 'সকল বিভাগ' },
              { id: 'Tech', label: 'Tech / IT' },
              { id: 'Sales & Marketing', label: 'Sales & Marketing' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                categoryFilter === cat.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Tabs + Inline Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'qualified', label: 'যোগ্য চাকরি', count: counts.qualified },
              { id: 'filtered_out', label: 'বাদ পড়েছে', count: counts.filteredOut },
              { id: 'applied', label: 'ট্র্যাককৃত', count: counts.applied },
              { id: 'all', label: 'সকল চাকরি', count: counts.all },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{item.label}</span>
              <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                {item.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {tab === 'qualified' && counts.qualified > 0 && (
            <button
              type="button"
              onClick={onRunAutoApply}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>যোগ্যগুলোতে আবেদন প্রস্তুত ({counts.qualified})</span>
            </button>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="সংগৃহীত চাকরিতে খুঁজুন..."
              className="w-full rounded-md border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Job Feed List */}
      {filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-14 text-center">
          <Filter className="h-7 w-7 text-slate-300" />
          <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
            এই ফিল্টারে কোনো চাকরি পাওয়া যায়নি
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            উপরের "সব সাইট থেকে চাকরি আনুন" বাটনে ক্লিক করে Bdjobs, LinkedIn, Nextjobz ও
            অন্যান্য জব সাইট থেকে আসল চাকরি সংগ্রহ করুন অথবা ফিল্টার পরিবর্তন করুন।
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white">
          {filteredJobs.map((job) => {
            const evalRes = job.evaluation;
            return (
              <div
                key={job.id}
                className="flex flex-col justify-between gap-4 px-5 py-4 hover:bg-slate-50/70 transition-colors lg:flex-row lg:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {job.title}
                    </h3>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-slate-700">{job.company}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {job.roleCategory || 'Tech'}
                    </span>
                    {job.region && job.region !== 'Bangladesh' && (
                      <span className="rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[10px] font-medium text-indigo-800">
                        {REGION_LABELS_BN[job.region] || job.region}
                      </span>
                    )}
                    {job.visaSponsorship && (
                      <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                        Visa Sponsorship
                      </span>
                    )}
                    <a
                      href={job.applyUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={job.applyUrl}
                      aria-label={`${job.title} লিংক খুলুন`}
                      className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                    >
                      <span className="font-mono">{formatCleanDomain(job.applyUrl)}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      title="লিংক কপি করুন"
                      onClick={async () => {
                        await navigator.clipboard.writeText(job.applyUrl);
                        setCopiedUrlId(job.id);
                        setTimeout(() => setCopiedUrlId(null), 1800);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedUrlId === job.id && (
                        <span className="text-emerald-700 font-medium">কপি!</span>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{job.location}</span>
                    <span aria-hidden="true">·</span>
                    <span>{WORK_MODE_LABELS_BN[job.workMode]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-medium text-slate-700 tabular-nums">
                      {formatSalaryBn(job.salaryMin, job.salaryMax, job.salaryCurrency)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700">
                      {SOURCE_LABELS_BN[job.source] || job.source}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {evalRes.skillMatchPct}% দক্ষতা মিল
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {evalRes.matchedSkills.length > 0 && (
                      <span className="text-emerald-700">
                        মিলেছে: {evalRes.matchedSkills.join(', ')}
                      </span>
                    )}
                    {evalRes.missingSkills.length > 0 && (
                      <span className="text-slate-400">
                        ঘাটতি: {evalRes.missingSkills.join(', ')}
                      </span>
                    )}
                  </div>

                  {/* Direct Outreach Contacts Row */}
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-600">
                    {job.recruiterPhone && (
                      <a
                        href={`tel:${job.recruiterPhone.replace(/[^+\d]/g, '')}`}
                        className="inline-flex items-center gap-1 font-mono text-emerald-700 hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        <span>{job.recruiterPhone}</span>
                      </a>
                    )}
                    {job.recruiterEmail && (
                      <span className="inline-flex items-center gap-1 font-mono text-blue-700">
                        <Mail className="h-3 w-3" />
                        <span>{job.recruiterEmail}</span>
                      </span>
                    )}
                    {job.companyLinkedinUrl && (
                      <a
                        href={job.companyLinkedinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                      >
                        <Linkedin className="h-3 w-3" />
                        <span>Follow Company</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {job.alreadyApplied && job.applicationId ? (
                    <button
                      type="button"
                      onClick={() => onOpenApplicationById(job.applicationId!)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <Sparkles className="h-3 w-3" />
                      <span>
                        CRM ও ফলো-আপ (
                        {job.applicationStatus
                          ? STATUS_LABELS_BN[job.applicationStatus]
                          : ''}
                        )
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isApplyingJobId === job.id || !profile.activeResume}
                        onClick={() => onSaveAsCrmLead(job.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5 text-slate-500" />
                        <span>CRM লিড</span>
                      </button>
                      <button
                        type="button"
                        disabled={isApplyingJobId === job.id || !profile.activeResume}
                        onClick={() => onApplySingle(job.id)}
                        className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          evalRes.qualifiesForAutoApply
                            ? 'bg-blue-700 text-white hover:bg-blue-800'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        } disabled:opacity-50`}
                      >
                        {isApplyingJobId === job.id
                          ? 'প্রস্তুত হচ্ছে...'
                          : 'আবেদন ও AI CV প্রস্তুত'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {syncMeta.lastSyncedAt && (
        <div className="text-right text-xs text-slate-400">
          সর্বশেষ সিঙ্ক: {formatDateTimeBn(syncMeta.lastSyncedAt)} · মোট{' '}
          {syncMeta.totalJobs}টি আসল চাকরি
        </div>
      )}
    </div>
  );
};

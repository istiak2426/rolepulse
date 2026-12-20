import React, { useMemo, useState } from 'react';
import {
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Sparkles,
  XCircle,
  CalendarClock,
  ChevronRight,
  Briefcase,
  Mail,
  Phone,
  Linkedin,
  ExternalLink,
  Columns3,
  List,
  Bookmark,
  Check,
  MessageSquare,
} from 'lucide-react';
import type {
  ApplicationRecord,
  ApplicationStatus,
  DealPriority,
  EvaluatedJob,
  FollowUpChannel,
} from '../types';
import {
  METHOD_LABELS_BN,
  PRIORITY_LABELS_BN,
  STATUS_LABELS_BN,
  formatCleanDomain,
  formatDateBn,
  formatSalaryBn,
} from '../lib/bn';

interface OverviewPipelineViewProps {
  applications: ApplicationRecord[];
  jobs: EvaluatedJob[];
  isLoading: boolean;
  onSelectApplication: (app: ApplicationRecord) => void;
  onQuickStatusChange: (app: ApplicationRecord, newStatus: ApplicationStatus) => Promise<void>;
  onQuickLogFollowUp: (
    id: string,
    channel: FollowUpChannel,
    note: string,
    nextFollowUpDays: number
  ) => Promise<void>;
  onQuickSendFollowUpEmail: (app: ApplicationRecord) => void;
  onNavigateToJobs: () => void;
}

type FilterMode = 'All' | 'Follow-Up Due' | ApplicationStatus;
type ViewMode = 'table' | 'kanban';

const STAGE_TABS: Array<{ id: FilterMode; label: string }> = [
  { id: 'All', label: 'সকল ডিল' },
  { id: 'Follow-Up Due', label: 'ফলো-আপ বাকি' },
  { id: 'Saved', label: STATUS_LABELS_BN.Saved },
  { id: 'Applied', label: STATUS_LABELS_BN.Applied },
  { id: 'Screening', label: STATUS_LABELS_BN.Screening },
  { id: 'Interview', label: STATUS_LABELS_BN.Interview },
  { id: 'Offer', label: STATUS_LABELS_BN.Offer },
  { id: 'Rejected', label: STATUS_LABELS_BN.Rejected },
];

const KANBAN_COLUMNS: ApplicationStatus[] = [
  'Saved',
  'Applied',
  'Screening',
  'Interview',
  'Offer',
];

function getFollowUpUrgency(app: ApplicationRecord): 'overdue' | 'today' | 'upcoming' | 'none' {
  if (!app.nextFollowUpAt || app.followUpCompleted) return 'none';
  if (app.status === 'Rejected' || app.status === 'Withdrawn' || app.status === 'Offer') {
    return 'none';
  }
  const dueMs = new Date(app.nextFollowUpAt).getTime();
  const nowMs = Date.now();
  if (dueMs < nowMs - 6 * 3600 * 1000) return 'overdue';
  if (dueMs <= nowMs + 24 * 3600 * 1000) return 'today';
  return 'upcoming';
}

function isFollowUpDue(app: ApplicationRecord): boolean {
  const urgency = getFollowUpUrgency(app);
  return urgency === 'overdue' || urgency === 'today';
}

function renderPriorityBadge(priority?: DealPriority) {
  const p = priority || 'Medium';
  const cls =
    p === 'High'
      ? 'bg-red-50 text-red-700 border-red-200'
      : p === 'Medium'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap ${cls}`}
    >
      {PRIORITY_LABELS_BN[p]}
    </span>
  );
}

function renderStatusCell(status: ApplicationStatus) {
  const label = STATUS_LABELS_BN[status];
  switch (status) {
    case 'Saved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
          <Bookmark className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span>{label}</span>
        </span>
      );
    case 'Applied':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'Screening':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'Interview':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'Offer':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 whitespace-nowrap">
          <Sparkles className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
    case 'Rejected':
    case 'Withdrawn':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 whitespace-nowrap">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </span>
      );
  }
}

function buildWhatsAppUrl(phone?: string): string {
  if (!phone) return '';
  const clean = phone.replace(/[^+\d]/g, '');
  if (!clean) return '';
  return `https://wa.me/${clean.replace(/^\+/, '').replace(/^01/, '8801')}`;
}

export const OverviewPipelineView: React.FC<OverviewPipelineViewProps> = ({
  applications,
  jobs,
  isLoading,
  onSelectApplication,
  onQuickStatusChange,
  onQuickLogFollowUp,
  onQuickSendFollowUpEmail,
  onNavigateToJobs,
}) => {
  const [filterMode, setFilterMode] = useState<FilterMode>('All');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyFollowUpId, setBusyFollowUpId] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const activeDeals = applications.filter(
      (a) => a.status === 'Saved' || a.status === 'Applied'
    ).length;
    const activeInterviews = applications.filter(
      (a) => a.status === 'Interview' || a.status === 'Screening'
    ).length;
    const followUpsDue = applications.filter(isFollowUpDue).length;
    const totalTouches = applications.reduce((sum, a) => sum + (a.followUpCount || 0), 0);
    const qualifiedUnapplied = jobs.filter(
      (j) => j.evaluation.qualifiesForAutoApply && !j.alreadyApplied
    ).length;

    return {
      totalDeals: applications.length,
      activeDeals,
      activeInterviews,
      followUpsDue,
      totalTouches,
      qualifiedUnapplied,
    };
  }, [applications, jobs]);

  const followUpQueue = useMemo(() => {
    return applications
      .filter((a) => getFollowUpUrgency(a) !== 'none')
      .sort((a, b) => {
        const aTime = a.nextFollowUpAt ? new Date(a.nextFollowUpAt).getTime() : Infinity;
        const bTime = b.nextFollowUpAt ? new Date(b.nextFollowUpAt).getTime() : Infinity;
        return aTime - bTime;
      })
      .slice(0, 6);
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (filterMode === 'Follow-Up Due') {
        if (!isFollowUpDue(app)) return false;
      } else if (filterMode !== 'All' && app.status !== filterMode) {
        return false;
      }

      if (!q) return true;
      return (
        app.jobTitle.toLowerCase().includes(q) ||
        app.company.toLowerCase().includes(q) ||
        app.location.toLowerCase().includes(q) ||
        (app.recruiterEmail || '').toLowerCase().includes(q) ||
        (app.nextAction || '').toLowerCase().includes(q) ||
        app.matchedSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [applications, filterMode, searchQuery]);

  const handleQuickDone = async (app: ApplicationRecord, channel: FollowUpChannel) => {
    setBusyFollowUpId(app.id);
    try {
      await onQuickLogFollowUp(
        app.id,
        channel,
        `${app.jobTitle} (${app.company}) — ${channel} ফলো-আপ সম্পন্ন`,
        app.followUpCadenceDays || 2
      );
    } finally {
      setBusyFollowUpId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white p-4"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-lg border border-slate-200 bg-white" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 4-column CRM KPI strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setFilterMode('Follow-Up Due')}
          className="rounded-lg border border-slate-200 bg-white px-5 py-4 text-left hover:border-amber-300 transition-colors cursor-pointer"
        >
          <div className="text-xs font-medium text-slate-500">আজকের / বাকি ফলো-আপ</div>
          <div
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              metrics.followUpsDue > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {metrics.followUpsDue}
          </div>
          <div className="mt-1 text-xs text-slate-500">দ্রুত ফলো-আপ অ্যাকশন নিন</div>
        </button>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">সক্রিয় CRM পাইপলাইন</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {metrics.activeDeals}
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              / {metrics.totalDeals} মোট
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">লিড ও চলমান আবেদন</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">স্ক্রিনিং ও ইন্টারভিউ</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {metrics.activeInterviews}
          </div>
          <div className="mt-1 text-xs text-slate-500">রিক্রুটার সাড়া পাওয়া ডিল</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white px-5 py-4">
          <div className="text-xs font-medium text-slate-500">মোট ফলো-আপ টাচ</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {metrics.totalTouches}
            <span className="ml-2 text-xs font-normal text-slate-500">
              ({metrics.qualifiedUnapplied}টি নতুন যোগ্য পদ)
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-500">Email, কল ও LinkedIn যোগাযোগ</div>
        </div>
      </div>

      {/* Actionable CRM Follow-Up Queue */}
      {followUpQueue.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
                <CalendarClock className="h-4 w-4 text-amber-700" />
                <span>CRM ফলো-আপ অ্যাকশন কিউ (পরবর্তী করণীয়)</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                সরাসরি এখান থেকে Email, কল/WhatsApp, LinkedIn মেসেজ বা ফলো-আপ লগ করে পরবর্তী
                তারিখ সেট করুন।
              </p>
            </div>
            <span className="rounded bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-amber-800 border border-amber-200">
              {followUpQueue.length}টি সক্রিয় ফলো-আপ
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {followUpQueue.map((app) => {
              const urgency = getFollowUpUrgency(app);
              const waUrl = buildWhatsAppUrl(app.recruiterPhone);
              const phoneClean = (app.recruiterPhone || '').replace(/[^+\d]/g, '');
              const liUrl =
                app.recruiterLinkedinUrl ||
                app.companyLinkedinUrl ||
                `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
                  `${app.company} HR Recruiter`
                )}`;

              return (
                <div
                  key={app.id}
                  className="flex flex-col justify-between gap-3 rounded-md border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectApplication(app)}
                          className="font-display text-xs font-semibold text-slate-900 hover:text-blue-700 text-left cursor-pointer"
                        >
                          {app.jobTitle}
                        </button>
                        {urgency === 'overdue' ? (
                          <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                            বিলম্বিত ({formatDateBn(app.nextFollowUpAt!)})
                          </span>
                        ) : urgency === 'today' ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            আজ করণীয়
                          </span>
                        ) : (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                            {formatDateBn(app.nextFollowUpAt!)}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700">{app.company}</span>
                        <span>·</span>
                        <span className="font-mono">টাচ #{app.followUpCount || 0}</span>
                        {app.lastFollowUpChannel && (
                          <>
                            <span>·</span>
                            <span>শেষ: {app.lastFollowUpChannel}</span>
                          </>
                        )}
                      </div>
                      <div className="mt-1.5 text-[11px] font-medium text-blue-800">
                        করণীয়: {app.nextAction || 'Follow-Up #1: রিক্রুটারের সাথে যোগাযোগ'}
                      </div>
                    </div>

                    <a
                      href={app.applyUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={app.applyUrl}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[10px] font-mono text-slate-600 hover:bg-slate-50 shrink-0"
                    >
                      <span>{formatCleanDomain(app.applyUrl)}</span>
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onQuickSendFollowUpEmail(app)}
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Mail className="h-3 w-3" />
                      <span>Email ফলো-আপ</span>
                    </button>

                    {phoneClean && (
                      <a
                        href={`tel:${phoneClean}`}
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <Phone className="h-3 w-3" />
                        <span>কল</span>
                      </a>
                    )}

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                      >
                        <MessageSquare className="h-3 w-3" />
                        <span>WA</span>
                      </a>
                    )}

                    <a
                      href={liUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Linkedin className="h-3 w-3 text-blue-700" />
                      <span>LinkedIn</span>
                    </a>

                    <button
                      type="button"
                      disabled={busyFollowUpId === app.id}
                      onClick={() =>
                        handleQuickDone(
                          app,
                          app.recruiterEmail ? 'Email' : app.recruiterPhone ? 'Phone' : 'LinkedIn'
                        )
                      }
                      className="ml-auto inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>{busyFollowUpId === app.id ? '...' : 'সম্পন্ন (+২ দিন)'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter, View Mode Toggle & Search Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {STAGE_TABS.map((stage) => {
            const active = filterMode === stage.id;
            const count =
              stage.id === 'All'
                ? applications.length
                : stage.id === 'Follow-Up Due'
                  ? metrics.followUpsDue
                  : applications.filter((a) => a.status === stage.id).length;

            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setFilterMode(stage.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{stage.label}</span>
                <span className="ml-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-slate-200 bg-white p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-medium cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>CRM তালিকা</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-medium cursor-pointer ${
                viewMode === 'kanban'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>পাইপলাইন বোর্ড</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="পদ, প্রতিষ্ঠান বা ইমেইল..."
              className="w-full rounded-md border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredApps.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-6 py-16 text-center">
          <Briefcase className="h-8 w-8 text-slate-300" />
          <h3 className="mt-3 font-display text-sm font-semibold text-slate-900">
            এই CRM ধাপে কোনো ডিল বা আবেদন পাওয়া যায়নি
          </h3>
          <p className="mt-1 max-w-md text-xs text-slate-500">
            চাকরি ফিড থেকে Bdjobs, Relocate.me (Germany/Japan), JapanDev, DevKorea, LinkedIn
            Global (DE/JP/KR/CN) অথবা BOSS Zhipin থেকে চাকরি "CRM লিড" হিসেবে যুক্ত করুন।
          </p>
          <button
            type="button"
            onClick={onNavigateToJobs}
            className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors cursor-pointer"
          >
            যোগ্য চাকরিগুলো দেখুন
          </button>
        </div>
      ) : viewMode === 'kanban' ? (
        /* CRM Kanban Pipeline Board */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {KANBAN_COLUMNS.map((stage) => {
            const colItems = filteredApps.filter((a) => a.status === stage);
            return (
              <div
                key={stage}
                className="flex flex-col rounded-lg border border-slate-200 bg-slate-100/70 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  {renderStatusCell(stage)}
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 border border-slate-200">
                    {colItems.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colItems.length === 0 ? (
                    <div className="rounded border border-dashed border-slate-200 bg-white/50 p-4 text-center text-[11px] text-slate-400">
                      খালি ধাপ
                    </div>
                  ) : (
                    colItems.map((app) => {
                      const urgency = getFollowUpUrgency(app);
                      return (
                        <div
                          key={app.id}
                          onClick={() => onSelectApplication(app)}
                          className="cursor-pointer rounded-md border border-slate-200 bg-white p-3 space-y-2 hover:border-blue-300 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="font-display text-xs font-semibold text-slate-900 line-clamp-2">
                              {app.jobTitle}
                            </div>
                            {renderPriorityBadge(app.priority)}
                          </div>

                          <div className="text-[11px] text-slate-600">
                            <span className="font-medium text-slate-800">{app.company}</span>
                            <span className="mx-1">·</span>
                            <span className="font-mono">{app.skillMatchPct}%</span>
                          </div>

                          {app.nextFollowUpAt && (
                            <div
                              className={`text-[11px] font-mono ${
                                urgency === 'overdue'
                                  ? 'font-semibold text-red-600'
                                  : urgency === 'today'
                                    ? 'font-semibold text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              ফলো-আপ #{app.followUpCount || 0}: {formatDateBn(app.nextFollowUpAt)}
                            </div>
                          )}

                          <div
                            className="flex items-center justify-between gap-1 border-t border-slate-100 pt-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <select
                              aria-label={`${app.jobTitle} ধাপ`}
                              value={app.status}
                              onChange={(e) =>
                                onQuickStatusChange(app, e.target.value as ApplicationStatus)
                              }
                              className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[10px] text-slate-700"
                            >
                              {KANBAN_COLUMNS.concat(['Rejected', 'Withdrawn']).map((st) => (
                                <option key={st} value={st}>
                                  {STATUS_LABELS_BN[st]}
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                title="Email ফলো-আপ পাঠান"
                                onClick={() => onQuickSendFollowUpEmail(app)}
                                className="rounded border border-blue-200 bg-blue-50 p-1 text-blue-700 hover:bg-blue-100 cursor-pointer"
                              >
                                <Mail className="h-3 w-3" />
                              </button>
                              <a
                                href={app.applyUrl}
                                target="_blank"
                                rel="noreferrer"
                                title={app.applyUrl}
                                className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-50"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Centralized CRM Table */
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-3 font-medium">পদবি, প্রতিষ্ঠান ও লিংক</th>
                  <th className="px-4 py-3 font-medium">ধাপ ও অগ্রাধিকার</th>
                  <th className="px-4 py-3 font-medium">রিক্রুটার যোগাযোগ</th>
                  <th className="px-4 py-3 font-medium">পরবর্তী করণীয় ও ফলো-আপ</th>
                  <th className="px-4 py-3 font-medium text-right">দ্রুত CRM অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredApps.map((app) => {
                  const urgency = getFollowUpUrgency(app);
                  const phoneClean = (app.recruiterPhone || '').replace(/[^+\d]/g, '');
                  const waUrl = buildWhatsAppUrl(app.recruiterPhone);

                  return (
                    <tr
                      key={app.id}
                      onClick={() => onSelectApplication(app)}
                      className="cursor-pointer hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-slate-900">{app.jobTitle}</span>
                          {app.personalizedCvText && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                              <Sparkles className="h-2.5 w-2.5" />
                              <span>AI CV</span>
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-medium text-slate-700">{app.company}</span>
                          <span aria-hidden="true">·</span>
                          <span>{app.location}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-slate-600">
                            {formatSalaryBn(
                              app.salaryMin,
                              app.salaryMax,
                              app.salaryCurrency || 'BDT'
                            )}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{app.skillMatchPct}% মিল</span>
                        </div>
                        <div
                          className="mt-1 flex items-center gap-2 text-[11px]"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <a
                            href={app.applyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-blue-700 hover:underline"
                          >
                            <span>{formatCleanDomain(app.applyUrl)}</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-400">
                            {METHOD_LABELS_BN[app.submissionMethod]}
                          </span>
                        </div>
                      </td>

                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex flex-col gap-1.5">
                          <div className="flex items-center gap-2">
                            {renderStatusCell(app.status)}
                            {renderPriorityBadge(app.priority)}
                          </div>
                          <select
                            aria-label={`${app.jobTitle}-এর অবস্থা পরিবর্তন করুন`}
                            value={app.status}
                            onChange={(e) =>
                              onQuickStatusChange(app, e.target.value as ApplicationStatus)
                            }
                            className="w-fit rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-600 hover:border-slate-300 focus:border-blue-600 focus:outline-none"
                          >
                            <option value="Saved">{STATUS_LABELS_BN.Saved}</option>
                            <option value="Applied">{STATUS_LABELS_BN.Applied}</option>
                            <option value="Screening">{STATUS_LABELS_BN.Screening}</option>
                            <option value="Interview">{STATUS_LABELS_BN.Interview}</option>
                            <option value="Offer">{STATUS_LABELS_BN.Offer}</option>
                            <option value="Rejected">{STATUS_LABELS_BN.Rejected}</option>
                            <option value="Withdrawn">{STATUS_LABELS_BN.Withdrawn}</option>
                          </select>
                        </div>
                      </td>

                      <td
                        className="px-4 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="space-y-1 text-[11px]">
                          {app.recruiterEmail ? (
                            <div className="font-mono text-blue-700">{app.recruiterEmail}</div>
                          ) : (
                            <div className="text-slate-400">ইমেইল যোগ করুন</div>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            {phoneClean && (
                              <a
                                href={`tel:${phoneClean}`}
                                className="inline-flex items-center gap-0.5 font-mono text-emerald-700 hover:underline"
                              >
                                <Phone className="h-3 w-3" />
                                <span>{app.recruiterPhone}</span>
                              </a>
                            )}
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-700 hover:bg-emerald-100"
                              >
                                WA
                              </a>
                            )}
                            <a
                              href={
                                app.companyLinkedinUrl ||
                                `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(
                                  app.company
                                )}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                            >
                              <Linkedin className="h-3 w-3" />
                              <span>LinkedIn</span>
                            </a>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-slate-800">
                            {app.nextAction || 'Follow-Up #1 করুন'}
                          </div>
                          {app.nextFollowUpAt ? (
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[11px] tabular-nums ${
                                urgency === 'overdue'
                                  ? 'font-semibold text-red-600'
                                  : urgency === 'today'
                                    ? 'font-semibold text-amber-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {(urgency === 'overdue' || urgency === 'today') && (
                                <AlertCircle className="h-3 w-3 shrink-0" />
                              )}
                              <span>
                                {formatDateBn(app.nextFollowUpAt)}
                                {urgency === 'overdue'
                                  ? ' (বিলম্বিত)'
                                  : urgency === 'today'
                                    ? ' (আজ)'
                                    : ''}
                                {' · '}টাচ #{app.followUpCount || 0}
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">ফলো-আপ সমাপ্ত</span>
                          )}
                        </div>
                      </td>

                      <td
                        className="px-4 py-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onQuickSendFollowUpEmail(app)}
                            title="Gmail ফলো-আপ পাঠান"
                            className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                          >
                            <Mail className="h-3 w-3" />
                            <span>Email</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyFollowUpId === app.id}
                            onClick={() => handleQuickDone(app, 'Email')}
                            title="ফলো-আপ সম্পন্ন লগ করে +২ দিন পর সেট করুন"
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span>+২ দিন</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectApplication(app)}
                            className="inline-flex items-center gap-0.5 rounded px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                          >
                            <span>বিস্তারিত</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

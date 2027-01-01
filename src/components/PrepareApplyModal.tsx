import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ExternalLink,
  Copy,
  Check,
  Download,
  RefreshCw,
  FileText,
  Mail,
  MessageSquare,
  CalendarClock,
  MapPin,
  Globe,
  Phone,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Sparkles,
  Save,
  Pencil,
} from 'lucide-react';
import type {
  CandidateProfile,
  CvSource,
  EvaluatedJob,
  PreparedApplicationKit,
  ResumeInfo,
} from '../types';
import { downloadTailoredPdf } from '../lib/pdf';
import { ensureEmailSignature } from '../lib/gmail';
import { authFetch, downloadProtectedFile } from '../lib/firebase';
import {
  buildWhatsAppUrl,
  getOpenInBrowserLabel,
  getWebOnlyHref,
  isAndroidBrowser,
} from '../lib/webLink';

interface PrepareApplyModalProps {
  job: EvaluatedJob | null;
  applicationId?: string;
  alreadyApplied?: boolean;
  portfolioResume: ResumeInfo | null;
  profile: CandidateProfile;
  onClose: () => void;
  onJobUpdated: (job: EvaluatedJob) => void;
  onMarkApplied: (jobId: string) => Promise<void>;
  onPreviewPdf: (url: string, filename: string) => void;
  onOpenEmailComposer: (params: {
    to: string;
    subject: string;
    body: string;
    jobTitle: string;
    company: string;
    applicationId?: string;
    jobId: string;
    selectedCvSource: CvSource;
    generatedCvFilename?: string;
    generatedCvText?: string;
    coverLetterFilename?: string;
    coverLetterText?: string;
  }) => void;
}

type ModalSection = 'guide' | 'circular' | 'cv' | 'cover';

export const PrepareApplyModal: React.FC<PrepareApplyModalProps> = ({
  job,
  applicationId,
  alreadyApplied,
  portfolioResume,
  profile,
  onClose,
  onJobUpdated,
  onMarkApplied,
  onPreviewPdf,
  onOpenEmailComposer,
}) => {
  const [liveJob, setLiveJob] = useState<EvaluatedJob | null>(job);
  const [kit, setKit] = useState<PreparedApplicationKit | null>(job?.preparedKit || null);
  const [selectedCvSource, setSelectedCvSource] = useState<CvSource>(
    job?.preparedKit?.selectedCvSource || 'portfolio'
  );
  const [editedCvText, setEditedCvText] = useState(
    job?.preparedKit?.personalizedCvText || ''
  );
  const [editedCoverText, setEditedCoverText] = useState(
    job?.preparedKit?.personalizedCoverLetter || ''
  );
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [editedEmailSubject, setEditedEmailSubject] = useState(
    job?.preparedKit?.coldEmailSubject || ''
  );
  const [editedEmailBody, setEditedEmailBody] = useState(
    job?.preparedKit?.personalizedColdEmail || ''
  );

  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isGeneratingKit, setIsGeneratingKit] = useState(false);
  const [isSavingKit, setIsSavingKit] = useState(false);
  const [savedFlag, setSavedFlag] = useState<string | null>(null);
  const [isMarkingApplied, setIsMarkingApplied] = useState(false);
  const [section, setSection] = useState<ModalSection>('guide');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const editorSectionRef = useRef<HTMLDivElement | null>(null);
  const cvTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const coverTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const openEditorSection = (target: 'cv' | 'cover') => {
    setSection(target);
    window.setTimeout(() => {
      editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (target === 'cv') {
        cvTextareaRef.current?.focus();
      } else {
        coverTextareaRef.current?.focus();
      }
    }, 60);
  };

  useEffect(() => {
    setLiveJob(job);
    const initialKit = job?.preparedKit || null;
    setKit(initialKit);
    setSelectedCvSource(initialKit?.selectedCvSource || 'portfolio');
    setEditedCvText(initialKit?.personalizedCvText || '');
    setEditedCoverText(initialKit?.personalizedCoverLetter || '');
    setEditedEmailSubject(initialKit?.coldEmailSubject || '');
    setEditedEmailBody(initialKit?.personalizedColdEmail || '');
    setIsEditingEmail(false);
    setSection('guide');
    setErrorMsg(null);
    setSavedFlag(null);
  }, [job?.id]);

  // Fetch full job details & auto-create tailored CV/cover letter (with Portfolio CV as default priority)
  useEffect(() => {
    if (!job) return;
    let cancelled = false;

    const run = async () => {
      setIsLoadingDetails(true);
      setErrorMsg(null);
      try {
        const res = await authFetch(`/api/jobs/${encodeURIComponent(job.id)}/details`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data.job) {
            setLiveJob(data.job);
            onJobUpdated(data.job);
          }
        }
      } catch {
        // Non-fatal; continue with cached listing
      } finally {
        if (!cancelled) setIsLoadingDetails(false);
      }

      if (!job.preparedKit && !cancelled) {
        setIsGeneratingKit(true);
        try {
          const pRes = await authFetch('/api/applications/personalize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobId: job.id, applicationId, skipEnrich: true }),
          });
          const pData = await pRes.json();
          if (!pRes.ok) throw new Error(pData.error || 'সিভি ও কভার লেটার তৈরি করা যায়নি।');
          if (!cancelled) {
            if (pData.kit) {
              setKit(pData.kit);
              setSelectedCvSource(pData.kit.selectedCvSource || 'portfolio');
              setEditedCvText(pData.kit.personalizedCvText || '');
              setEditedCoverText(pData.kit.personalizedCoverLetter || '');
              setEditedEmailSubject(pData.kit.coldEmailSubject || '');
              setEditedEmailBody(pData.kit.personalizedColdEmail || '');
              setIsEditingEmail(false);
            }
            if (pData.job) {
              setLiveJob(pData.job);
              onJobUpdated(pData.job);
            }
          }
        } catch (err: any) {
          if (!cancelled) setErrorMsg(err?.message || 'সিভি ও স্ক্রিপ্ট তৈরি করা যায়নি।');
        } finally {
          if (!cancelled) setIsGeneratingKit(false);
        }
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [job?.id]);

  if (!job || !liveJob) return null;

  const isBdjobs =
    liveJob.source === 'Bdjobs Live' || /bdjobs\.com/i.test(liveJob.applyUrl);

  const cvDirty = Boolean(kit && editedCvText !== kit.personalizedCvText);
  const coverDirty = Boolean(kit && editedCoverText !== kit.personalizedCoverLetter);
  const emailDirty = Boolean(
    kit &&
      (editedEmailSubject !== (kit.coldEmailSubject || '') ||
        editedEmailBody !== (kit.personalizedColdEmail || ''))
  );

  const persistKitPatch = async (
    patch: {
      selectedCvSource?: CvSource;
      personalizedCvText?: string;
      personalizedCoverLetter?: string;
      coldEmailSubject?: string;
      personalizedColdEmail?: string;
    },
    flagKey: string
  ): Promise<PreparedApplicationKit | null> => {
    setIsSavingKit(true);
    setErrorMsg(null);
    try {
      const res = await authFetch('/api/applications/kit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: liveJob.id,
          applicationId,
          ...patch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'পরিবর্তন সেভ করা যায়নি।');
      const savedKit: PreparedApplicationKit | null = data.kit || null;
      if (savedKit) {
        setKit(savedKit);
        if (patch.selectedCvSource !== undefined) {
          setSelectedCvSource(savedKit.selectedCvSource || 'portfolio');
        }
        // Only sync textarea state for fields that were saved or not currently dirty
        if (patch.personalizedCvText !== undefined || !cvDirty) {
          setEditedCvText(savedKit.personalizedCvText || '');
        }
        if (patch.personalizedCoverLetter !== undefined || !coverDirty) {
          setEditedCoverText(savedKit.personalizedCoverLetter || '');
        }
        if (
          patch.coldEmailSubject !== undefined ||
          patch.personalizedColdEmail !== undefined ||
          !emailDirty
        ) {
          setEditedEmailSubject(savedKit.coldEmailSubject || '');
          setEditedEmailBody(savedKit.personalizedColdEmail || '');
        }
      }
      if (data.job) {
        setLiveJob(data.job);
        onJobUpdated(data.job);
      }
      setSavedFlag(flagKey);
      setTimeout(() => setSavedFlag((curr) => (curr === flagKey ? null : curr)), 2500);
      return savedKit;
    } catch (err: any) {
      setErrorMsg(err?.message || 'পরিবর্তন সেভ করা যায়নি।');
      return null;
    } finally {
      setIsSavingKit(false);
    }
  };

  const handleChooseCvSource = async (source: CvSource) => {
    setSelectedCvSource(source);
    await persistKitPatch(
      {
        selectedCvSource: source,
        ...(cvDirty ? { personalizedCvText: editedCvText } : {}),
        ...(coverDirty ? { personalizedCoverLetter: editedCoverText } : {}),
      },
      `source_${source}`
    );
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      setErrorMsg('ক্লিপবোর্ড ব্লক হয়েছে — অনুগ্রহ করে নিজে সিলেক্ট করে কপি করুন।');
    }
  };

  const handleRegenerate = async () => {
    setIsGeneratingKit(true);
    setErrorMsg(null);
    try {
      const pRes = await authFetch('/api/applications/personalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: liveJob.id, applicationId, skipEnrich: true }),
      });
      const pData = await pRes.json();
      if (!pRes.ok) throw new Error(pData.error || 'নতুন করে তৈরি করা যায়নি।');
      if (pData.kit) {
        setKit(pData.kit);
        setSelectedCvSource(pData.kit.selectedCvSource || selectedCvSource);
        setEditedCvText(pData.kit.personalizedCvText || '');
        setEditedCoverText(pData.kit.personalizedCoverLetter || '');
        setEditedEmailSubject(pData.kit.coldEmailSubject || '');
        setEditedEmailBody(pData.kit.personalizedColdEmail || '');
        setIsEditingEmail(false);
      }
      if (pData.job) {
        setLiveJob(pData.job);
        onJobUpdated(pData.job);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'নতুন করে তৈরি করা যায়নি।');
    } finally {
      setIsGeneratingKit(false);
    }
  };

  const handleMarkAppliedClick = async () => {
    setIsMarkingApplied(true);
    try {
      if (kit && (cvDirty || coverDirty || emailDirty)) {
        await persistKitPatch(
          {
            selectedCvSource,
            ...(cvDirty ? { personalizedCvText: editedCvText } : {}),
            ...(coverDirty ? { personalizedCoverLetter: editedCoverText } : {}),
            ...(emailDirty
              ? {
                  coldEmailSubject: editedEmailSubject,
                  personalizedColdEmail: editedEmailBody,
                }
              : {}),
          },
          'auto_saved'
        );
      }
      await onMarkApplied(liveJob.id);
      onClose();
    } finally {
      setIsMarkingApplied(false);
    }
  };

  const activeWebsite =
    liveJob.companyWebsite && !/^https?:\/\//i.test(liveJob.companyWebsite)
      ? `https://${liveJob.companyWebsite}`
      : liveJob.companyWebsite;

  const chosenCvFilename =
    selectedCvSource === 'generated'
      ? kit?.recommendedCvFilename || portfolioResume?.filename || 'Tailored_CV.pdf'
      : portfolioResume?.filename || kit?.recommendedCvFilename || 'Portfolio_CV.pdf';

  const chosenCvLabel =
    selectedCvSource === 'generated' ? 'তৈরিকৃত (Tailored) সিভি' : 'মূল পোর্টফোলিও সিভি';

  const activeEmailSubject = emailDirty
    ? editedEmailSubject
    : kit?.coldEmailSubject || editedEmailSubject || '';
  const activeEmailRawBody = emailDirty
    ? editedEmailBody
    : kit?.personalizedColdEmail || editedEmailBody || '';

  const signedColdEmail = kit
    ? ensureEmailSignature(activeEmailRawBody, {
        fullName: profile.fullName,
        headline: profile.headline,
        phone: profile.phone,
        email: profile.notificationEmail,
        portfolioUrl: profile.portfolioUrl,
        linkedinUrl: profile.linkedinUrl,
      })
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 p-0 sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`আবেদনের প্রস্তুতি: ${liveJob.title}`}
    >
      <div className="flex h-[95dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:h-auto sm:max-h-[92vh] sm:rounded-xl">
        {/* Mobile drag handle */}
        <div className="flex justify-center pt-2 pb-0.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </div>
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 truncate">
              {liveJob.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 truncate">
              <strong className="font-medium text-slate-900">{liveJob.company}</strong>
              {' · '}
              {liveJob.location}
              {liveJob.deadline ? ` · শেষ তারিখ: ${liveJob.deadline}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4 space-y-4">
          {/* Before You Click — Bangla 3-Step Instructions */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-amber-950">
              ওয়েব লিংকে ক্লিক করার আগে এই ৩টি কাজ করুন:
            </div>
            <ol className="space-y-1.5 text-xs text-amber-950/90 leading-relaxed">
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-950">
                  ১
                </span>
                <span>
                  নিচে থেকে বেছে নিন কোন সিভি পাঠাবেন — আপনার{' '}
                  <strong>মূল পোর্টফোলিও সিভি</strong> ডিফল্ট অগ্রাধিকারে সেট করা আছে। এখন নির্বাচিত:{' '}
                  <strong className="font-semibold">{chosenCvLabel}</strong>{' '}
                  <span className="font-mono text-[11px]">({chosenCvFilename})</span>।
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-950">
                  ২
                </span>
                <span>
                  {kit?.actionTip ||
                    (liveJob.applyInstructions
                      ? `আবেদনের নিয়ম: ${liveJob.applyInstructions.slice(0, 140)}`
                      : `প্রয়োজনে "সিভি প্রিভিউ ও এডিট" বা "কভার লেটার এডিট" ট্যাবে গিয়ে লেখা পরিবর্তন করে সেভ করুন এবং "কী বলবেন ও লিখবেন" থেকে মেসেজ কপি করুন।`)}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-950">
                  ৩
                </span>
                <span>
                  নিচের <strong>{getOpenInBrowserLabel(liveJob.applyUrl)}</strong> বাটনে ক্লিক করে
                  সরাসরি ব্রাউজারে চাকরির লিংকটি খুলুন
                  {isAndroidBrowser() && isBdjobs ? ' (Bdjobs মোবাইল অ্যাপ এড়িয়ে যাবে)' : ''}।
                </span>
              </li>
            </ol>
          </div>

          {/* Exact Job Link Box */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-600">
                চাকরির আসল ওয়েব লিংক
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy('url', liveJob.applyUrl)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {copiedKey === 'url' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>কপি হয়েছে</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>লিংক কপি করুন</span>
                    </>
                  )}
                </button>
                <a
                  href={buildWhatsAppUrl({
                    text: `${liveJob.title} — ${liveJob.company}\nWeb Link: ${liveJob.applyUrl}\nSelected CV (${chosenCvLabel}): ${chosenCvFilename}${
                      kit ? `\n\n${kit.actionTip}` : ''
                    }`,
                  })}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>হোয়াটসঅ্যাপে পাঠান</span>
                </a>
                <a
                  href={getWebOnlyHref(liveJob.applyUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                >
                  <span>{getOpenInBrowserLabel(liveJob.applyUrl)}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
            <div className="break-all rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-blue-700">
              {liveJob.applyUrl}
            </div>
            {isBdjobs && (
              <p className="text-[11px] text-slate-600">
                <strong>টিপস:</strong> অ্যান্ড্রয়েড ফোনে উপরের বাটন সরাসরি{' '}
                <strong>Chrome ব্রাউজারে</strong> খুলবে যেন Bdjobs অ্যাপে না যায়। তবুও অ্যাপে চলে গেলে{' '}
                <strong>লিংক কপি করুন</strong> বাটনে চাপ দিয়ে Chrome-এ পেস্ট করুন, অথবা নিচের{' '}
                <strong>পূর্ণ সার্কুলার</strong> ট্যাবেই পুরো বিজ্ঞপ্তি পড়ুন।
              </p>
            )}
          </div>

          {/* CV Priority Picker: Portfolio CV (Main Priority) vs Generated CV */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-950">
                <Sparkles className="h-4 w-4 text-blue-700" />
                <span>কোন সিভি পাঠাবেন? (পাঠানোর আগে আপনি নির্বাচন করুন)</span>
              </div>
              <button
                type="button"
                disabled={isGeneratingKit}
                onClick={handleRegenerate}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isGeneratingKit ? 'animate-spin' : ''}`} />
                <span>{isGeneratingKit ? 'তৈরি হচ্ছে...' : 'আবার তৈরি করুন'}</span>
              </button>
            </div>

            {/* Option 1: Portfolio CV (Main Priority) */}
            <div
              className={`rounded-md border px-3 py-2.5 transition-colors ${
                selectedCvSource === 'portfolio'
                  ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white/80 hover:bg-white'
              }`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={() => handleChooseCvSource('portfolio')}
                  className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selectedCvSource === 'portfolio'
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selectedCvSource === 'portfolio' && <Check className="h-2.5 w-2.5" />}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-900">
                        ১. পোর্টফোলিও সিভি
                      </span>
                      <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-800">
                        মূল অগ্রাধিকার
                      </span>
                      {selectedCvSource === 'portfolio' && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          নির্বাচিত
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[11px] text-slate-600 mt-0.5">
                      {portfolioResume?.filename || 'পোর্টফোলিও সিভি আপলোড করা নেই'}
                    </div>
                  </div>
                </button>

                {portfolioResume?.fileUrl && (
                  <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                    <button
                      type="button"
                      onClick={() =>
                        onPreviewPdf(portfolioResume.fileUrl!, portfolioResume.filename)
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" />
                      <span>পিডিএফ খুলুন</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProtectedFile(portfolioResume.fileUrl!, portfolioResume.filename)
                      }
                      className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>ডাউনলোড</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Option 2: Generated / Editable Tailored CV */}
            {isGeneratingKit && !kit ? (
              <div className="flex items-center gap-2 rounded-md border border-blue-200 bg-white px-3 py-2.5 text-xs text-blue-800">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>তৈরিকৃত সিভি, কভার লেটার এবং স্ক্রিপ্ট প্রস্তুত হচ্ছে...</span>
              </div>
            ) : kit ? (
              <>
                <div
                  className={`rounded-md border px-3 py-2.5 transition-colors ${
                    selectedCvSource === 'generated'
                      ? 'border-blue-600 bg-white ring-1 ring-blue-600'
                      : 'border-slate-200 bg-white/80 hover:bg-white'
                  }`}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="button"
                      onClick={() => handleChooseCvSource('generated')}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          selectedCvSource === 'generated'
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selectedCvSource === 'generated' && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">
                            ২. তৈরিকৃত (Tailored) সিভি
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            দ্বিতীয় পছন্দ
                          </span>
                          {selectedCvSource === 'generated' && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              নির্বাচিত
                            </span>
                          )}
                          {kit.editedAt && (
                            <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] text-amber-800">
                              এডিট করা
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[11px] text-slate-600 mt-0.5">
                          {kit.recommendedCvFilename}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0 pl-6 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => openEditorSection('cv')}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>এডিট</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadTailoredPdf({
                            filename: kit.recommendedCvFilename,
                            content: editedCvText || kit.personalizedCvText,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        <span>পিডিএফ</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cover Letter Quick Row */}
                <div className="flex flex-col gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="h-4 w-4 shrink-0 text-slate-500" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold text-slate-500">
                        কভার লেটার ফাইল (চাইলে এডিট করতে পারবেন)
                      </div>
                      <div className="truncate font-mono text-xs text-slate-800">
                        {kit.recommendedCoverLetterFilename}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditorSection('cover')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>এডিট</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTailoredPdf({
                          filename: kit.recommendedCoverLetterFilename,
                          content: editedCoverText || kit.personalizedCoverLetter,
                          docTitle: `Cover Letter — ${liveJob.title} at ${liveJob.company}`,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>ডাউনলোড</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-900">
                  <span>
                    <strong>পরবর্তী করণীয়:</strong> {kit.actionTip}
                  </span>
                  {savedFlag && (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700 shrink-0">
                      <Check className="h-3.5 w-3.5" />
                      সেভ হয়েছে
                    </span>
                  )}
                </div>
              </>
            ) : null}
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section Tabs */}
          <div
            ref={editorSectionRef}
            className="flex flex-nowrap overflow-x-auto no-scrollbar items-center gap-1 rounded-lg bg-slate-100 p-1 scroll-mt-3"
          >
            {(
              [
                { id: 'guide', label: 'কী বলবেন ও লিখবেন' },
                { id: 'circular', label: 'পূর্ণ সার্কুলার' },
                { id: 'cv', label: `সিভি এডিট${cvDirty ? ' *' : ''}` },
                { id: 'cover', label: `কভার লেটার এডিট${coverDirty ? ' *' : ''}` },
              ] as Array<{ id: ModalSection; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  section === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Guide Section */}
          {section === 'guide' && kit && (
            <div className="space-y-3">
              {/* Moment 1: Portal Box */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    ১. পোর্টাল আবেদন বক্সে লিখবেন (&ldquo;Why should we hire you?&rdquo;)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('portal', kit.portalPitch)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedKey === 'portal' ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedKey === 'portal' ? 'কপি হয়েছে' : 'কপি'}</span>
                  </button>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.portalPitch}
                </p>
              </div>

              {/* Moment 2: Direct Email (Inline Editable Draft — Never Auto-Sends) */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Mail className="h-3.5 w-3.5 text-blue-700" />
                    <span className="break-all">
                      ২. এইচআর-কে সরাসরি ইমেইল
                      {liveJob.recruiterEmail ? ` (${liveJob.recruiterEmail})` : ''}
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isEditingEmail) {
                          setEditedEmailSubject(kit.coldEmailSubject || '');
                          setEditedEmailBody(signedColdEmail);
                        }
                        setIsEditingEmail((prev) => !prev);
                      }}
                      className="inline-flex min-h-[40px] sm:min-h-[30px] flex-1 sm:flex-initial items-center justify-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-800 hover:bg-blue-100 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>{isEditingEmail ? 'প্রিভিউ' : 'এডিট'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'email',
                          `Subject: ${activeEmailSubject}\n\n${signedColdEmail}`
                        )
                      }
                      className="inline-flex min-h-[40px] sm:min-h-[30px] flex-1 sm:flex-initial items-center justify-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'email' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'email' ? 'কপি হয়েছে' : 'কপি'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (cvDirty || coverDirty || emailDirty) {
                          await persistKitPatch(
                            {
                              selectedCvSource,
                              ...(cvDirty ? { personalizedCvText: editedCvText } : {}),
                              ...(coverDirty ? { personalizedCoverLetter: editedCoverText } : {}),
                              ...(emailDirty
                                ? {
                                    coldEmailSubject: editedEmailSubject,
                                    personalizedColdEmail: editedEmailBody,
                                  }
                                : {}),
                            },
                            'auto_saved'
                          );
                        }
                        onOpenEmailComposer({
                          to: liveJob.recruiterEmail || '',
                          subject: activeEmailSubject,
                          body: signedColdEmail,
                          jobTitle: liveJob.title,
                          company: liveJob.company,
                          applicationId,
                          jobId: liveJob.id,
                          selectedCvSource,
                          generatedCvFilename: kit.recommendedCvFilename,
                          generatedCvText: cvDirty ? editedCvText : kit.personalizedCvText,
                          coverLetterFilename: kit.recommendedCoverLetterFilename,
                          coverLetterText: coverDirty
                            ? editedCoverText
                            : kit.personalizedCoverLetter,
                        });
                      }}
                      className="inline-flex min-h-[40px] sm:min-h-[30px] w-full sm:w-auto items-center justify-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Mail className="h-3 w-3" />
                      <span>ইমেইল ড্রাফট এডিট / সেভ</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800">
                    সংযুক্ত হবে: {chosenCvFilename} + সিগনেচার
                  </span>
                  <div className="flex items-center gap-2">
                    {emailDirty && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        অসংরক্ষিত এডিট
                      </span>
                    )}
                    {savedFlag === 'email_saved' && !emailDirty && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                        <Check className="h-3 w-3" />
                        ড্রাফট সেভ হয়েছে
                      </span>
                    )}
                  </div>
                </div>

                {isEditingEmail ? (
                  <div className="space-y-2 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        বিষয় (Subject)
                      </label>
                      <input
                        type="text"
                        value={editedEmailSubject}
                        onChange={(e) => setEditedEmailSubject(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[36px] rounded-md border border-blue-300 bg-white px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        ইমেইল বডি (এখানে এডিট করলে সরাসরি পাঠানো হবে না)
                      </label>
                      <textarea
                        rows={10}
                        value={editedEmailBody}
                        onChange={(e) => setEditedEmailBody(e.target.value)}
                        className="w-full rounded-md border border-blue-300 bg-white px-3 py-2.5 text-[15px] sm:text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {emailDirty && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditedEmailSubject(kit.coldEmailSubject || '');
                            setEditedEmailBody(kit.personalizedColdEmail || '');
                          }}
                          className="min-h-[40px] sm:min-h-[32px] rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          রিসেট
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSavingKit || !emailDirty}
                        onClick={async () => {
                          await persistKitPatch(
                            {
                              coldEmailSubject: editedEmailSubject,
                              personalizedColdEmail: editedEmailBody,
                              selectedCvSource,
                            },
                            'email_saved'
                          );
                        }}
                        className="inline-flex min-h-[40px] sm:min-h-[32px] items-center justify-center gap-1 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      >
                        {isSavingKit ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        <span>{isSavingKit ? 'সেভ হচ্ছে...' : 'ড্রাফট সেভ করুন'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-[11px] font-medium text-slate-500">
                      বিষয়: <span className="text-slate-800">{activeEmailSubject}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {signedColdEmail}
                    </p>
                  </>
                )}
              </div>

              {/* Moment 3: WhatsApp / LinkedIn DM / Phone Call */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
                    <span>৩. হোয়াটসঅ্যাপ / লিংকডইন / ফোনে কী বলবেন (আবেদনের পরপরই)</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('chat', kit.chatOrCallScript)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'chat' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'chat' ? 'কপি হয়েছে' : 'কপি'}</span>
                    </button>
                    <a
                      href={buildWhatsAppUrl({
                        phone: liveJob.recruiterPhone,
                        text: kit.chatOrCallScript,
                      })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800"
                    >
                      <MessageSquare className="h-3 w-3" />
                      <span>হোয়াটসঅ্যাপে পাঠান</span>
                    </a>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.chatOrCallScript}
                </p>
              </div>

              {/* Moment 4: Follow-Up 2 Days Later */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <CalendarClock className="h-3.5 w-3.5 text-amber-700" />
                    <span>৪. ফলো-আপ মেসেজ (২ দিন পর পাঠাবেন)</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('followup', kit.followUpScript)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'followup' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'followup' ? 'কপি হয়েছে' : 'কপি'}</span>
                    </button>
                    <a
                      href={buildWhatsAppUrl({
                        phone: liveJob.recruiterPhone,
                        text: kit.followUpScript,
                      })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                    >
                      <MessageSquare className="h-3 w-3" />
                      <span>হোয়াটসঅ্যাপ</span>
                    </a>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.followUpScript}
                </p>
              </div>
            </div>
          )}

          {/* Full Circular Section */}
          {section === 'circular' && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs text-slate-700">
              {isLoadingDetails && (
                <div className="flex items-center gap-2 text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>পূর্ণ সার্কুলার লোড হচ্ছে...</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {liveJob.companyAddress && (
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{liveJob.companyAddress}</span>
                  </div>
                )}
                {activeWebsite && (
                  <div className="flex items-center gap-2">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <a
                      href={activeWebsite}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-700 hover:underline truncate"
                    >
                      {activeWebsite}
                    </a>
                  </div>
                )}
                {liveJob.recruiterEmail && (
                  <div className="flex items-center gap-2 font-mono text-[11px] text-blue-700">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{liveJob.recruiterEmail}</span>
                  </div>
                )}
                {liveJob.recruiterPhone && (
                  <div className="flex items-center gap-2 font-mono text-[11px] text-emerald-700">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{liveJob.recruiterPhone}</span>
                  </div>
                )}
              </div>

              {liveJob.companyBusiness && (
                <div className="border-t border-slate-100 pt-2.5">
                  <span className="font-semibold text-slate-900">কোম্পানির কাজ: </span>
                  <span>{liveJob.companyBusiness}</span>
                </div>
              )}

              {liveJob.applyInstructions && (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
                  <div className="font-semibold text-amber-900">আবেদনের নিয়ম</div>
                  <p className="mt-1 whitespace-pre-wrap text-amber-900/90">
                    {liveJob.applyInstructions}
                  </p>
                </div>
              )}

              <div className="border-t border-slate-100 pt-2.5">
                <div className="font-semibold text-slate-900 mb-1">কাজের বিবরণ</div>
                <p className="whitespace-pre-wrap leading-relaxed">
                  {liveJob.description || 'কোনো বিবরণ পাওয়া যায়নি।'}
                </p>
              </div>

              {liveJob.requirements && (
                <div className="border-t border-slate-100 pt-2.5">
                  <div className="font-semibold text-slate-900 mb-1">যোগ্যতা ও শর্তাবলি</div>
                  <p className="whitespace-pre-wrap leading-relaxed">{liveJob.requirements}</p>
                </div>
              )}
            </div>
          )}

          {/* Editable Generated CV Section */}
          {section === 'cv' && (
            kit ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-slate-600">
                      তৈরিকৃত সিভির লেখা সরাসরি এডিট করে সেভ করুন (ইমেইলে ও পিডিএফে এই লেখাই যাবে)।
                    </span>
                    {cvDirty && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        অসংরক্ষিত পরিবর্তন
                      </span>
                    )}
                    {savedFlag === 'cv_saved' && !cvDirty && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <Check className="h-3 w-3" />
                        সেভ হয়েছে
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {cvDirty && (
                      <button
                        type="button"
                        onClick={() => setEditedCvText(kit.personalizedCvText || '')}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        রিসেট
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy('cvtext', editedCvText)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'cvtext' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'cvtext' ? 'কপি হয়েছে' : 'কপি করুন'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTailoredPdf({
                          filename: kit.recommendedCvFilename,
                          content: editedCvText,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>পিডিএফ ডাউনলোড</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingKit || !cvDirty}
                      onClick={() =>
                        persistKitPatch(
                          { personalizedCvText: editedCvText, selectedCvSource },
                          'cv_saved'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingKit ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      <span>{isSavingKit ? 'সেভ হচ্ছে...' : 'পরিবর্তন সেভ করুন'}</span>
                    </button>
                  </div>
                </div>
                <textarea
                  ref={cvTextareaRef}
                  rows={16}
                  value={editedCvText}
                  onChange={(e) => setEditedCvText(e.target.value)}
                  placeholder="আপনার তৈরিকৃত সিভির লেখা এখানে এডিট করুন..."
                  className="w-full rounded-lg border border-blue-300 bg-white p-3.5 sm:p-4 font-mono text-[14px] sm:text-[11px] leading-relaxed text-slate-800 ring-1 ring-blue-100 focus:border-blue-600 focus:ring-2 focus:ring-blue-200 focus:outline-none"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-600">
                {isGeneratingKit ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
                    <span>তৈরিকৃত সিভি প্রস্তুত হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <span>এখনো তৈরিকৃত সিভি তৈরি হয়নি।</span>
                    <button
                      type="button"
                      onClick={handleRegenerate}
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>এখন তৈরি করুন</span>
                    </button>
                  </>
                )}
              </div>
            )
          )}

          {/* Editable Cover Letter Section */}
          {section === 'cover' && (
            kit ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-slate-600">
                      এখানে কভার লেটার সরাসরি এডিট করে সেভ ও পিডিএফ ডাউনলোড করতে পারবেন।
                    </span>
                    {coverDirty && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                        অসংরক্ষিত পরিবর্তন
                      </span>
                    )}
                    {savedFlag === 'cover_saved' && !coverDirty && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <Check className="h-3 w-3" />
                        সেভ হয়েছে
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {coverDirty && (
                      <button
                        type="button"
                        onClick={() => setEditedCoverText(kit.personalizedCoverLetter || '')}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        রিসেট
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopy('covertext', editedCoverText)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'covertext' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'covertext' ? 'কপি হয়েছে' : 'কপি করুন'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadTailoredPdf({
                          filename: kit.recommendedCoverLetterFilename,
                          content: editedCoverText,
                          docTitle: `Cover Letter — ${liveJob.title} at ${liveJob.company}`,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      <span>পিডিএফ ডাউনলোড</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSavingKit || !coverDirty}
                      onClick={() =>
                        persistKitPatch(
                          { personalizedCoverLetter: editedCoverText, selectedCvSource },
                          'cover_saved'
                        )
                      }
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingKit ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      <span>{isSavingKit ? 'সেভ হচ্ছে...' : 'পরিবর্তন সেভ করুন'}</span>
                    </button>
                  </div>
                </div>
                <textarea
                  ref={coverTextareaRef}
                  rows={14}
                  value={editedCoverText}
                  onChange={(e) => setEditedCoverText(e.target.value)}
                  placeholder="আপনার কভার লেটারের লেখা এখানে এডিট করুন..."
                  className="w-full rounded-lg border border-blue-300 bg-white p-3.5 sm:p-4 font-sans text-[15px] sm:text-xs leading-relaxed text-slate-800 ring-1 ring-blue-100 focus:border-blue-600 focus:ring-2 focus:ring-blue-200 focus:outline-none"
                />
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-600">
                {isGeneratingKit ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
                    <span>কভার লেটার প্রস্তুত হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <span>এখনো কভার লেটার তৈরি হয়নি।</span>
                    <button
                      type="button"
                      onClick={handleRegenerate}
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>এখন তৈরি করুন</span>
                    </button>
                  </>
                )}
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 pb-safe sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] sm:min-h-[36px] rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            বন্ধ করুন
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <a
              href={getWebOnlyHref(liveJob.applyUrl)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <span>{getOpenInBrowserLabel(liveJob.applyUrl)}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {!alreadyApplied && (
              <button
                type="button"
                disabled={isMarkingApplied || isGeneratingKit}
                onClick={handleMarkAppliedClick}
                className="inline-flex min-h-[46px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {isMarkingApplied ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>আবেদন করেছি — ফলো-আপে নিন</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import type { EvaluatedJob, PreparedApplicationKit } from '../types';
import { downloadTailoredPdf } from '../lib/pdf';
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
  onClose: () => void;
  onJobUpdated: (job: EvaluatedJob) => void;
  onMarkApplied: (jobId: string) => Promise<void>;
  onOpenEmailComposer: (params: {
    to: string;
    subject: string;
    body: string;
    jobTitle: string;
    company: string;
    applicationId?: string;
  }) => void;
}

type ModalSection = 'guide' | 'circular' | 'cv' | 'cover';

export const PrepareApplyModal: React.FC<PrepareApplyModalProps> = ({
  job,
  applicationId,
  alreadyApplied,
  onClose,
  onJobUpdated,
  onMarkApplied,
  onOpenEmailComposer,
}) => {
  const [liveJob, setLiveJob] = useState<EvaluatedJob | null>(job);
  const [kit, setKit] = useState<PreparedApplicationKit | null>(job?.preparedKit || null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [isGeneratingKit, setIsGeneratingKit] = useState(false);
  const [isMarkingApplied, setIsMarkingApplied] = useState(false);
  const [section, setSection] = useState<ModalSection>('guide');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setLiveJob(job);
    setKit(job?.preparedKit || null);
    setSection('guide');
    setErrorMsg(null);
  }, [job?.id]);

  // Automatically fetch real job details (fixes Bdjobs app hijack) & recreate CV/cover letter on open
  useEffect(() => {
    if (!job) return;
    let cancelled = false;

    const run = async () => {
      setIsLoadingDetails(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/jobs/${encodeURIComponent(job.id)}/details`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data.job) {
            setLiveJob(data.job);
            onJobUpdated(data.job);
          }
        }
      } catch {
        // Non-fatal; continue to generate kit from cached listing
      } finally {
        if (!cancelled) setIsLoadingDetails(false);
      }

      if (!job.preparedKit && !cancelled) {
        setIsGeneratingKit(true);
        try {
          const pRes = await fetch('/api/applications/personalize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobId: job.id, applicationId }),
          });
          const pData = await pRes.json();
          if (!pRes.ok) throw new Error(pData.error || 'Could not generate CV & cover letter.');
          if (!cancelled) {
            if (pData.kit) setKit(pData.kit);
            if (pData.job) {
              setLiveJob(pData.job);
              onJobUpdated(pData.job);
            }
          }
        } catch (err: any) {
          if (!cancelled) setErrorMsg(err?.message || 'Could not prepare CV & scripts.');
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

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      setErrorMsg('Clipboard blocked — please select and copy manually.');
    }
  };

  const handleRegenerate = async () => {
    setIsGeneratingKit(true);
    setErrorMsg(null);
    try {
      const pRes = await fetch('/api/applications/personalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: liveJob.id, applicationId }),
      });
      const pData = await pRes.json();
      if (!pRes.ok) throw new Error(pData.error || 'Regeneration failed.');
      if (pData.kit) setKit(pData.kit);
      if (pData.job) {
        setLiveJob(pData.job);
        onJobUpdated(pData.job);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not regenerate documents.');
    } finally {
      setIsGeneratingKit(false);
    }
  };

  const handleMarkAppliedClick = async () => {
    setIsMarkingApplied(true);
    try {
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Prepare application for ${liveJob.title}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900 truncate">
              {liveJob.title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              <strong className="font-medium text-slate-900">{liveJob.company}</strong>
              {' · '}
              {liveJob.location}
              {liveJob.deadline ? ` · Deadline: ${liveJob.deadline}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Before You Click — Specific Pre-Click Suggestion */}
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-amber-950">
              Before you click the web link — do these 3 quick steps:
            </div>
            <ol className="space-y-1.5 text-xs text-amber-950/90">
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-950">
                  1
                </span>
                <span>
                  {kit ? (
                    <>
                      Download{' '}
                      <strong className="font-mono text-[11px]">{kit.recommendedCvFilename}</strong>{' '}
                      below so you upload the CV tailored for <strong>{liveJob.company}</strong>.
                    </>
                  ) : (
                    <>Wait a moment while your tailored CV &amp; cover letter are recreated below.</>
                  )}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-950">
                  2
                </span>
                <span>
                  {kit?.actionTip ||
                    (liveJob.applyInstructions
                      ? `Follow this job rule: ${liveJob.applyInstructions.slice(0, 140)}`
                      : `Copy the portal pitch & direct message from the "What to Say & Write" tab below.`)}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200 text-[10px] font-bold text-amber-950">
                  3
                </span>
                <span>
                  Click <strong>{getOpenInBrowserLabel(liveJob.applyUrl)}</strong> below to open the
                  exact web page in your browser{isAndroidBrowser() && isBdjobs ? ' (bypasses the Bdjobs app)' : ''}.
                </span>
              </li>
            </ol>
          </div>

          {/* Exact Job Link Box (Forces Web Browser, Not Mobile App) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Exact Web URL
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy('url', liveJob.applyUrl)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {copiedKey === 'url' ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy Exact URL</span>
                    </>
                  )}
                </button>
                <a
                  href={buildWhatsAppUrl({
                    text: `${liveJob.title} — ${liveJob.company}\nWeb Link: ${liveJob.applyUrl}${
                      kit ? `\nCV to upload: ${kit.recommendedCvFilename}\n\n${kit.actionTip}` : ''
                    }`,
                  })}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>Send to WhatsApp</span>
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
                <strong>Tip:</strong> On Android, the button above forces <strong>Chrome</strong> so
                it won&apos;t open the Bdjobs mobile app. If your phone still switches to the app,
                tap <strong>Copy Exact URL</strong> and paste it into Chrome&apos;s address bar, or
                read the full circular right here under <strong>Full Job Circular</strong>.
              </p>
            )}
          </div>

          {/* Exact File to Upload Box */}
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                <Sparkles className="h-4 w-4 text-blue-700" />
                <span>Upload These Recreated Files for This Job</span>
              </div>
              <button
                type="button"
                disabled={isGeneratingKit}
                onClick={handleRegenerate}
                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isGeneratingKit ? 'animate-spin' : ''}`} />
                <span>{isGeneratingKit ? 'Recreating...' : 'Recreate CV & Letter'}</span>
              </button>
            </div>

            {isGeneratingKit && !kit ? (
              <div className="flex items-center gap-2 py-2 text-xs text-blue-800">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  Reading full job details & recreating your tailored CV, cover letter, and scripts...
                </span>
              </div>
            ) : kit ? (
              <div className="space-y-2">
                <div className="flex flex-col gap-2 rounded-md border border-blue-200 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-blue-700" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        CV File to Upload
                      </div>
                      <div className="truncate font-mono text-xs font-semibold text-slate-900">
                        {kit.recommendedCvFilename}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTailoredPdf({
                        filename: kit.recommendedCvFilename,
                        content: kit.personalizedCvText,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download CV PDF</span>
                  </button>
                </div>

                <div className="flex flex-col gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="h-4 w-4 shrink-0 text-slate-500" />
                    <div className="min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Cover Letter File
                      </div>
                      <div className="truncate font-mono text-xs text-slate-800">
                        {kit.recommendedCoverLetterFilename}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTailoredPdf({
                        filename: kit.recommendedCoverLetterFilename,
                        content: kit.personalizedCoverLetter,
                        docTitle: `Cover Letter — ${liveJob.title} at ${liveJob.company}`,
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Letter PDF</span>
                  </button>
                </div>

                <p className="text-[11px] text-blue-900">
                  <strong>Next move right now:</strong> {kit.actionTip}
                </p>
              </div>
            ) : null}
          </div>

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Section Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'guide', label: 'What to Say & Write' },
                { id: 'circular', label: 'Full Job Circular' },
                { id: 'cv', label: 'Preview CV' },
                { id: 'cover', label: 'Preview Cover Letter' },
              ] as Array<{ id: ModalSection; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  section === t.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Section Content */}
          {section === 'guide' && kit && (
            <div className="space-y-3">
              {/* Moment 1: Portal Box */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    1. On Portal Application (&ldquo;Why should we hire you?&rdquo;)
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
                    <span>{copiedKey === 'portal' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.portalPitch}
                </p>
              </div>

              {/* Moment 2: Direct Email */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Mail className="h-3.5 w-3.5 text-blue-700" />
                    <span>
                      2. Direct Email to HR
                      {liveJob.recruiterEmail ? ` (${liveJob.recruiterEmail})` : ''}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'email',
                          `Subject: ${kit.coldEmailSubject}\n\n${kit.personalizedColdEmail}`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {copiedKey === 'email' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedKey === 'email' ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenEmailComposer({
                          to: liveJob.recruiterEmail || '',
                          subject: kit.coldEmailSubject,
                          body: kit.personalizedColdEmail,
                          jobTitle: liveJob.title,
                          company: liveJob.company,
                          applicationId,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                    >
                      <Mail className="h-3 w-3" />
                      <span>Open in Gmail</span>
                    </button>
                  </div>
                </div>
                <div className="text-[11px] font-medium text-slate-500">
                  Subject: <span className="text-slate-800">{kit.coldEmailSubject}</span>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.personalizedColdEmail}
                </p>
              </div>

              {/* Moment 3: WhatsApp / LinkedIn DM / Phone Call Opener */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
                    <span>3. WhatsApp / LinkedIn DM / Phone Call Script (Right After Applying)</span>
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
                      <span>{copiedKey === 'chat' ? 'Copied' : 'Copy'}</span>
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
                      <span>Send to WhatsApp</span>
                    </a>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.chatOrCallScript}
                </p>
              </div>

              {/* Moment 4: Follow-Up (2 Days Later) */}
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <CalendarClock className="h-3.5 w-3.5 text-amber-700" />
                    <span>4. Follow-Up Message (2 Days Later)</span>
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
                      <span>{copiedKey === 'followup' ? 'Copied' : 'Copy'}</span>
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
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                  {kit.followUpScript}
                </p>
              </div>
            </div>
          )}

          {section === 'circular' && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-xs text-slate-700">
              {isLoadingDetails && (
                <div className="flex items-center gap-2 text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Loading full circular...</span>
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
                  <span className="font-semibold text-slate-900">Company Business: </span>
                  <span>{liveJob.companyBusiness}</span>
                </div>
              )}

              {liveJob.applyInstructions && (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3">
                  <div className="font-semibold text-amber-900">How to Apply</div>
                  <p className="mt-1 whitespace-pre-wrap text-amber-900/90">
                    {liveJob.applyInstructions}
                  </p>
                </div>
              )}

              <div className="border-t border-slate-100 pt-2.5">
                <div className="font-semibold text-slate-900 mb-1">Job Description</div>
                <p className="whitespace-pre-wrap leading-relaxed">
                  {liveJob.description || 'No description returned.'}
                </p>
              </div>

              {liveJob.requirements && (
                <div className="border-t border-slate-100 pt-2.5">
                  <div className="font-semibold text-slate-900 mb-1">Requirements</div>
                  <p className="whitespace-pre-wrap leading-relaxed">{liveJob.requirements}</p>
                </div>
              )}
            </div>
          )}

          {section === 'cv' && kit && (
            <div className="space-y-2">
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('cvtext', kit.personalizedCvText)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedKey === 'cvtext' ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedKey === 'cvtext' ? 'Copied' : 'Copy CV Text'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-[11px] leading-relaxed text-slate-800">
                {kit.personalizedCvText}
              </pre>
            </div>
          )}

          {section === 'cover' && kit && (
            <div className="space-y-2">
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('covertext', kit.personalizedCoverLetter)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedKey === 'covertext' ? (
                    <Check className="h-3 w-3 text-emerald-600" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedKey === 'covertext' ? 'Copied' : 'Copy Cover Letter'}</span>
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800">
                {kit.personalizedCoverLetter}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            <a
              href={getWebOnlyHref(liveJob.applyUrl)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <span>{getOpenInBrowserLabel(liveJob.applyUrl)}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {!alreadyApplied && (
              <button
                type="button"
                disabled={isMarkingApplied || isGeneratingKit}
                onClick={handleMarkAppliedClick}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {isMarkingApplied ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                <span>I Applied — Move to Follow-Up</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

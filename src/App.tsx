import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './lib/firebase';
import {
  buildRecruiterFollowUpDraft,
  sendGmailMessage,
} from './lib/gmail';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfile,
  EvaluatedJob,
  FollowUpChannel,
  NotificationRecord,
  PendingEmailDraft,
  SyncMeta,
} from './types';
import { Sidebar, type NavTab } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OverviewPipelineView } from './components/OverviewPipelineView';
import { JobFeedView } from './components/JobFeedView';
import { SettingsView } from './components/SettingsView';
import { EmailConfirmModal } from './components/EmailConfirmModal';
import { PrepareApplyModal } from './components/PrepareApplyModal';

interface ToastMessage {
  id: string;
  tone: 'success' | 'error';
  text: string;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('jobs');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isApplyingJobId, setIsApplyingJobId] = useState<string | null>(null);

  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [jobs, setJobs] = useState<EvaluatedJob[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [syncMeta, setSyncMeta] = useState<SyncMeta>({
    lastSyncedAt: null,
    liveSourcesQueried: [],
    liveCounts: {},
    totalJobs: 0,
  });

  const [focusedApplicationId, setFocusedApplicationId] = useState<string | null>(null);
  const [preparingTarget, setPreparingTarget] = useState<{
    job: EvaluatedJob;
    applicationId?: string;
    alreadyApplied?: boolean;
  } | null>(null);

  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGmailToken, setHasGmailToken] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [pendingEmail, setPendingEmail] = useState<PendingEmailDraft | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((tone: 'success' | 'error', text: string) => {
    const id = `toast_${Date.now()}`;
    setToast({ id, tone, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Could not load workspace.');
      const data = await res.json();
      setProfile(data.profile);
      setJobs(data.jobs);
      setApplications(data.applications);
      setSyncMeta(data.syncMeta);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to load workspace.');
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setGoogleUser(user);
        setHasGmailToken(Boolean(getAccessToken()));
      },
      (user) => {
        setGoogleUser(user);
        setHasGmailToken(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setHasGmailToken(Boolean(result.accessToken));
      showToast('success', `Gmail connected (${result.user.email}).`);
    } catch (err: any) {
      showToast('error', err?.message || 'Google sign-in failed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setHasGmailToken(false);
    showToast('success', 'Signed out of Google.');
  };

  const logNotificationRecord = async (
    payload: Omit<NotificationRecord, 'id' | 'createdAt'>
  ) => {
    const res = await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.applications) setApplications(data.applications);
    }
  };

  const dispatchDraftWithToken = async (draft: PendingEmailDraft, token: string) => {
    setIsSendingEmail(true);
    try {
      const result = await sendGmailMessage({
        accessToken: token,
        to: draft.recipient,
        subject: draft.subject,
        bodyText: draft.bodyText,
      });

      await logNotificationRecord({
        trigger: draft.trigger,
        recipient: draft.recipient,
        subject: draft.subject,
        bodyPreview: draft.bodyText.slice(0, 180),
        deliveryStatus: 'Sent via Gmail',
        gmailMessageId: result.id,
        applicationId: draft.applicationId,
      });

      setPendingEmail(null);
      showToast('success', `Email sent to ${draft.recipient}.`);
    } catch (err: any) {
      await logNotificationRecord({
        trigger: draft.trigger,
        recipient: draft.recipient,
        subject: draft.subject,
        bodyPreview: draft.bodyText.slice(0, 180),
        deliveryStatus: 'Failed',
        errorMessage: err?.message || 'Gmail send failed',
        applicationId: draft.applicationId,
      });
      showToast('error', err?.message || 'Could not send email via Gmail.');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleConfirmSendEmail = async (editedDraft: PendingEmailDraft) => {
    const token = getAccessToken();
    if (!token) {
      showToast('error', 'Please connect Gmail first.');
      return;
    }
    await dispatchDraftWithToken(editedDraft, token);
  };

  const handleConnectAndSendEmail = async (editedDraft: PendingEmailDraft) => {
    setIsSigningIn(true);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setHasGmailToken(true);
      await dispatchDraftWithToken(editedDraft, result.accessToken);
    } catch (err: any) {
      showToast('error', err?.message || 'Google sign-in failed.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSyncJobs = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch('/api/jobs/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location: 'Dhaka, Bangladesh',
          includeSalesMarketing: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync failed.');

      setJobs(data.jobs);
      setSyncMeta(data.syncMeta);
      if (data.profile) setProfile(data.profile);

      showToast('success', `Refreshed ${data.jobs.length} Bangladesh jobs.`);
    } catch (err: any) {
      showToast('error', err?.message || 'Could not refresh jobs.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleApplySingle = async (jobId: string) => {
    setIsApplyingJobId(jobId);
    try {
      const res = await fetch('/api/applications/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, method: 'Manual', status: 'Applied' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not move job to Follow-Up.');

      setApplications(data.applications);
      setJobs(data.jobs);

      const created: ApplicationRecord | undefined = data.created?.[0];
      if (created) {
        setFocusedApplicationId(created.id);
        setActiveTab('overview');
        const foundContact = Boolean(
          created.recruiterEmail || created.recruiterPhone || created.companyWebsite
        );
        showToast(
          'success',
          foundContact
            ? `Moved "${created.company}" to Follow-Up with company & contact info.`
            : `Moved "${created.company}" to Follow-Up. Use Find HR or Google HR to add recruiter phone/email.`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to mark job as applied.');
    } finally {
      setIsApplyingJobId(null);
    }
  };

  const handleGoToFollowUp = useCallback((applicationId: string) => {
    setFocusedApplicationId(applicationId);
    setActiveTab('overview');
  }, []);

  const handleClearFocus = useCallback(() => {
    setFocusedApplicationId(null);
  }, []);

  const handleImportJob = async (payload: {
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
  }) => {
    const res = await fetch('/api/jobs/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Could not add job.');
      return;
    }
    setJobs(data.jobs);
    setSyncMeta(data.syncMeta);
    showToast('success', `Added "${payload.title}".`);
  };

  const handleUpdateApplication = async (
    id: string,
    patch: Partial<ApplicationRecord>
  ) => {
    const res = await fetch(`/api/applications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Update failed.');
      return;
    }
    setApplications(data.applications);
    setJobs(data.jobs);
    showToast('success', 'Saved.');
  };

  const handleQuickStatusChange = async (
    app: ApplicationRecord,
    newStatus: ApplicationStatus
  ) => {
    if (app.status === newStatus) return;
    await handleUpdateApplication(app.id, { status: newStatus });
  };

  const handleEnrichApplication = async (id: string) => {
    const res = await fetch('/api/applications/enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: id }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Could not fetch company info.');
      return;
    }
    if (data.applications) setApplications(data.applications);
    if (data.jobs) setJobs(data.jobs);
    const foundAny = Boolean(
      data.enriched?.recruiterEmail ||
        data.enriched?.recruiterPhone ||
        data.enriched?.companyWebsite ||
        data.enriched?.companyAddress
    );
    showToast(
      foundAny ? 'success' : 'error',
      foundAny
        ? 'Updated company & recruiter info.'
        : 'No public phone/email found on the job page. Try Find HR or Google HR.'
    );
  };

  const handleLogFollowUp = async (
    id: string,
    channel: FollowUpChannel,
    note: string,
    nextFollowUpDays: number
  ) => {
    const res = await fetch(`/api/applications/${id}/followup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, note, nextFollowUpDays }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Could not log follow-up.');
      return;
    }
    setApplications(data.applications);
    if (data.jobs) setJobs(data.jobs);
    showToast('success', `Logged ${channel} follow-up (+${nextFollowUpDays}d).`);
  };

  const handleSendFollowUpEmail = (app: ApplicationRecord) => {
    const draft = buildRecruiterFollowUpDraft(app, {
      fullName: profile?.fullName || 'Shah Istiak Shanto',
      phone: profile?.phone,
      portfolioUrl: profile?.portfolioUrl,
      linkedinUrl: profile?.linkedinUrl,
    });
    setPendingEmail({
      id: `followup_${Date.now()}`,
      trigger: 'Follow-Up Sent',
      recipient: app.recruiterEmail || '',
      subject: draft.subject,
      bodyText: draft.body,
      applicationId: app.id,
      summaryLines: [`${app.recruiterName || app.company} (${app.jobTitle})`],
      isEditableCompose: true,
    });
  };

  const handleDeleteApplication = async (id: string) => {
    const res = await fetch(`/api/applications/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setApplications(data.applications);
      setJobs(data.jobs);
      showToast('success', 'Removed from Follow-Up.');
    }
  };

  const handleSaveProfile = async (patch: Partial<CandidateProfile>) => {
    const res = await fetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Could not save settings.');
      return;
    }
    setProfile(data.profile);
    setJobs(data.jobs);
    showToast('success', 'Settings saved.');
  };

  const handleUploadResume = async (file: File, mergeSkills: boolean) => {
    const formData = new FormData();
    formData.append('resume', file);
    formData.append('mergeSkills', String(mergeSkills));

    const res = await fetch('/api/resume/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Upload failed.');
      return;
    }
    setProfile(data.profile);
    setJobs(data.jobs);
    showToast('success', `Uploaded ${data.resume.filename}.`);
  };

  const counts = useMemo(() => {
    const followUpsDue = applications.filter((app) => {
      if (!app.nextFollowUpAt || app.followUpCompleted) return false;
      if (app.status === 'Rejected' || app.status === 'Withdrawn' || app.status === 'Offer') {
        return false;
      }
      return new Date(app.nextFollowUpAt).getTime() <= Date.now() + 24 * 3600 * 1000;
    }).length;

    return {
      applications: applications.length,
      followUpsDue,
      totalJobs: jobs.length,
    };
  }, [applications, jobs]);

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading Bangladesh jobs...
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        profile={profile}
        counts={counts}
        googleUser={googleUser}
        hasGmailToken={hasGmailToken}
        isSigningIn={isSigningIn}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          activeTab={activeTab}
          isSyncing={isSyncing}
          onSyncJobs={handleSyncJobs}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          <div className="mx-auto max-w-5xl">
            {activeTab === 'jobs' && (
              <JobFeedView
                jobs={jobs}
                syncMeta={syncMeta}
                isSyncing={isSyncing}
                isApplyingJobId={isApplyingJobId}
                onPrepareJob={(job) =>
                  setPreparingTarget({
                    job,
                    applicationId: job.applicationId,
                    alreadyApplied: job.alreadyApplied,
                  })
                }
                onGoToFollowUp={handleGoToFollowUp}
                onImportJob={handleImportJob}
              />
            )}

            {activeTab === 'overview' && (
              <OverviewPipelineView
                applications={applications}
                isLoading={isLoading}
                focusedApplicationId={focusedApplicationId}
                onClearFocus={handleClearFocus}
                onQuickStatusChange={handleQuickStatusChange}
                onUpdateApplication={handleUpdateApplication}
                onEnrichApplication={handleEnrichApplication}
                onLogFollowUp={handleLogFollowUp}
                onSendFollowUpEmail={handleSendFollowUpEmail}
                onOpenPrepareKit={(app) => {
                  const matched = jobs.find((j) => j.id === app.jobId);
                  const fallbackJob: EvaluatedJob = matched || {
                    id: app.jobId,
                    externalId: app.jobId,
                    title: app.jobTitle,
                    company: app.company,
                    location: app.location,
                    workMode: app.workMode,
                    roleCategory: app.roleCategory,
                    salaryMin: app.salaryMin,
                    salaryMax: app.salaryMax,
                    salaryCurrency: app.salaryCurrency || 'BDT',
                    requiredSkills: app.matchedSkills,
                    description: app.companySummary || '',
                    applyUrl: app.applyUrl,
                    source: (app.source as EvaluatedJob['source']) || 'Imported URL',
                    easyApply: false,
                    postedAt: app.appliedAt,
                    syncedAt: app.updatedAt,
                    recruiterName: app.recruiterName,
                    recruiterEmail: app.recruiterEmail,
                    recruiterPhone: app.recruiterPhone,
                    companyWebsite: app.companyWebsite,
                    companyAddress: app.companyAddress,
                    preparedKit: app.preparedKit,
                    evaluation: {
                      jobId: app.jobId,
                      matchedSkills: app.matchedSkills,
                      missingSkills: [],
                      skillMatchPct: app.skillMatchPct,
                      mustHaveSatisfied: true,
                      salaryFits: true,
                      workModeFits: true,
                      qualifiesForAutoApply: false,
                      reasons: [],
                    },
                    alreadyApplied: true,
                    applicationId: app.id,
                    applicationStatus: app.status,
                  };
                  setPreparingTarget({
                    job: {
                      ...fallbackJob,
                      preparedKit: app.preparedKit || fallbackJob.preparedKit,
                    },
                    applicationId: app.id,
                    alreadyApplied: true,
                  });
                }}
                onDeleteApplication={handleDeleteApplication}
                onNavigateToJobs={() => setActiveTab('jobs')}
              />
            )}

            {activeTab === 'profile' && (
              <SettingsView
                profile={profile}
                googleUser={googleUser}
                hasGmailToken={hasGmailToken}
                isSigningIn={isSigningIn}
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleSignOut={handleGoogleSignOut}
                onSaveProfile={handleSaveProfile}
                onUploadResume={handleUploadResume}
              />
            )}
          </div>
        </main>
      </div>

      <PrepareApplyModal
        job={preparingTarget?.job || null}
        applicationId={preparingTarget?.applicationId}
        alreadyApplied={preparingTarget?.alreadyApplied}
        onClose={() => setPreparingTarget(null)}
        onJobUpdated={(updatedJob) => {
          setJobs((prev) => prev.map((j) => (j.id === updatedJob.id ? updatedJob : j)));
          setPreparingTarget((curr) =>
            curr && curr.job.id === updatedJob.id ? { ...curr, job: updatedJob } : curr
          );
          if (updatedJob.preparedKit) {
            setApplications((prev) =>
              prev.map((a) =>
                a.jobId === updatedJob.id
                  ? {
                      ...a,
                      preparedKit: updatedJob.preparedKit,
                      resumeFilename:
                        updatedJob.preparedKit?.recommendedCvFilename || a.resumeFilename,
                    }
                  : a
              )
            );
          }
        }}
        onMarkApplied={handleApplySingle}
        onOpenEmailComposer={({ to, subject, body, jobTitle, company, applicationId }) => {
          setPendingEmail({
            id: `prep_email_${Date.now()}`,
            trigger: 'Follow-Up Sent',
            recipient: to,
            subject,
            bodyText: body,
            applicationId,
            summaryLines: [`${company} (${jobTitle})`],
            isEditableCompose: true,
          });
        }}
      />

      <EmailConfirmModal
        draft={pendingEmail}
        isSending={isSendingEmail || isSigningIn}
        hasGmailToken={hasGmailToken}
        onConfirmSend={handleConfirmSendEmail}
        onConnectAndSend={handleConnectAndSendEmail}
        onCancel={() => setPendingEmail(null)}
      />

      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border px-4 py-3 text-xs font-medium shadow-md ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-white text-emerald-800'
              : 'border-red-200 bg-white text-red-700'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
          )}
          <span className="flex-1">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Close alert"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import {
  authFetch,
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutGoogle,
} from './lib/firebase';
import {
  buildRecruiterFollowUpDraft,
  fetchUrlAsBase64,
  saveGmailDraft,
  sendGmailMessage,
  type EmailAttachment,
} from './lib/gmail';
import { generateTailoredPdfBase64 } from './lib/pdf';
import type {
  ApplicationRecord,
  ApplicationStatus,
  CandidateProfile,
  CvSource,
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
import { EmailConfirmModal, type DraftFeedback } from './components/EmailConfirmModal';
import { PrepareApplyModal } from './components/PrepareApplyModal';
import { OnboardingView } from './components/OnboardingView';
import { LoginScreen } from './components/LoginScreen';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { MobileBottomNav } from './components/MobileBottomNav';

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
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [hasGmailToken, setHasGmailToken] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [pendingEmail, setPendingEmail] = useState<PendingEmailDraft | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [draftFeedback, setDraftFeedback] = useState<DraftFeedback | null>(null);
  const [previewPdfTarget, setPreviewPdfTarget] = useState<{
    url: string;
    filename: string;
  } | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const autoSyncedRef = useRef(false);

  const showToast = useCallback((tone: 'success' | 'error', text: string) => {
    const id = `toast_${Date.now()}`;
    setToast({ id, tone, text });
    setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 4500);
  }, []);

  const clearPrivateState = useCallback(() => {
    setProfile(null);
    setJobs([]);
    setApplications([]);
    setSyncMeta({
      lastSyncedAt: null,
      liveSourcesQueried: [],
      liveCounts: {},
      totalJobs: 0,
    });
    setFocusedApplicationId(null);
    setPreparingTarget(null);
    setPendingEmail(null);
    setDraftFeedback(null);
    setPreviewPdfTarget(null);
    autoSyncedRef.current = false;
  }, []);

  const loadBootstrap = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await authFetch('/api/bootstrap');
      if (res.status === 401 || res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        clearPrivateState();
        setAuthError(
          errData?.error || 'এই অ্যাকাউন্টের অনুমতি নেই। অনুগ্রহ করে অনুমোদিত অ্যাকাউন্ট দিয়ে সাইন ইন করুন।'
        );
        await logoutGoogle();
        setGoogleUser(null);
        setHasGmailToken(false);
        return;
      }
      if (!res.ok) throw new Error('অ্যাপের তথ্য লোড করা যায়নি।');
      const data = await res.json();
      setAuthError(null);
      setProfile(data.profile);
      setJobs(data.jobs);
      setApplications(data.applications);
      setSyncMeta(data.syncMeta);
    } catch (err: any) {
      showToast('error', err?.message || 'অ্যাপ লোড করতে সমস্যা হয়েছে।');
    } finally {
      setIsLoading(false);
    }
  }, [clearPrivateState, showToast]);

  useEffect(() => {
    const unsubscribe = initAuth((user, hasGmailAccess) => {
      setGoogleUser(user);
      setHasGmailToken(hasGmailAccess);
      setAuthReady(true);
      if (user) {
        loadBootstrap();
      } else {
        clearPrivateState();
        setIsLoading(false);
      }
    });
    return () => unsubscribe();
  }, [clearPrivateState, loadBootstrap]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setHasGmailToken(Boolean(result.accessToken));
      await loadBootstrap();
    } catch (err: any) {
      const msg = err?.message || 'Google সাইন ইন ব্যর্থ হয়েছে।';
      setAuthError(msg);
      showToast('error', msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    clearPrivateState();
    await logoutGoogle();
    setGoogleUser(null);
    setHasGmailToken(false);
    setAuthError(null);
  };

  const logNotificationRecord = async (
    payload: Omit<NotificationRecord, 'id' | 'createdAt'>
  ) => {
    const res = await authFetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.applications) setApplications(data.applications);
    }
  };

  const buildDraftAttachments = async (draft: PendingEmailDraft): Promise<EmailAttachment[]> => {
    const attachments: EmailAttachment[] = [];

    if (draft.attachCv !== false) {
      if (draft.selectedCvSource === 'generated' && draft.generatedCvText && draft.generatedCvFilename) {
        const b64 = generateTailoredPdfBase64({ content: draft.generatedCvText });
        if (b64) {
          attachments.push({
            filename: draft.generatedCvFilename.endsWith('.pdf')
              ? draft.generatedCvFilename
              : `${draft.generatedCvFilename}.pdf`,
            mimeType: 'application/pdf',
            base64Data: b64,
          });
        }
      } else if (draft.portfolioCvUrl && draft.portfolioCvFilename) {
        const b64 = await fetchUrlAsBase64(draft.portfolioCvUrl);
        if (b64) {
          attachments.push({
            filename: draft.portfolioCvFilename.endsWith('.pdf')
              ? draft.portfolioCvFilename
              : `${draft.portfolioCvFilename}.pdf`,
            mimeType: 'application/pdf',
            base64Data: b64,
          });
        }
      }
    }

    if (draft.attachCoverLetter && draft.coverLetterText && draft.coverLetterFilename) {
      const coverB64 = generateTailoredPdfBase64({
        content: draft.coverLetterText,
        docTitle: draft.summaryLines[0] ? `Cover Letter — ${draft.summaryLines[0]}` : 'Cover Letter',
      });
      if (coverB64) {
        attachments.push({
          filename: draft.coverLetterFilename.endsWith('.pdf')
            ? draft.coverLetterFilename
            : `${draft.coverLetterFilename}.pdf`,
          mimeType: 'application/pdf',
          base64Data: coverB64,
        });
      }
    }

    return attachments;
  };

  const saveDraftWithToken = async (draft: PendingEmailDraft, token: string) => {
    setIsSavingDraft(true);
    setDraftFeedback(null);
    try {
      const attachments = await buildDraftAttachments(draft);
      const saved = await saveGmailDraft({
        accessToken: token,
        to: draft.recipient,
        subject: draft.subject,
        bodyText: draft.bodyText,
        attachments,
        signatureProfile: profile
          ? {
              fullName: profile.fullName,
              phone: profile.phone,
              linkedinUrl: profile.linkedinUrl,
              portfolioUrl: profile.portfolioUrl,
            }
          : undefined,
      });

      await logNotificationRecord({
        trigger: draft.trigger,
        recipient: draft.recipient,
        subject: `[Draft] ${draft.subject}`,
        bodyPreview: draft.bodyText.slice(0, 180),
        deliveryStatus: 'Logged Locally',
        applicationId: draft.applicationId,
      });

      const msg =
        attachments.length > 0
          ? `Gmail ড্রাফটে ${attachments.length}টি PDF সহ সেভ হয়েছে (পাঠানো হয়নি)। নিচের বাটনে চাপ দিয়ে Gmail Drafts-এ খুলে এডিট করতে পারবেন।`
          : 'Gmail ড্রাফটে সেভ হয়েছে (পাঠানো হয়নি)। নিচের বাটনে চাপ দিয়ে Gmail Drafts-এ খুলে এডিট করতে পারবেন।';
      setDraftFeedback({ tone: 'success', text: msg, draftId: saved.id });
      showToast('success', 'Gmail ড্রাফটে সেভ হয়েছে (পাঠানো হয়নি)।');
    } catch (err: any) {
      const errMsg = err?.message || 'Gmail ড্রাফট সেভ করা যায়নি।';
      const needsReauth = /অনুমতি|scope|permission|403|সাইন আউট/i.test(errMsg);
      setDraftFeedback({ tone: 'error', text: errMsg, needsReauth });
      showToast('error', errMsg);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const dispatchDraftWithToken = async (draft: PendingEmailDraft, token: string) => {
    setIsSendingEmail(true);
    try {
      const attachments = await buildDraftAttachments(draft);

      const result = await sendGmailMessage({
        accessToken: token,
        to: draft.recipient,
        subject: draft.subject,
        bodyText: draft.bodyText,
        attachments,
        signatureProfile: profile
          ? {
              fullName: profile.fullName,
              phone: profile.phone,
              linkedinUrl: profile.linkedinUrl,
              portfolioUrl: profile.portfolioUrl,
            }
          : undefined,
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
      showToast(
        'success',
        attachments.length > 0
          ? `${draft.recipient} ঠিকানায় ${attachments.length}টি PDF সংযুক্তিসহ ইমেইল পাঠানো হয়েছে।`
          : `${draft.recipient} ঠিকানায় ইমেইল পাঠানো হয়েছে।`
      );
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
      showToast('error', err?.message || 'Gmail দিয়ে ইমেইল পাঠানো যায়নি।');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleSaveGmailDraft = async (editedDraft: PendingEmailDraft) => {
    const token = getAccessToken();
    if (!token) {
      showToast('error', 'আগে Gmail সংযুক্ত করুন।');
      return;
    }
    await saveDraftWithToken(editedDraft, token);
  };

  const handleConnectAndSaveDraft = async (editedDraft: PendingEmailDraft) => {
    setIsSigningIn(true);
    setDraftFeedback(null);
    try {
      const result = await googleSignIn({ forceConsent: false });
      setGoogleUser(result.user);
      setHasGmailToken(true);
      await saveDraftWithToken(editedDraft, result.accessToken);
    } catch (err: any) {
      const msg = err?.message || 'Google সাইন ইন ব্যর্থ হয়েছে।';
      setDraftFeedback({ tone: 'error', text: msg });
      showToast('error', msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleReauthAndSaveDraft = async (editedDraft: PendingEmailDraft) => {
    setIsSigningIn(true);
    setDraftFeedback(null);
    try {
      const result = await googleSignIn({ forceConsent: true });
      setGoogleUser(result.user);
      setHasGmailToken(true);
      await saveDraftWithToken(editedDraft, result.accessToken);
    } catch (err: any) {
      const msg = err?.message || 'Google সাইন ইন ব্যর্থ হয়েছে।';
      setDraftFeedback({ tone: 'error', text: msg });
      showToast('error', msg);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleConfirmSendEmail = async (editedDraft: PendingEmailDraft) => {
    const token = getAccessToken();
    if (!token) {
      showToast('error', 'আগে Gmail সংযুক্ত করুন।');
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
      showToast('error', err?.message || 'Google সাইন ইন ব্যর্থ হয়েছে।');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSaveEmailEdits = async (
    subject: string,
    bodyText: string,
    draft: PendingEmailDraft
  ): Promise<boolean> => {
    if (!draft.jobId && !draft.applicationId) return false;
    try {
      const res = await authFetch('/api/applications/kit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: draft.jobId,
          applicationId: draft.applicationId,
          coldEmailSubject: subject,
          personalizedColdEmail: bodyText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'ইমেইল পরিবর্তন সেভ করা যায়নি।');
        return false;
      }
      if (data.jobs) setJobs(data.jobs);
      if (data.applications) setApplications(data.applications);
      if (data.job) {
        setPreparingTarget((curr) =>
          curr && curr.job.id === data.job.id ? { ...curr, job: data.job } : curr
        );
      }
      setPendingEmail((curr) =>
        curr && curr.id === draft.id ? { ...curr, subject, bodyText } : curr
      );
      showToast('success', 'ইমেইল ড্রাফট সেভ হয়েছে।');
      return true;
    } catch {
      showToast('error', 'ইমেইল পরিবর্তন সেভ করা যায়নি।');
      return false;
    }
  };

  const handleChangeEmailCvSource = async (source: CvSource, draft: PendingEmailDraft) => {
    if (!draft.jobId && !draft.applicationId) return;
    try {
      const res = await authFetch('/api/applications/kit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: draft.jobId,
          applicationId: draft.applicationId,
          selectedCvSource: source,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.jobs) setJobs(data.jobs);
      if (data.applications) setApplications(data.applications);
      setPendingEmail((curr) =>
        curr && curr.id === draft.id ? { ...curr, selectedCvSource: source } : curr
      );
      showToast(
        'success',
        source === 'portfolio'
          ? 'মূল পোর্টফোলিও সিভি নির্বাচিত হয়েছে।'
          : 'তৈরিকৃত (Tailored) সিভি নির্বাচিত হয়েছে।'
      );
    } catch {
      // Non-fatal
    }
  };

  const handleSaveEmailGeneratedCv = async (
    cvText: string,
    draft: PendingEmailDraft
  ): Promise<boolean> => {
    if (!draft.jobId && !draft.applicationId) return false;
    try {
      const res = await authFetch('/api/applications/kit', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jobId: draft.jobId,
          applicationId: draft.applicationId,
          selectedCvSource: 'generated',
          personalizedCvText: cvText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'সিভির পরিবর্তন সেভ করা যায়নি।');
        return false;
      }
      if (data.jobs) setJobs(data.jobs);
      if (data.applications) setApplications(data.applications);
      if (data.job) {
        setPreparingTarget((curr) =>
          curr && curr.job.id === data.job.id ? { ...curr, job: data.job } : curr
        );
      }
      setPendingEmail((curr) =>
        curr && curr.id === draft.id
          ? {
              ...curr,
              selectedCvSource: 'generated',
              generatedCvText: cvText,
            }
          : curr
      );
      showToast('success', 'তৈরিকৃত সিভির পরিবর্তন সেভ হয়েছে।');
      return true;
    } catch {
      showToast('error', 'সিভির পরিবর্তন সেভ করা যায়নি।');
      return false;
    }
  };

  const handleSyncJobs = async () => {
    setIsSyncing(true);
    try {
      const res = await authFetch('/api/jobs/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location: profile?.targetLocation || 'Dhaka, Bangladesh',
          includeSalesMarketing: profile?.includeSalesMarketing ?? true,
        }),
      });
      const rawText = await res.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        throw new Error(`সার্ভার থেকে সঠিক তথ্য আসেনি (HTTP ${res.status})। আবার চেষ্টা করুন।`);
      }
      if (!res.ok) throw new Error(data?.error || 'চাকরি রিফ্রেশ করা যায়নি।');

      setJobs(data.jobs);
      setSyncMeta(data.syncMeta);
      if (data.profile) setProfile(data.profile);

      const added = Number(data.addedCount || 0);
      const skipped = Array.isArray(data.skippedSources) ? data.skippedSources : [];
      const baseMsg =
        added > 0
          ? `${data.jobs.length}টি চাকরি হালনাগাদ হয়েছে (+${added}টি নতুন)।`
          : `${data.jobs.length}টি চাকরি যাচাই ও হালনাগাদ হয়েছে।`;
      const skippedMsg =
        skipped.length > 0
          ? ` (${skipped.join(', ')} সাময়িকভাবে সীমাবদ্ধ থাকায় আগের চাকরিগুলো রাখা হয়েছে।)`
          : '';
      showToast('success', `${baseMsg}${skippedMsg}`);
    } catch (err: any) {
      showToast('error', err?.message || 'চাকরি আনতে সমস্যা হয়েছে।');
    } finally {
      setIsSyncing(false);
    }
  };

  // Auto-refresh once per session if the job feed is older than 6 hours
  useEffect(() => {
    if (!googleUser || !profile || isLoading || isSyncing || autoSyncedRef.current) return;
    const lastMs = syncMeta.lastSyncedAt ? new Date(syncMeta.lastSyncedAt).getTime() : 0;
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    if (true) { // always fetch fresh live jobs on load; server store is ephemeral on Vercel
      autoSyncedRef.current = true;
      void handleSyncJobs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleUser, profile, isLoading, syncMeta.lastSyncedAt]);

  const handleApplySingle = async (jobId: string) => {
    setIsApplyingJobId(jobId);
    try {
      const res = await authFetch('/api/applications/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, method: 'Manual', status: 'Applied' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ফলো-আপে নেওয়া যায়নি।');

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
            ? `"${created.company}" কোম্পানি ও যোগাযোগের তথ্যসহ ফলো-আপে যোগ হয়েছে।`
            : `"${created.company}" ফলো-আপে যোগ হয়েছে। নম্বর/ইমেইল পেতে "এইচআর খুঁজুন" বা "গুগল এইচআর" ব্যবহার করুন।`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'আবেদন হিসেবে সংরক্ষণ করা যায়নি।');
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
    const res = await authFetch('/api/jobs/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'চাকরি যোগ করা যায়নি।');
      return;
    }
    setJobs(data.jobs);
    setSyncMeta(data.syncMeta);
    showToast('success', `"${payload.title}" তালিকায় যোগ হয়েছে।`);
  };

  const handleExtractJob = async (payload: {
    url?: string;
    file?: File | null;
  }): Promise<boolean> => {
    try {
      const formData = new FormData();
      if (payload.url) formData.append('url', payload.url);
      if (payload.file) formData.append('image', payload.file);

      const res = await authFetch('/api/jobs/extract-and-add', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'ছবি বা লিংক থেকে তথ্য বের করা যায়নি।');
        return false;
      }

      if (data.jobs) setJobs(data.jobs);
      if (data.syncMeta) setSyncMeta(data.syncMeta);

      const extracted: EvaluatedJob | null = data.job || null;
      if (extracted) {
        const foundList = Array.isArray(data.extractedFields) && data.extractedFields.length > 0
          ? ` (${data.extractedFields.join(', ')})`
          : '';
        showToast(
          'success',
          `"${extracted.company}" — ${extracted.title} এর তথ্য নেওয়া হয়েছে${foundList}। এখন সিভি বেছে নিন ও পাঠান।`
        );
        setPreparingTarget({
          job: extracted,
          applicationId: extracted.applicationId,
          alreadyApplied: extracted.alreadyApplied,
        });
      }
      return true;
    } catch (err: any) {
      showToast('error', err?.message || 'তথ্য বের করতে সমস্যা হয়েছে।');
      return false;
    }
  };

  const handleUpdateApplication = async (
    id: string,
    patch: Partial<ApplicationRecord>
  ) => {
    const res = await authFetch(`/api/applications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'হালনাগাদ ব্যর্থ হয়েছে।');
      return;
    }
    setApplications(data.applications);
    setJobs(data.jobs);
    showToast('success', 'সেভ হয়েছে।');
  };

  const handleQuickStatusChange = async (
    app: ApplicationRecord,
    newStatus: ApplicationStatus
  ) => {
    if (app.status === newStatus) return;
    await handleUpdateApplication(app.id, { status: newStatus });
  };

  const handleEnrichApplication = async (id: string) => {
    const res = await authFetch('/api/applications/enrich', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId: id }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'কোম্পানির তথ্য আনা যায়নি।');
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
        ? 'কোম্পানি ও রিক্রুটারের তথ্য হালনাগাদ হয়েছে।'
        : 'পাবলিক ফোন/ইমেইল পাওয়া যায়নি। "এইচআর খুঁজুন" বা "গুগল এইচআর" চেষ্টা করুন।'
    );
  };

  const handleLogFollowUp = async (
    id: string,
    channel: FollowUpChannel,
    note: string,
    nextFollowUpDays: number
  ) => {
    const res = await authFetch(`/api/applications/${id}/followup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, note, nextFollowUpDays }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'ফলো-আপ সংরক্ষণ করা যায়নি।');
      return;
    }
    setApplications(data.applications);
    if (data.jobs) setJobs(data.jobs);
    showToast('success', `ফলো-আপ লগ হয়েছে (+${nextFollowUpDays} দিন)।`);
  };

  const handleSendFollowUpEmail = (app: ApplicationRecord) => {
    const draft = buildRecruiterFollowUpDraft(app, {
      fullName: profile?.fullName || googleUser?.displayName || 'Candidate',
      headline: profile?.headline,
      phone: profile?.phone,
      email: profile?.notificationEmail,
      portfolioUrl: profile?.portfolioUrl,
      linkedinUrl: profile?.linkedinUrl,
    });
    setDraftFeedback(null);
    setPendingEmail({
      id: `followup_${Date.now()}`,
      trigger: 'Follow-Up Sent',
      recipient: app.recruiterEmail || '',
      subject: draft.subject,
      bodyText: draft.body,
      applicationId: app.id,
      jobId: app.jobId,
      summaryLines: [`${app.recruiterName || app.company} (${app.jobTitle})`],
      isEditableCompose: true,
      selectedCvSource:
        app.selectedCvSource || app.preparedKit?.selectedCvSource || 'portfolio',
      portfolioCvFilename: profile?.activeResume?.filename,
      portfolioCvUrl: profile?.activeResume?.fileUrl,
      generatedCvFilename: app.preparedKit?.recommendedCvFilename,
      generatedCvText: app.preparedKit?.personalizedCvText || app.personalizedCvText,
      coverLetterFilename: app.preparedKit?.recommendedCoverLetterFilename,
      coverLetterText:
        app.preparedKit?.personalizedCoverLetter || app.personalizedCoverLetter,
      attachCv: true,
      attachCoverLetter: false,
    });
  };

  const handleDeleteApplication = async (id: string) => {
    const res = await authFetch(`/api/applications/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setApplications(data.applications);
      setJobs(data.jobs);
      showToast('success', 'ফলো-আপ তালিকা থেকে সরানো হয়েছে।');
    }
  };

  const handleSaveProfile = async (patch: Partial<CandidateProfile>) => {
    const res = await authFetch('/api/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'সেটিংস সেভ করা যায়নি।');
      return;
    }
    setProfile(data.profile);
    setJobs(data.jobs);
    showToast('success', 'সেটিংস সেভ হয়েছে।');
  };

  const handleUploadResume = async (file: File, mergeSkills: boolean) => {
    const formData = new FormData();
    formData.append('resume', file);
    formData.append('mergeSkills', String(mergeSkills));

    const res = await authFetch('/api/resume/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'আপলোড ব্যর্থ হয়েছে।');
      return;
    }
    setProfile(data.profile);
    setJobs(data.jobs);
    showToast('success', `${data.resume.filename} আপলোড হয়েছে।`);
  };

  const handleUploadCoverLetter = async (file: File) => {
    const formData = new FormData();
    formData.append('template', file);
    formData.append('docType', 'cover');

    const res = await authFetch('/api/template/upload', {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'কভার লেটার আপলোড ব্যর্থ হয়েছে।');
      return;
    }
    setProfile(data.profile);
    showToast('success', `${file.name} কভার লেটার হিসেবে আপলোড হয়েছে।`);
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

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-xs text-slate-500">
        যাচাই করা হচ্ছে...
      </div>
    );
  }

  if (!googleUser) {
    return (
      <LoginScreen
        isSigningIn={isSigningIn}
        errorMsg={authError}
        onSignIn={handleGoogleSignIn}
      />
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        লোড হচ্ছে...
      </div>
    );
  }

  if (!profile.isOwner && profile.onboardingCompleted === false) {
    return (
      <>
        <OnboardingView
          profile={profile}
          userEmail={googleUser.email || profile.notificationEmail || ''}
          onUploadResume={handleUploadResume}
          onUploadCoverLetter={handleUploadCoverLetter}
          onCompleteOnboarding={async (patch) => {
            await handleSaveProfile(patch);
            setActiveTab('jobs');
          }}
          onSignOut={handleGoogleSignOut}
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
              aria-label="বার্তা বন্ধ করুন"
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </>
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
        onPreviewPdf={(url, filename) => setPreviewPdfTarget({ url, filename })}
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

        <main className="flex-1 overflow-y-auto px-3 py-4 pb-24 sm:px-6 sm:py-5 lg:pb-6">
          <div className="mx-auto max-w-5xl">
            {activeTab === 'jobs' && (
              <JobFeedView
                jobs={jobs}
                syncMeta={syncMeta}
                preferredRoleCategories={profile.preferredRoleCategories}
                preferredKeywords={profile.targetQuery}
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
                onExtractJob={handleExtractJob}
                onImportJob={handleImportJob}
              />
            )}

            {activeTab === 'overview' && (
              <OverviewPipelineView
                applications={applications}
                candidateName={profile.fullName}
                candidatePhone={profile.phone}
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
                onUploadCoverLetter={handleUploadCoverLetter}
                onOpenOnboarding={() => handleSaveProfile({ onboardingCompleted: false })}
                onPreviewPdf={(url, filename) => setPreviewPdfTarget({ url, filename })}
              />
            )}
          </div>
        </main>
      </div>

      <PrepareApplyModal
        job={preparingTarget?.job || null}
        applicationId={preparingTarget?.applicationId}
        alreadyApplied={preparingTarget?.alreadyApplied}
        portfolioResume={profile.activeResume}
        profile={profile}
        onClose={() => setPreparingTarget(null)}
        onPreviewPdf={(url, filename) => setPreviewPdfTarget({ url, filename })}
        onJobUpdated={(updatedJob) => {
          setJobs((prev) => prev.map((j) => (j.id === updatedJob.id ? updatedJob : j)));
          setPreparingTarget((curr) =>
            curr && curr.job.id === updatedJob.id ? { ...curr, job: updatedJob } : curr
          );
          if (updatedJob.preparedKit) {
            const chosenSrc = updatedJob.preparedKit.selectedCvSource || 'portfolio';
            const chosenFilename =
              chosenSrc === 'generated'
                ? updatedJob.preparedKit.recommendedCvFilename
                : profile.activeResume?.filename || updatedJob.preparedKit.recommendedCvFilename;
            setApplications((prev) =>
              prev.map((a) =>
                a.jobId === updatedJob.id
                  ? {
                      ...a,
                      preparedKit: updatedJob.preparedKit,
                      selectedCvSource: chosenSrc,
                      resumeFilename: chosenFilename,
                    }
                  : a
              )
            );
          }
        }}
        onMarkApplied={handleApplySingle}
        onOpenEmailComposer={({
          to,
          subject,
          body,
          jobTitle,
          company,
          applicationId,
          jobId,
          selectedCvSource,
          generatedCvFilename,
          generatedCvText,
          coverLetterFilename,
          coverLetterText,
        }) => {
          setDraftFeedback(null);
          setPendingEmail({
            id: `prep_email_${Date.now()}`,
            trigger: 'Follow-Up Sent',
            recipient: to,
            subject,
            bodyText: body,
            applicationId,
            jobId,
            summaryLines: [`${company} (${jobTitle})`],
            isEditableCompose: true,
            selectedCvSource,
            portfolioCvFilename: profile.activeResume?.filename,
            portfolioCvUrl: profile.activeResume?.fileUrl,
            generatedCvFilename,
            generatedCvText,
            coverLetterFilename,
            coverLetterText,
            attachCv: true,
            attachCoverLetter: false,
          });
        }}
      />

      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        followUpsDue={counts.followUpsDue}
        totalJobs={counts.totalJobs}
      />

      <EmailConfirmModal
        draft={pendingEmail}
        isSending={isSendingEmail}
        isSigningIn={isSigningIn}
        isSavingDraft={isSavingDraft}
        hasGmailToken={hasGmailToken}
        draftFeedback={draftFeedback}
        onSaveGmailDraft={handleSaveGmailDraft}
        onConnectAndSaveDraft={handleConnectAndSaveDraft}
        onReauthAndSaveDraft={handleReauthAndSaveDraft}
        onConfirmSend={handleConfirmSendEmail}
        onConnectAndSend={handleConnectAndSendEmail}
        onChangeCvSource={handleChangeEmailCvSource}
        onSaveGeneratedCv={handleSaveEmailGeneratedCv}
        onSaveEmailEdits={handleSaveEmailEdits}
        onPreviewPdf={(url, filename) => setPreviewPdfTarget({ url, filename })}
        onCancel={() => {
          setPendingEmail(null);
          setDraftFeedback(null);
        }}
      />

      <PdfPreviewModal
        target={previewPdfTarget}
        onClose={() => setPreviewPdfTarget(null)}
      />

      {toast && (
        <div
          role="status"
          className={`fixed top-16 left-3 right-3 z-[70] flex items-center gap-2.5 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg sm:top-auto sm:left-auto sm:bottom-5 sm:right-5 sm:max-w-sm ${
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
            aria-label="বার্তা বন্ধ করুন"
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

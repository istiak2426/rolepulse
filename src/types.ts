export type WorkMode = 'Any' | 'Remote' | 'Hybrid' | 'On-site';

export type RoleCategory = 'Tech' | 'Sales & Marketing';

export type ApplicationStatus =
  | 'Saved'
  | 'Applied'
  | 'Screening'
  | 'Interview'
  | 'Offer'
  | 'Rejected'
  | 'Withdrawn';

export type FollowUpChannel =
  | 'Email'
  | 'Phone'
  | 'WhatsApp'
  | 'LinkedIn'
  | 'Portal';

export type DealPriority = 'High' | 'Medium' | 'Low';

export type JobRegion =
  | 'Bangladesh'
  | 'Remote'
  | 'Germany'
  | 'Japan'
  | 'South Korea'
  | 'China';

export type JobSource =
  | 'Bdjobs Live'
  | 'SkillJobs BD'
  | 'Nextjobz BD'
  | 'LinkedIn Feed'
  | 'LinkedIn Global'
  | 'Relocate.me'
  | 'BerlinStartupJobs'
  | 'JapanDev'
  | 'DevKorea'
  | 'Remotive Live'
  | 'RemoteOK Live'
  | 'Jobicy Live'
  | 'Himalayas Live'
  | 'Arbeitnow Live'
  | 'WeWorkRemotely Live'
  | 'Imported URL';

export interface ResumeInfo {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  extractedText: string;
  extractedSkills: string[];
  fileUrl?: string;
}

export interface CvTemplateInfo {
  id: string;
  filename: string;
  mimeType: string;
  uploadedAt: string;
  updatedAt: string;
  templateText: string;
  coverLetterTemplateText: string;
  coverLetterFilename?: string;
}

export interface CandidateProfile {
  fullName: string;
  headline: string;
  phone?: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  targetQuery: string;
  targetLocation: string;
  includeSalesMarketing?: boolean;
  skills: string[];
  mustHaveSkills: string[];
  minSkillMatchPct: number;
  salaryCurrency: 'BDT' | 'USD';
  minSalary: number;
  maxSalary: number | null;
  includeUndisclosedSalary: boolean;
  preferredWorkMode: WorkMode;
  autoApplyAfterSync: boolean;
  maxAutoApplyPerBatch: number;
  followUpCadenceDays?: number;
  coverNoteTemplate: string;
  notificationEmail: string;
  notifyOnSubmit: boolean;
  notifyOnStatusUpdate: boolean;
  enabledSources?: JobSource[];
  preferredRoleCategories?: string[];
  onboardingCompleted?: boolean;
  isOwner?: boolean;
  activeResume: ResumeInfo | null;
  cvTemplate?: CvTemplateInfo | null;
}

export type CvSource = 'portfolio' | 'generated';

export interface PreparedApplicationKit {
  recommendedCvFilename: string;
  recommendedCoverLetterFilename: string;
  personalizedCvText: string;
  personalizedCoverLetter: string;
  personalizedColdEmail: string;
  coldEmailSubject: string;
  portalPitch: string;
  chatOrCallScript: string;
  followUpScript: string;
  actionTip: string;
  generatedAt: string;
  generatedBy: 'gemini' | 'template';
  selectedCvSource?: CvSource;
  editedAt?: string;
}

export interface JobListing {
  id: string;
  externalId: string;
  title: string;
  company: string;
  location: string;
  region?: JobRegion;
  visaSponsorship?: boolean;
  workMode: Exclude<WorkMode, 'Any'>;
  roleCategory?: RoleCategory;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  requiredSkills: string[];
  description: string;
  applyUrl: string;
  source: JobSource;
  easyApply: boolean;
  postedAt: string;
  syncedAt: string;
  recruiterName?: string;
  recruiterEmail?: string;
  recruiterPhone?: string;
  companyWebsite?: string;
  companyAddress?: string;
  companyBusiness?: string;
  companyLinkedinUrl?: string;
  recruiterLinkedinUrl?: string;
  deadline?: string;
  requirements?: string;
  applyInstructions?: string;
  preparedKit?: PreparedApplicationKit;
}

export interface JobEvaluation {
  jobId: string;
  matchedSkills: string[];
  missingSkills: string[];
  skillMatchPct: number;
  mustHaveSatisfied: boolean;
  salaryFits: boolean;
  workModeFits: boolean;
  qualifiesForAutoApply: boolean;
  reasons: string[];
}

export interface EvaluatedJob extends JobListing {
  evaluation: JobEvaluation;
  alreadyApplied: boolean;
  applicationId?: string;
  applicationStatus?: ApplicationStatus;
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  type: 'SYNCED' | 'APPLIED' | 'STATUS_CHANGED' | 'FOLLOW_UP' | 'EMAIL_SENT' | 'NOTE';
  title: string;
  detail: string;
}

export interface ApplicationRecord {
  id: string;
  jobId: string;
  jobTitle: string;
  company: string;
  location: string;
  workMode: Exclude<WorkMode, 'Any'>;
  roleCategory?: RoleCategory;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency?: string;
  applyUrl: string;
  source: string;
  status: ApplicationStatus;
  appliedAt: string;
  updatedAt: string;
  submissionMethod: 'Auto-Applied' | 'Manual';
  resumeFilename: string;
  matchedSkills: string[];
  skillMatchPct: number;
  tailoredCoverNote: string;
  personalizedCvText?: string;
  personalizedCoverLetter?: string;
  personalizedColdEmail?: string;
  personalizedAt?: string;
  preparedKit?: PreparedApplicationKit;
  selectedCvSource?: CvSource;
  nextFollowUpAt: string | null;
  followUpCompleted: boolean;
  followUpCadenceDays?: number;
  followUpCount?: number;
  lastContactedAt?: string;
  lastFollowUpChannel?: FollowUpChannel;
  nextAction?: string;
  priority?: DealPriority;
  followUpLogs?: Array<{
    id: string;
    timestamp: string;
    channel: FollowUpChannel;
    note: string;
  }>;
  recruiterName: string;
  recruiterEmail: string;
  recruiterPhone?: string;
  companyWebsite?: string;
  companyAddress?: string;
  companySummary?: string;
  companyLinkedinUrl?: string;
  recruiterLinkedinUrl?: string;
  notes: string;
  timeline: TimelineEvent[];
}

export interface NotificationRecord {
  id: string;
  createdAt: string;
  trigger: 'Application Submitted' | 'Status Updated' | 'Follow-Up Sent' | 'Test Alert';
  recipient: string;
  subject: string;
  bodyPreview: string;
  deliveryStatus: 'Sent via Gmail' | 'Skipped' | 'Failed' | 'Logged Locally';
  gmailMessageId?: string;
  errorMessage?: string;
  applicationId?: string;
}

export interface PendingEmailDraft {
  id: string;
  trigger: NotificationRecord['trigger'];
  recipient: string;
  subject: string;
  bodyText: string;
  applicationId?: string;
  jobId?: string;
  summaryLines: string[];
  isEditableCompose?: boolean;
  selectedCvSource?: CvSource;
  portfolioCvFilename?: string;
  portfolioCvUrl?: string;
  generatedCvFilename?: string;
  generatedCvText?: string;
  coverLetterFilename?: string;
  coverLetterText?: string;
  attachCv?: boolean;
  attachCoverLetter?: boolean;
}

export interface SyncMeta {
  lastSyncedAt: string | null;
  liveSourcesQueried: string[];
  liveCounts: Record<string, number>;
  totalJobs: number;
}

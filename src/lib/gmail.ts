import type { ApplicationRecord, PendingEmailDraft } from '../types';
import { authFetch } from './firebase';

export interface EmailAttachment {
  filename: string;
  mimeType: string;
  base64Data: string;
}

export interface SignatureProfile {
  fullName: string;
  headline?: string;
  phone?: string;
  email?: string;
  portfolioUrl?: string;
  linkedinUrl?: string;
}

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function encodeBase64Url(input: string): string {
  return utf8ToBase64(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function wrapBase64(b64: string, width = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\r\n');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function fetchUrlAsBase64(url: string): Promise<string> {
  const res = await authFetch(url);
  if (!res.ok) {
    throw new Error(`সিভি ফাইলটি লোড করা যায়নি (HTTP ${res.status})।`);
  }
  const buffer = await res.arrayBuffer();
  return arrayBufferToBase64(buffer);
}

export function buildEmailSignature(profile: SignatureProfile): string {
  const lines: string[] = ['Best regards,', profile.fullName?.trim() || 'Candidate'];
  if (profile.headline?.trim()) {
    lines.push(profile.headline.trim());
  }
  if (profile.phone?.trim()) {
    lines.push(`Phone: ${profile.phone.trim()}`);
  }
  if (profile.email?.trim()) {
    lines.push(`Email: ${profile.email.trim()}`);
  }
  if (profile.portfolioUrl?.trim()) {
    lines.push(`Portfolio: ${profile.portfolioUrl.trim()}`);
  }
  if (profile.linkedinUrl?.trim()) {
    lines.push(`LinkedIn: ${profile.linkedinUrl.trim()}`);
  }
  return lines.join('\n');
}

/**
 * Ensures an email body always ends with the user's configured email signature
 * without duplicating sign-offs or injecting fields the user hasn't set.
 */
export function ensureEmailSignature(body: string, profile: SignatureProfile): string {
  const trimmed = (body || '').trim();
  const fullSig = buildEmailSignature(profile);
  if (!trimmed) return fullSig;

  const hasEmail = !profile.email?.trim() || trimmed.includes(profile.email.trim());
  const hasLinkedin = !profile.linkedinUrl?.trim() || /linkedin\.com/i.test(trimmed);
  const hasPortfolio = !profile.portfolioUrl?.trim() || trimmed.includes(profile.portfolioUrl.trim());
  const hasPhone = !profile.phone?.trim() || trimmed.includes(profile.phone.trim());

  if (hasEmail && hasLinkedin && hasPortfolio && hasPhone) {
    return trimmed;
  }

  // Strip a trailing incomplete sign-off so we replace it cleanly with the complete signature
  const withoutTrailingSignoff = trimmed
    .replace(/\n+(?:Best regards|Warm regards|Regards|Sincerely|Kind regards),[\s\S]{0,220}$/i, '')
    .trim();

  return `${withoutTrailingSignoff}\n\n${fullSig}`;
}

function buildRawMimeMessage(params: {
  to: string;
  subject: string;
  bodyText: string;
  attachments?: EmailAttachment[];
}): string {
  const { to, subject, bodyText, attachments = [] } = params;
  const cleanTo = to.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
    throw new Error('অনুগ্রহ করে সঠিক প্রাপকের ইমেইল ঠিকানা দিন।');
  }

  const encodedSubject = `=?UTF-8?B?${utf8ToBase64(subject.trim())}?=`;
  const encodedBody = wrapBase64(utf8ToBase64(bodyText));

  let rawMime = '';

  if (attachments.length === 0) {
    rawMime = [
      `To: ${cleanTo}`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      encodedBody,
    ].join('\r\n');
  } else {
    const boundary = `rolepulse_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const parts: string[] = [
      `To: ${cleanTo}`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      encodedBody,
    ];

    for (const att of attachments) {
      const safeName = att.filename.replace(/["\r\n]/g, '_');
      parts.push(
        `--${boundary}`,
        `Content-Type: ${att.mimeType}; name="${safeName}"`,
        `Content-Disposition: attachment; filename="${safeName}"`,
        'Content-Transfer-Encoding: base64',
        '',
        wrapBase64(att.base64Data)
      );
    }

    parts.push(`--${boundary}--`, '');
    rawMime = parts.join('\r\n');
  }

  return encodeBase64Url(rawMime);
}

/**
 * Saves an editable draft (with PDF attachments) directly to the user's Gmail Drafts folder.
 * Never sends the email.
 */
export async function saveGmailDraft(params: {
  accessToken: string;
  to: string;
  subject: string;
  bodyText: string;
  attachments?: EmailAttachment[];
}): Promise<{ id: string; messageId?: string }> {
  const raw = buildRawMimeMessage(params);

  const response = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/drafts',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message: { raw } }),
    }
  );

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    const rawMsg = errPayload?.error?.message || '';
    if (response.status === 403 && /scope|permission/i.test(rawMsg)) {
      throw new Error(
        'Gmail ড্রাফট সেভ করার অনুমতি দিতে অনুগ্রহ করে একবার সাইন আউট করে আবার Google দিয়ে সাইন ইন করুন।'
      );
    }
    throw new Error(rawMsg || `Gmail Draft API ত্রুটি (HTTP ${response.status})`);
  }

  const data = await response.json();
  return { id: data?.id || '', messageId: data?.message?.id };
}

/**
 * Builds a Gmail web compose link pre-filled with recipient, subject, and body (never auto-sends).
 */
export function buildGmailWebComposeUrl(params: {
  to: string;
  subject: string;
  bodyText: string;
}): string {
  const q = new URLSearchParams({
    view: 'cm',
    fs: '1',
    to: params.to.trim(),
    su: params.subject.trim(),
    body: params.bodyText.slice(0, 1800),
  });
  return `https://mail.google.com/mail/?${q.toString()}`;
}

export async function sendGmailMessage(params: {
  accessToken: string;
  to: string;
  subject: string;
  bodyText: string;
  attachments?: EmailAttachment[];
}): Promise<{ id: string; threadId?: string }> {
  const raw = buildRawMimeMessage(params);

  const response = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }
  );

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    const message =
      errPayload?.error?.message || `Gmail API ত্রুটি (HTTP ${response.status})`;
    throw new Error(message);
  }

  return response.json();
}

export function formatSalaryRange(
  min: number | null,
  max: number | null,
  currency: string = 'BDT'
): string {
  if (min === null && max === null) return 'Not disclosed';
  const fmt = (val: number) =>
    currency === 'BDT'
      ? `৳${val.toLocaleString('en-US')}`
      : `$${Math.round(val / 1000)}k`;

  if (min !== null && max !== null && min !== max) {
    return `${fmt(min)} – ${fmt(max)}${currency === 'BDT' ? '/mo' : ''}`;
  }
  if (min !== null && max === null) {
    return `${fmt(min)} – Max${currency === 'BDT' ? '/mo' : ''}`;
  }
  return `${fmt((min ?? max) as number)}${currency === 'BDT' ? '/mo' : ''}`;
}

export function buildSubmissionEmailDraft(
  applications: ApplicationRecord[],
  recipient: string
): PendingEmailDraft {
  const isBatch = applications.length > 1;
  const subject = isBatch
    ? `RolePulse: Logged ${applications.length} matching job applications`
    : `RolePulse: Application Tracked — ${applications[0].jobTitle} (${applications[0].company})`;

  const summaryLines = applications.map(
    (app) =>
      `${app.jobTitle} · ${app.company} (${formatSalaryRange(
        app.salaryMin,
        app.salaryMax,
        app.salaryCurrency || 'BDT'
      )} · ${app.skillMatchPct}% skill match)`
  );

  const detailsBlock = applications
    .map(
      (app, idx) =>
        `${idx + 1}. ${app.jobTitle} — ${app.company}\n` +
        `   Source: ${app.source} | Location: ${app.location} (${app.workMode})\n` +
        `   Resume: ${app.resumeFilename}\n` +
        `   Job Posting URL: ${app.applyUrl}`
    )
    .join('\n\n');

  const bodyText =
    `Hello,\n\n` +
    `${
      isBatch
        ? `RolePulse matched and queued ${applications.length} job applications:`
        : `RolePulse prepared your application for "${applications[0].jobTitle}" at ${applications[0].company}:`
    }\n\n${detailsBlock}\n\n— RolePulse`;

  return {
    id: `draft_${Date.now()}`,
    trigger: 'Application Submitted',
    recipient,
    subject,
    bodyText,
    applicationId: applications.length === 1 ? applications[0].id : undefined,
    summaryLines,
  };
}

export function buildStatusUpdateEmailDraft(
  application: ApplicationRecord,
  previousStatus: string,
  recipient: string
): PendingEmailDraft {
  const subject = `RolePulse: Application Status Updated to "${application.status}" — ${application.jobTitle} (${application.company})`;
  const bodyText =
    `Hello,\n\nRole: ${application.jobTitle}\nCompany: ${application.company}\n` +
    `Previous Stage: ${previousStatus}\nCurrent Stage: ${application.status}\n` +
    `Job Link: ${application.applyUrl}\n\n— RolePulse`;

  return {
    id: `draft_${Date.now()}`,
    trigger: 'Status Updated',
    recipient,
    subject,
    bodyText,
    applicationId: application.id,
    summaryLines: [`${application.jobTitle} (${application.company}): ${previousStatus} → ${application.status}`],
  };
}

export function buildRecruiterFollowUpDraft(
  application: ApplicationRecord,
  candidate: SignatureProfile
): { subject: string; body: string } {
  const touchCount = application.followUpCount || 0;
  const recruiterGreeting = application.recruiterName
    ? `Dear ${application.recruiterName},`
    : `Dear ${application.company} Hiring Team,`;

  const skillsStr =
    application.matchedSkills.slice(0, 5).join(', ') ||
    'problem solving, cross-team collaboration, and operational execution';

  const sig = `\n\n${buildEmailSignature(candidate)}`;

  if (touchCount === 0) {
    const customCold = application.personalizedColdEmail || application.preparedKit?.personalizedColdEmail;
    if (customCold) {
      return {
        subject:
          application.preparedKit?.coldEmailSubject ||
          `Application for ${application.jobTitle} — ${candidate.fullName}`,
        body: ensureEmailSignature(customCold, candidate),
      };
    }
    return {
      subject: `Application for ${application.jobTitle} — ${candidate.fullName}`,
      body:
        `${recruiterGreeting}\n\n` +
        `I hope you are doing well. I am writing to apply for the "${application.jobTitle}" position at ${application.company}. My background and strengths align well with ${skillsStr}, and I am eager to contribute to your team.\n\n` +
        `Please find my CV attached for your review.` +
        sig,
    };
  }

  if (touchCount === 1) {
    return {
      subject: `Follow-Up #2: ${application.jobTitle} at ${application.company} — ${candidate.fullName}`,
      body:
        `${recruiterGreeting}\n\n` +
        `I wanted to kindly follow up on my application for the "${application.jobTitle}" role at ${application.company}. I remain very enthusiastic about joining your team and bringing my hands-on background in ${skillsStr}.\n\n` +
        `Please find my CV attached again for convenience, and let me know if we can connect for a brief 10-minute call.` +
        sig,
    };
  }

  return {
    subject: `Checking in (#${touchCount + 1}): ${application.jobTitle} — ${candidate.fullName}`,
    body:
      `${recruiterGreeting}\n\n` +
      `Thank you for your time and consideration. I am checking in regarding the "${application.jobTitle}" opening at ${application.company} to see if there are any updates on your hiring timeline.\n\n` +
      `Happy to provide references or discuss how my experience with ${skillsStr} aligns with your priorities.` +
      sig,
  };
}

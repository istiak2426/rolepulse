import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, ExternalLink, FileText, Loader2, LogOut, Mail, Pencil, Save, Upload } from 'lucide-react';
import type { CandidateProfile } from '../types';
import { buildEmailSignatureLinks } from '../lib/gmail';

interface SettingsViewProps {
  profile: CandidateProfile;
  googleUser: User | null;
  hasGmailToken: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onSaveProfile: (patch: Partial<CandidateProfile>) => Promise<void>;
  onUploadResume: (file: File, mergeSkills: boolean) => Promise<void>;
  onUploadCoverLetter: (file: File) => Promise<void>;
  onOpenOnboarding?: () => void;
  onPreviewPdf: (url: string, filename: string) => void;
}

const ROLE_CATEGORY_CHOICES = [
  { id: 'Tech', label: 'টেক ও সফটওয়্যার' },
  { id: 'Sales & Marketing', label: 'সেলস ও মার্কেটিং' },
  { id: 'Operations', label: 'অপারেশনস ও ম্যানেজমেন্ট' },
  { id: 'Finance & HR', label: 'ফাইন্যান্স ও এইচআর' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  googleUser,
  hasGmailToken,
  isSigningIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onSaveProfile,
  onUploadResume,
  onUploadCoverLetter,
  onOpenOnboarding,
  onPreviewPdf,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [headline, setHeadline] = useState(profile.headline || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolioUrl || '');
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedinUrl || '');
  const [targetLocation, setTargetLocation] = useState(
    profile.targetLocation || 'Dhaka, Bangladesh'
  );
  const [targetQuery, setTargetQuery] = useState(profile.targetQuery || '');
  const [preferredCategories, setPreferredCategories] = useState<string[]>(
    profile.preferredRoleCategories || []
  );
  const [followUpCadenceDays, setFollowUpCadenceDays] = useState(
    profile.followUpCadenceDays ?? 2
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [templateTab, setTemplateTab] = useState<'resume' | 'cover'>('resume');
  const [cvTemplateText, setCvTemplateText] = useState(profile.cvTemplate?.templateText || '');
  const [coverTemplateText, setCoverTemplateText] = useState(
    profile.cvTemplate?.coverLetterTemplateText || ''
  );
  const [isSavingTemplates, setIsSavingTemplates] = useState(false);
  const [templateSavedNotice, setTemplateSavedNotice] = useState(false);

  useEffect(() => {
    setFullName(profile.fullName);
    setHeadline(profile.headline || '');
    setPhone(profile.phone || '');
    setPortfolioUrl(profile.portfolioUrl || '');
    setLinkedinUrl(profile.linkedinUrl || '');
    setTargetLocation(profile.targetLocation || 'Dhaka, Bangladesh');
    setTargetQuery(profile.targetQuery || '');
    setPreferredCategories(profile.preferredRoleCategories || []);
    setFollowUpCadenceDays(profile.followUpCadenceDays ?? 2);
    setCvTemplateText(profile.cvTemplate?.templateText || '');
    setCoverTemplateText(profile.cvTemplate?.coverLetterTemplateText || '');
  }, [profile]);

  const templatesDirty =
    cvTemplateText !== (profile.cvTemplate?.templateText || '') ||
    coverTemplateText !== (profile.cvTemplate?.coverLetterTemplateText || '');

  const handleSaveTemplates = async () => {
    setIsSavingTemplates(true);
    setTemplateSavedNotice(false);
    try {
      await onSaveProfile({
        cvTemplate: {
          id: profile.cvTemplate?.id || `tpl_${Date.now()}`,
          filename:
            profile.cvTemplate?.filename ||
            profile.activeResume?.filename ||
            'cv_template.txt',
          mimeType: profile.cvTemplate?.mimeType || 'text/plain',
          uploadedAt: profile.cvTemplate?.uploadedAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          templateText: cvTemplateText,
          coverLetterTemplateText: coverTemplateText,
          coverLetterFilename: profile.cvTemplate?.coverLetterFilename,
        },
      });
      setTemplateSavedNotice(true);
      setTimeout(() => setTemplateSavedNotice(false), 2500);
    } finally {
      setIsSavingTemplates(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        fullName: fullName.trim() || profile.fullName,
        headline: headline.trim(),
        phone: phone.trim(),
        portfolioUrl: portfolioUrl.trim(),
        linkedinUrl: linkedinUrl.trim(),
        targetLocation: targetLocation.trim(),
        targetQuery: targetQuery.trim(),
        preferredRoleCategories: preferredCategories,
        followUpCadenceDays,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      await onUploadResume(file, true);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCover(true);
    try {
      await onUploadCoverLetter(file);
    } finally {
      setIsUploadingCover(false);
      e.target.value = '';
    }
  };

  const togglePreferredCategory = (catId: string) => {
    setPreferredCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Gmail Connection */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-900">
              <Mail className="h-4 w-4 text-blue-700" />
              <span>Gmail সংযোগ</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              যেকোনো ফলো-আপ কার্ড থেকে <strong>ইমেইল (Gmail)</strong> বাটনে ক্লিক করে সরাসরি
              রিক্রুটারকে ইমেইল পাঠাতে এটি ব্যবহার হয়।
            </p>
          </div>
          {googleUser && hasGmailToken ? (
            <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
              সংযুক্ত আছে
            </span>
          ) : (
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap">
              সংযুক্ত নয়
            </span>
          )}
        </div>

        {googleUser && hasGmailToken ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="text-xs">
              <div className="font-semibold text-slate-900">
                {googleUser.displayName || profile.fullName}
              </div>
              <div className="text-slate-500">{googleUser.email}</div>
            </div>
            <button
              type="button"
              onClick={onGoogleSignOut}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>সাইন আউট</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={isSigningIn}
            className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {isSigningIn ? 'Gmail সংযুক্ত হচ্ছে...' : 'Gmail অ্যাকাউন্ট সংযুক্ত করুন'}
          </button>
        )}
      </div>

      {/* Active Resume / Portfolio CV (Main Priority) */}
      <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-5 space-y-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">
            আপনার মূল পোর্টফোলিও সিভি (সর্বোচ্চ অগ্রাধিকার)
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            যেকোনো চাকরিতে আবেদন বা ইমেইল পাঠানোর আগে আপনার এই মূল সিভিটিই ডিফল্ট হিসেবে নির্বাচন করা
            থাকে। চাইলে প্রতিটি চাকরির জন্য তৈরিকৃত সিভি বেছে নিতে বা এডিট করতে পারবেন।
          </p>
        </div>

        {profile.activeResume && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-white px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 shrink-0 text-blue-700" />
              <span className="truncate font-mono text-xs font-medium text-slate-900">
                {profile.activeResume.filename}
              </span>
            </div>
            {profile.activeResume.fileUrl && (
              <button
                type="button"
                onClick={() =>
                  onPreviewPdf(profile.activeResume!.fileUrl!, profile.activeResume!.filename)
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0 cursor-pointer"
              >
                <span>পিডিএফ খুলুন</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        {profile.isOwner && profile.cvTemplate?.coverLetterFilename ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-white px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-500">
                  মূল কভার লেটার টেমপ্লেট (প্রতিটি চাকরির পদ ও কাজ অনুযায়ী আপডেট হয়)
                </div>
                <div className="truncate font-mono text-xs font-medium text-slate-900">
                  {profile.cvTemplate.coverLetterFilename}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onPreviewPdf(
                  `/api/assets/${encodeURIComponent(profile.cvTemplate!.coverLetterFilename!)}`,
                  profile.cvTemplate!.coverLetterFilename!
                )
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0 cursor-pointer"
            >
              <span>পিডিএফ খুলুন</span>
              <ExternalLink className="h-3 w-3" />
            </button>
          </div>
        ) : profile.cvTemplate?.coverLetterFilename ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-blue-200 bg-white px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-slate-500">
                  আপনার আপলোড করা কভার লেটার
                </div>
                <div className="truncate font-mono text-xs font-medium text-slate-900">
                  {profile.cvTemplate.coverLetterFilename}
                </div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50">
            <Upload className="h-3.5 w-3.5" />
            <span>
              {isUploading
                ? 'আপলোড হচ্ছে...'
                : profile.activeResume
                  ? 'পোর্টফোলিও সিভি পরিবর্তন করুন (PDF / DOCX / TXT)'
                  : 'আপনার সিভি আপলোড করুন (PDF / DOCX / TXT)'}
            </span>
            <input
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              onChange={handleFileChange}
              disabled={isUploading}
              className="hidden"
            />
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50">
            <Upload className="h-3.5 w-3.5" />
            <span>
              {isUploadingCover
                ? 'আপলোড হচ্ছে...'
                : 'কভার লেটার আপলোড করুন (PDF / DOCX / TXT)'}
            </span>
            <input
              type="file"
              accept=".pdf,.txt,.md,.doc,.docx"
              onChange={handleCoverFileChange}
              disabled={isUploadingCover}
              className="hidden"
            />
          </label>
          <button
            type="button"
            onClick={() => setShowTemplateEditor((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>
              {showTemplateEditor ? 'টেমপ্লেট এডিটর বন্ধ করুন' : 'মূল সিভি ও কভার লেটার এডিট করুন'}
            </span>
          </button>
        </div>

        {showTemplateEditor && (
          <div className="rounded-md border border-blue-200 bg-white p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setTemplateTab('resume')}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    templateTab === 'resume'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  মূল সিভি টেমপ্লেট
                </button>
                <button
                  type="button"
                  onClick={() => setTemplateTab('cover')}
                  className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    templateTab === 'cover'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  মূল কভার লেটার টেমপ্লেট
                </button>
              </div>

              <div className="flex items-center gap-2">
                {templateSavedNotice && !templatesDirty && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    সেভ হয়েছে
                  </span>
                )}
                {templatesDirty && (
                  <button
                    type="button"
                    onClick={() => {
                      setCvTemplateText(profile.cvTemplate?.templateText || '');
                      setCoverTemplateText(profile.cvTemplate?.coverLetterTemplateText || '');
                    }}
                    className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                  >
                    রিসেট
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSavingTemplates || !templatesDirty}
                  onClick={handleSaveTemplates}
                  className="inline-flex items-center gap-1 rounded bg-blue-700 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {isSavingTemplates ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  <span>{isSavingTemplates ? 'সেভ হচ্ছে...' : 'টেমপ্লেট সেভ করুন'}</span>
                </button>
              </div>
            </div>

            {templateTab === 'resume' ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-600">
                  প্রতিটি নতুন চাকরির জন্য এই মূল সিভির কাঠামোর ওপর ভিত্তি করেই তৈরিকৃত সিভি আপডেট হবে।
                </p>
                <textarea
                  rows={14}
                  value={cvTemplateText}
                  onChange={(e) => setCvTemplateText(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-slate-50/40 p-3 font-mono text-[11px] leading-relaxed text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-600">
                  প্রতিটি চাকরির জন্য এই মূল কভার লেটারের ওপর ভিত্তি করেই পদ ও কাজ অনুযায়ী আপডেট হবে।
                  প্লেইসহোল্ডার: <code className="font-mono text-[10px]">{'{{jobTitle}}'}</code>,{' '}
                  <code className="font-mono text-[10px]">{'{{company}}'}</code>,{' '}
                  <code className="font-mono text-[10px]">{'{{recruiterNameOrTeam}}'}</code>
                </p>
                <textarea
                  rows={14}
                  value={coverTemplateText}
                  onChange={(e) => setCoverTemplateText(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-slate-50/40 p-3 font-sans text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Contact Info / Email Signature */}
      <form
        onSubmit={handleSave}
        className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              ইমেইল সিগনেচার ও যোগাযোগের তথ্য
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              রিক্রুটার ফলো-আপ ইমেইল ও স্ক্রিপ্টে এই তথ্যগুলো স্বয়ংক্রিয়ভাবে যুক্ত হবে।
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              সেভ হয়েছে
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">পুরো নাম</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">ফোন নম্বর</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+880 1XXX-XXXXXX"
              className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 font-mono text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">লিংকডইন লিংক</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/in/your-profile"
              className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600">
              পদবি / শিরোনাম (সিগনেচারে দেখাবে)
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="যেমন: Software Engineer | Marketing Executive"
              className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">পোর্টফোলিও লিংক</label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-600 mb-1">
            ইমেইল সিগনেচার প্রিভিউ (প্রতিটি ইমেইলের শেষে ক্লিকযোগ্য লিংকসহ যুক্ত হবে)
          </div>
          <div className="text-xs leading-relaxed text-slate-900">
            <div className="font-medium">{fullName.trim() || 'Candidate'}</div>
            {(() => {
              const sigLinks = buildEmailSignatureLinks({
                fullName,
                phone,
                portfolioUrl,
                linkedinUrl,
              });
              if (sigLinks.length === 0) return null;
              return (
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500">
                  {sigLinks.map((item, idx) => (
                    <React.Fragment key={item.label}>
                      {idx > 0 && <span aria-hidden="true">|</span>}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 underline hover:text-blue-900"
                      >
                        {item.label}
                      </a>
                    </React.Fragment>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Preferred Jobs Section */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">পছন্দের চাকরির ধরন ও কিওয়ার্ড</h3>
              <p className="text-[11px] text-slate-500">
                চাকরি পেজে আপনার পছন্দের ক্যাটাগরিগুলো সবার আগে দেখানো হবে।
              </p>
            </div>
            {onOpenOnboarding && !profile.isOwner && (
              <button
                type="button"
                onClick={onOpenOnboarding}
                className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
              >
                সেটআপ উইজার্ড খুলুন
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {ROLE_CATEGORY_CHOICES.map((cat) => {
              const active = preferredCategories.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => togglePreferredCategory(cat.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {active ? '✓ ' : ''}
                  {cat.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">পছন্দের শহর</label>
              <input
                type="text"
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                placeholder="Dhaka, Bangladesh"
                className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">পছন্দের কিওয়ার্ড</label>
              <input
                type="text"
                value={targetQuery}
                onChange={(e) => setTargetQuery(e.target.value)}
                placeholder="যেমন: Software, Sales, HR"
                className="mt-1 w-full min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            ফলো-আপ রিমাইন্ডারের ব্যবধান
          </label>
          <select
            value={followUpCadenceDays}
            onChange={(e) => setFollowUpCadenceDays(Number(e.target.value))}
            className="mt-1 w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded-md border border-slate-200 bg-white px-3 py-2 text-[15px] sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value={1}>প্রতি ১ দিন পর</option>
            <option value={2}>প্রতি ২ দিন পর (প্রস্তাবিত)</option>
            <option value={3}>প্রতি ৩ দিন পর</option>
            <option value={5}>প্রতি ৫ দিন পর</option>
          </select>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto min-h-[46px] sm:min-h-[38px] rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? 'সেভ হচ্ছে...' : 'সেটিংস সেভ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Upload, FileText, Plus, X, Check, ExternalLink, Sparkles } from 'lucide-react';
import type { CandidateProfile, WorkMode } from '../types';
import { WORK_MODE_LABELS_BN } from '../lib/bn';

interface ProfileResumeViewProps {
  profile: CandidateProfile;
  onSaveProfile: (patch: Partial<CandidateProfile>) => Promise<void>;
  onUploadResume: (file: File, mergeSkills: boolean) => Promise<void>;
  onUploadTemplate: (file: File) => Promise<void>;
}

const SALES_MARKETING_SKILLS = [
  'B2B Sales',
  'SaaS Sales',
  'Business Development',
  'Lead Generation',
  'Account Management',
  'Digital Marketing',
  'SEO',
  'Social Media Marketing',
  'CRM',
  'Client Relationship',
  'Stakeholder Communication',
];

export const ProfileResumeView: React.FC<ProfileResumeViewProps> = ({
  profile,
  onSaveProfile,
  onUploadResume,
  onUploadTemplate,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [headline, setHeadline] = useState(profile.headline);
  const [phone, setPhone] = useState(profile.phone || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolioUrl || '');
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedinUrl || '');
  const [githubUrl, setGithubUrl] = useState(profile.githubUrl || '');
  const [includeSalesMarketing, setIncludeSalesMarketing] = useState(
    profile.includeSalesMarketing ?? true
  );
  const [followUpCadenceDays, setFollowUpCadenceDays] = useState(
    profile.followUpCadenceDays ?? 2
  );
  const [skills, setSkills] = useState<string[]>(profile.skills);
  const [mustHaveSkills, setMustHaveSkills] = useState<string[]>(profile.mustHaveSkills);
  const [newSkill, setNewSkill] = useState('');
  const [minSkillMatchPct, setMinSkillMatchPct] = useState(profile.minSkillMatchPct);
  const [salaryCurrency, setSalaryCurrency] = useState<'BDT' | 'USD'>(
    profile.salaryCurrency || 'BDT'
  );
  const [minSalary, setMinSalary] = useState(profile.minSalary);
  const [maxSalary, setMaxSalary] = useState<number>(profile.maxSalary ?? 220000);
  const [noMaxLimit, setNoMaxLimit] = useState<boolean>(profile.maxSalary === null);
  const [includeUndisclosedSalary, setIncludeUndisclosedSalary] = useState(
    profile.includeUndisclosedSalary
  );
  const [preferredWorkMode, setPreferredWorkMode] = useState<WorkMode>(
    profile.preferredWorkMode
  );
  const [autoApplyAfterSync, setAutoApplyAfterSync] = useState(
    profile.autoApplyAfterSync
  );
  const [maxAutoApplyPerBatch, setMaxAutoApplyPerBatch] = useState(
    profile.maxAutoApplyPerBatch
  );
  const [coverNoteTemplate, setCoverNoteTemplate] = useState(profile.coverNoteTemplate);
  const [cvTemplateText, setCvTemplateText] = useState(
    profile.cvTemplate?.templateText || ''
  );
  const [coverLetterTemplateText, setCoverLetterTemplateText] = useState(
    profile.cvTemplate?.coverLetterTemplateText || ''
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingTpl, setIsUploadingTpl] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [mergeExtractedOnUpload, setMergeExtractedOnUpload] = useState(true);

  useEffect(() => {
    setFullName(profile.fullName);
    setHeadline(profile.headline);
    setPhone(profile.phone || '');
    setPortfolioUrl(profile.portfolioUrl || '');
    setLinkedinUrl(profile.linkedinUrl || '');
    setGithubUrl(profile.githubUrl || '');
    setIncludeSalesMarketing(profile.includeSalesMarketing ?? true);
    setFollowUpCadenceDays(profile.followUpCadenceDays ?? 2);
    setSkills(profile.skills);
    setMustHaveSkills(profile.mustHaveSkills);
    setMinSkillMatchPct(profile.minSkillMatchPct);
    setSalaryCurrency(profile.salaryCurrency || 'BDT');
    setMinSalary(profile.minSalary);
    setMaxSalary(profile.maxSalary ?? 220000);
    setNoMaxLimit(profile.maxSalary === null);
    setIncludeUndisclosedSalary(profile.includeUndisclosedSalary);
    setPreferredWorkMode(profile.preferredWorkMode);
    setAutoApplyAfterSync(profile.autoApplyAfterSync);
    setMaxAutoApplyPerBatch(profile.maxAutoApplyPerBatch);
    setCoverNoteTemplate(profile.coverNoteTemplate);
    setCvTemplateText(profile.cvTemplate?.templateText || '');
    setCoverLetterTemplateText(profile.cvTemplate?.coverLetterTemplateText || '');
  }, [profile]);

  const handleAddSkill = () => {
    const clean = newSkill.trim();
    if (!clean) return;
    if (!skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkills((prev) => [...prev, clean]);
    }
    setNewSkill('');
  };

  const handleAddSalesMarketingPreset = () => {
    setIncludeSalesMarketing(true);
    setSkills((prev) => Array.from(new Set([...prev, ...SALES_MARKETING_SKILLS])));
  };

  const handleRemoveSkill = (skill: string) => {
    setSkills((prev) => prev.filter((s) => s !== skill));
    setMustHaveSkills((prev) => prev.filter((s) => s !== skill));
  };

  const toggleMustHave = (skill: string) => {
    setMustHaveSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      await onUploadResume(file, mergeExtractedOnUpload);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleTemplateUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingTpl(true);
    try {
      await onUploadTemplate(file);
    } finally {
      setIsUploadingTpl(false);
      e.target.value = '';
    }
  };

  const handleSyncResumeSkills = () => {
    if (!profile.activeResume?.extractedSkills.length) return;
    const merged = Array.from(
      new Set([...skills, ...profile.activeResume.extractedSkills])
    );
    setSkills(merged);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        fullName: fullName.trim() || profile.fullName,
        headline: headline.trim() || profile.headline,
        phone: phone.trim(),
        portfolioUrl: portfolioUrl.trim(),
        linkedinUrl: linkedinUrl.trim(),
        githubUrl: githubUrl.trim(),
        includeSalesMarketing,
        followUpCadenceDays,
        skills,
        mustHaveSkills,
        minSkillMatchPct,
        salaryCurrency,
        minSalary,
        maxSalary: noMaxLimit ? null : Math.max(minSalary, maxSalary),
        includeUndisclosedSalary,
        preferredWorkMode,
        autoApplyAfterSync,
        maxAutoApplyPerBatch,
        coverNoteTemplate,
        cvTemplate: {
          id: profile.cvTemplate?.id || `tpl_${Date.now()}`,
          filename: profile.cvTemplate?.filename || 'Custom_CV_Template.txt',
          mimeType: profile.cvTemplate?.mimeType || 'text/plain',
          uploadedAt: profile.cvTemplate?.uploadedAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          templateText: cvTemplateText,
          coverLetterTemplateText,
        },
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Resume Upload + CV & Cover Letter Template Upload */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                আপলোডকৃত মূল রিজিউমি (CV)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                আবেদনের যোগ্যতা যাচাই ও AI পার্সোনালাইজেশনের মূল তথ্য এই রিজিউমি থেকে নেওয়া হয়।
              </p>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:border-blue-600 hover:bg-blue-50/40 transition-colors">
              <Upload className="h-6 w-6 text-slate-400" />
              <span className="mt-2 text-xs font-medium text-slate-800">
                {isUploading
                  ? 'রিজিউমি বিশ্লেষণ ও দক্ষতা শনাক্ত হচ্ছে...'
                  : 'PDF, DOCX, TXT বা MD রিজিউমি আপলোড করুন'}
              </span>
              <span className="mt-1 text-[11px] text-slate-500">সর্বোচ্চ ফাইল সাইজ ৫ MB</span>
              <input
                type="file"
                accept=".pdf,.txt,.md,.doc,.docx"
                onChange={handleFileChange}
                disabled={isUploading}
                className="hidden"
              />
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={mergeExtractedOnUpload}
                onChange={(e) => setMergeExtractedOnUpload(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              <span>রিজিউমি থেকে পাওয়া দক্ষতাগুলো স্বয়ংক্রিয়ভাবে ফিল্টারে যোগ করুন</span>
            </label>

            {profile.activeResume && (
              <div className="border-t border-slate-200 pt-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-blue-700" />
                    <span className="truncate text-xs font-semibold text-slate-900">
                      {profile.activeResume.filename}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    {profile.activeResume.fileUrl && (
                      <a
                        href={profile.activeResume.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        <span>ফাইল দেখুন</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {Math.max(1, Math.round(profile.activeResume.sizeBytes / 1024))} KB
                    </span>
                  </div>
                </div>

                <div className="text-xs text-slate-500">
                  শনাক্তকৃত {profile.activeResume.extractedSkills.length}টি দক্ষতা:{' '}
                  <span className="text-slate-700">
                    {profile.activeResume.extractedSkills.slice(0, 14).join(', ')}
                    {profile.activeResume.extractedSkills.length > 14 ? '...' : ''}
                  </span>
                </div>

                {profile.activeResume.extractedSkills.length > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncResumeSkills}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
                  >
                    শনাক্তকৃত দক্ষতাগুলো প্রোফাইলে যুক্ত করুন
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Custom CV & Cover Letter Template Uploader */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-700" />
                  <span>CV ও কভার লেটার টেমপ্লেট</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  আপনার নিজস্ব CV / Cover Letter টেমপ্লেট ফাইল আপলোড করুন। প্রতিটি চাকরির
                  জন্য AI এই টেমপ্লেটের কাঠামো মেনেই ব্যক্তিগতকৃত CV তৈরি করবে।
                </p>
              </div>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-blue-300 bg-blue-50/40 px-4 py-5 text-center hover:border-blue-600 hover:bg-blue-50 transition-colors">
              <Upload className="h-5 w-5 text-blue-700" />
              <span className="mt-2 text-xs font-medium text-slate-800">
                {isUploadingTpl
                  ? 'টেমপ্লেট বিশ্লেষণ হচ্ছে...'
                  : 'আপনার CV টেমপ্লেট আপলোড করুন (PDF, DOCX, TXT, MD)'}
              </span>
              {profile.cvTemplate?.filename && (
                <span className="mt-1 font-mono text-[11px] text-blue-700">
                  সক্রিয় টেমপ্লেট: {profile.cvTemplate.filename}
                </span>
              )}
              <input
                type="file"
                accept=".pdf,.txt,.md,.doc,.docx"
                onChange={handleTemplateUpload}
                disabled={isUploadingTpl}
                className="hidden"
              />
            </label>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                CV টেমপ্লেট কাঠামো (সম্পাদনাযোগ্য)
              </label>
              <textarea
                rows={7}
                value={cvTemplateText}
                onChange={(e) => setCvTemplateText(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                কভার লেটার টেমপ্লেট কাঠামো
              </label>
              <textarea
                rows={5}
                value={coverLetterTemplateText}
                onChange={(e) => setCoverLetterTemplateText(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Skills, Salary Range, Sales & Marketing & Follow-up Rules */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-5 self-start"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">
                ফিল্টারিং, পদবি ও ফলো-আপ শর্তাবলি
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Tech/IT-এর পাশাপাশি Sales & Marketing পদ এবং নিয়মিত ফলো-আপ নির্ধারণ করুন।
              </p>
            </div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                <span>সংরক্ষিত</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                প্রার্থীর পূর্ণ নাম
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                পছন্দের কাজের ধরন
              </label>
              <select
                value={preferredWorkMode}
                onChange={(e) => setPreferredWorkMode(e.target.value as WorkMode)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Any">{WORK_MODE_LABELS_BN.Any}</option>
                <option value="Remote">শুধুমাত্র রিমোট</option>
                <option value="Hybrid">{WORK_MODE_LABELS_BN.Hybrid}</option>
                <option value="On-site">{WORK_MODE_LABELS_BN['On-site']}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                প্রফেশনাল হেডলাইন
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                পোর্টফোলিও ওয়েবসাইট
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://shahistiakshanto.netlify.app/"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">ফোন নম্বর</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+8801748008483"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                LinkedIn প্রোফাইল
              </label>
              <input
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/istiak2426"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Role Track & Frequent Follow-up Cadence */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <label className="flex items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSalesMarketing}
                onChange={(e) => setIncludeSalesMarketing(e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              <div>
                <div className="font-semibold text-slate-900">
                  Sales & Marketing পদও খুঁজুন
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Bdjobs, LinkedIn, Nextjobz ও Remotive থেকে Sales, BD এবং Marketing চাকরি
                  সংগ্রহ করবে।
                </div>
              </div>
            </label>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <label className="block text-xs font-semibold text-slate-900">
                স্বয়ংক্রিয় ফলো-আপ ব্যবধান (নিয়মিত যোগাযোগ)
              </label>
              <select
                value={followUpCadenceDays}
                onChange={(e) => setFollowUpCadenceDays(Number(e.target.value))}
                className="mt-1.5 w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value={1}>প্রতি ১ কর্মদিবস পর (অত্যন্ত সক্রিয়)</option>
                <option value={2}>প্রতি ২ কর্মদিবস পর (প্রস্তাবিত)</option>
                <option value={3}>প্রতি ৩ কর্মদিবস পর</option>
                <option value={5}>প্রতি ৫ কর্মদিবস পর</option>
              </select>
            </div>
          </div>

          {/* Salary Range */}
          <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-medium text-slate-700">
                প্রত্যাশিত বেতন পরিসীমা
              </label>
              <select
                value={salaryCurrency}
                onChange={(e) => {
                  const next = e.target.value as 'BDT' | 'USD';
                  setSalaryCurrency(next);
                  if (next === 'BDT' && minSalary < 20000) {
                    setMinSalary(40000);
                    setNoMaxLimit(true);
                  }
                }}
                className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
              >
                <option value="BDT">BDT (৳ / মাসিক — ঢাকা)</option>
                <option value="USD">USD ($ / বার্ষিক — গ্লোবাল)</option>
              </select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <span className="text-[11px] text-slate-500">
                  সর্বনিম্ন বেতন ({salaryCurrency === 'BDT' ? '৳/মাস' : '$/বছর'})
                </span>
                <input
                  type="number"
                  step={5000}
                  min={0}
                  value={minSalary}
                  onChange={(e) => setMinSalary(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    সর্বোচ্চ লক্ষ্য ({salaryCurrency === 'BDT' ? '৳/মাস' : '$/বছর'})
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noMaxLimit}
                      onChange={(e) => setNoMaxLimit(e.target.checked)}
                      className="h-3 w-3 rounded border-slate-300 text-blue-700"
                    />
                    <span>সীমা নেই (Max)</span>
                  </label>
                </div>
                {noMaxLimit ? (
                  <div className="mt-1 flex h-[38px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-600">
                    সর্বোচ্চ সীমা নেই (40k+ সব বেতন অনুমোদিত)
                  </div>
                ) : (
                  <input
                    type="number"
                    step={5000}
                    min={minSalary}
                    value={maxSalary}
                    onChange={(e) => setMaxSalary(Number(e.target.value))}
                    className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                )}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 pt-1">
              <input
                type="checkbox"
                checked={includeUndisclosedSalary}
                onChange={(e) => setIncludeUndisclosedSalary(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
              />
              <span>বেতন উল্লেখ না থাকা চাকরিগুলোকেও অন্তর্ভুক্ত করুন</span>
            </label>
          </div>

          {/* Skills */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-700">
                দক্ষতা তালিকা ({skills.length}টি)
              </label>
              <button
                type="button"
                onClick={handleAddSalesMarketingPreset}
                className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
              >
                + Sales & Marketing দক্ষতা যুক্ত করুন
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSkill();
                  }
                }}
                placeholder="দক্ষতা যোগ করুন (যেমন: B2B Sales, CRM, Kubernetes, Python)..."
                className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddSkill}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>যোগ করুন</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {skills.map((skill) => {
                const isRequired = mustHaveSkills.includes(skill);
                return (
                  <div
                    key={skill}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                      isRequired
                        ? 'border-blue-600 bg-blue-50 text-blue-800 font-medium'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMustHave(skill)}
                      title="আবশ্যক দক্ষতা হিসেবে টগল করুন"
                      className="cursor-pointer"
                    >
                      {skill}
                      {isRequired ? ' (আবশ্যক)' : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSkill(skill)}
                      aria-label={`${skill} সরান`}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">দক্ষতা মিলের সর্বনিম্ন হার</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {minSkillMatchPct}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={minSkillMatchPct}
                onChange={(e) => setMinSkillMatchPct(Number(e.target.value))}
                className="mt-1.5 w-full accent-blue-700"
              />
            </div>
          </div>

          {/* Automation Behavior */}
          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={autoApplyAfterSync}
                  onChange={(e) => setAutoApplyAfterSync(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                />
                <span>চাকরি সিঙ্ক করার পর যোগ্যগুলোতে স্বয়ংক্রিয়ভাবে প্রস্তুত করুন</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>প্রতি ব্যাচে সর্বোচ্চ</span>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={maxAutoApplyPerBatch}
                  onChange={(e) => setMaxAutoApplyPerBatch(Number(e.target.value))}
                  className="w-16 rounded-md border border-slate-200 px-2 py-1 font-mono text-xs text-slate-900 tabular-nums"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                দ্রুত কভার নোট টেমপ্লেট (fallback)
              </label>
              <textarea
                rows={3}
                value={coverNoteTemplate}
                onChange={(e) => setCoverNoteTemplate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isSaving ? 'সংরক্ষণ হচ্ছে...' : 'শর্তাবলি ও টেমপ্লেট সংরক্ষণ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  FileText,
  Loader2,
  LogOut,
  MapPin,
  Upload,
} from 'lucide-react';
import type { CandidateProfile, WorkMode } from '../types';

interface OnboardingViewProps {
  profile: CandidateProfile;
  userEmail: string;
  onUploadResume: (file: File, mergeSkills: boolean) => Promise<void>;
  onUploadCoverLetter: (file: File) => Promise<void>;
  onCompleteOnboarding: (patch: Partial<CandidateProfile>) => Promise<void>;
  onSignOut: () => void;
}

const ROLE_CATEGORY_OPTIONS = [
  { id: 'Tech', label: 'টেক ও সফটওয়্যার', desc: 'Software, IT Support, Data, Networking' },
  { id: 'Sales & Marketing', label: 'সেলস ও মার্কেটিং', desc: 'Corporate Sales, BD, Digital Marketing' },
  { id: 'Operations', label: 'অপারেশনস ও ম্যানেজমেন্ট', desc: 'Operations, Admin, Supply Chain' },
  { id: 'Finance & HR', label: 'ফাইন্যান্স ও এইচআর', desc: 'Accounts, HR, Recruiting' },
];

const WORK_MODE_OPTIONS: Array<{ value: WorkMode; label: string }> = [
  { value: 'Any', label: 'যেকোনো' },
  { value: 'On-site', label: 'অফিসে' },
  { value: 'Hybrid', label: 'হাইব্রিড' },
  { value: 'Remote', label: 'রিমোট' },
];

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  profile,
  userEmail,
  onUploadResume,
  onUploadCoverLetter,
  onCompleteOnboarding,
  onSignOut,
}) => {
  const [fullName, setFullName] = useState(profile.fullName || '');
  const [headline, setHeadline] = useState(profile.headline || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolioUrl || '');
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedinUrl || '');
  const [targetLocation, setTargetLocation] = useState(
    profile.targetLocation || 'Dhaka, Bangladesh'
  );
  const [targetQuery, setTargetQuery] = useState(profile.targetQuery || '');
  const [preferredWorkMode, setPreferredWorkMode] = useState<WorkMode>(
    profile.preferredWorkMode || 'Any'
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    profile.preferredRoleCategories && profile.preferredRoleCategories.length > 0
      ? profile.preferredRoleCategories
      : ['Tech', 'Sales & Marketing']
  );
  const [coverLetterText, setCoverLetterText] = useState(
    profile.cvTemplate?.coverLetterTemplateText || ''
  );

  const [isUploadingCv, setIsUploadingCv] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleCategory = (catId: string) => {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  };

  const handleCvChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingCv(true);
    try {
      await onUploadResume(file, true);
    } finally {
      setIsUploadingCv(false);
      e.target.value = '';
    }
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleFinish = async (skip = false) => {
    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const patch: Partial<CandidateProfile> = {
        fullName: fullName.trim() || profile.fullName || userEmail.split('@')[0],
        headline: headline.trim(),
        phone: phone.trim(),
        portfolioUrl: portfolioUrl.trim(),
        linkedinUrl: linkedinUrl.trim(),
        targetLocation: targetLocation.trim() || 'Dhaka, Bangladesh',
        targetQuery: targetQuery.trim(),
        preferredWorkMode,
        preferredRoleCategories: selectedCategories,
        includeSalesMarketing:
          selectedCategories.length === 0 || selectedCategories.includes('Sales & Marketing'),
        onboardingCompleted: true,
      };

      if (!skip && coverLetterText.trim()) {
        patch.cvTemplate = {
          id: profile.cvTemplate?.id || `tpl_${Date.now()}`,
          filename:
            profile.cvTemplate?.filename || profile.activeResume?.filename || 'my_cv.txt',
          mimeType: profile.cvTemplate?.mimeType || 'text/plain',
          uploadedAt: profile.cvTemplate?.uploadedAt || nowIso,
          updatedAt: nowIso,
          templateText:
            profile.cvTemplate?.templateText || profile.activeResume?.extractedText || '',
          coverLetterTemplateText: coverLetterText.trim(),
          coverLetterFilename: profile.cvTemplate?.coverLetterFilename,
        };
      }

      await onCompleteOnboarding(patch);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-700 text-white shadow-sm">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-bold text-slate-900">
                RolePulse-এ স্বাগতম
              </h1>
              <p className="text-xs text-slate-500">
                {userEmail} · আপনার নিজের সিভি, কভার লেটার ও পছন্দের চাকরি সেটআপ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>সাইন আউট</span>
          </button>
        </div>

        {/* Step 1: Upload CV */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                ১. আপনার সিভি (CV / Resume) আপলোড করুন
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                আপনার তথ্য শুধু আপনার অ্যাকাউন্টেই সুরক্ষিত থাকবে। সিভি থেকে দক্ষতাগুলো স্বয়ংক্রিয়ভাবে বের করা হবে।
              </p>
            </div>
            {profile.activeResume && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700 shrink-0">
                <CheckCircle2 className="h-3.5 w-3.5" />
                আপলোড হয়েছে
              </span>
            )}
          </div>

          {profile.activeResume ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-emerald-700" />
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs font-medium text-slate-900">
                    {profile.activeResume.filename}
                  </div>
                  <div className="text-[10px] text-slate-600">
                    {profile.activeResume.extractedSkills.length}টি দক্ষতা শনাক্ত হয়েছে
                  </div>
                </div>
              </div>
              <label className="cursor-pointer rounded border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50 shrink-0">
                {isUploadingCv ? 'আপলোড হচ্ছে...' : 'পরিবর্তন করুন'}
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.md"
                  onChange={handleCvChange}
                  disabled={isUploadingCv}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-blue-300 bg-blue-50/40 px-4 py-6 text-center hover:bg-blue-50">
              {isUploadingCv ? (
                <Loader2 className="h-6 w-6 animate-spin text-blue-700" />
              ) : (
                <Upload className="h-6 w-6 text-blue-700" />
              )}
              <span className="mt-2 text-xs font-semibold text-blue-900">
                {isUploadingCv ? 'সিভি বিশ্লেষণ করা হচ্ছে...' : 'পিডিএফ, DOCX বা TXT সিভি বেছে নিন'}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">সর্বোচ্চ ৮ MB</span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md"
                onChange={handleCvChange}
                disabled={isUploadingCv}
                className="hidden"
              />
            </label>
          )}
        </section>

        {/* Step 2: Upload or paste Cover Letter */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                ২. আপনার কভার লেটার (ঐচ্ছিক)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                ফাইল আপলোড করুন অথবা নিচে টেক্সট পেস্ট করুন। প্রতিটি চাকরির জন্য এটি এডিট করে ব্যবহার করতে পারবেন।
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
              {isUploadingCover ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{isUploadingCover ? 'আপলোড হচ্ছে...' : 'ফাইল আপলোড'}</span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md"
                onChange={handleCoverChange}
                disabled={isUploadingCover}
                className="hidden"
              />
            </label>
          </div>

          {profile.cvTemplate?.coverLetterFilename && (
            <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50/50 px-3 py-2 text-xs text-emerald-800">
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-mono">{profile.cvTemplate.coverLetterFilename}</span>
            </div>
          )}

          <textarea
            rows={4}
            value={coverLetterText}
            onChange={(e) => setCoverLetterText(e.target.value)}
            placeholder="আপনার কভার লেটারের মূল বক্তব্য এখানে লিখতে বা পেস্ট করতে পারেন..."
            className="w-full rounded-md border border-slate-200 bg-slate-50/50 p-3 text-xs leading-relaxed text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </section>

        {/* Step 3: Preferred Jobs & Profile */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-xs">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              ৩. আপনার পছন্দের চাকরি ও যোগাযোগের তথ্য
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              আপনার পছন্দের ক্যাটাগরি অনুযায়ী চাকরিগুলো শুরুতে দেখানো হবে।
            </p>
          </div>

          <div>
            <div className="mb-2 text-xs font-medium text-slate-700">পছন্দের চাকরির ধরন</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ROLE_CATEGORY_OPTIONS.map((cat) => {
                const active = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`flex items-start justify-between gap-2 rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900">{cat.label}</div>
                      <div className="text-[10px] text-slate-500">{cat.desc}</div>
                    </div>
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">পুরো নাম</label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="আপনার নাম"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">ফোন নম্বর</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+880 1XXX-XXXXXX"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                <MapPin className="mr-1 inline h-3 w-3" />
                পছন্দের শহর / এলাকা
              </label>
              <input
                type="text"
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                placeholder="Dhaka, Bangladesh"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">কাজের ধরন</label>
              <select
                value={preferredWorkMode}
                onChange={(e) => setPreferredWorkMode(e.target.value as WorkMode)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {WORK_MODE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600">
                পছন্দের পদ বা কিওয়ার্ড (কমা দিয়ে লিখুন)
              </label>
              <input
                type="text"
                value={targetQuery}
                onChange={(e) => setTargetQuery(e.target.value)}
                placeholder="যেমন: Software Engineer, Marketing Executive, Accountant"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">পদবি / শিরোনাম</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="যেমন: Software Engineer"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">পোর্টফোলিও লিংক</label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://your-portfolio.com"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600">LinkedIn লিংক</label>
              <input
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/your-profile"
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleFinish(true)}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer disabled:opacity-50"
          >
            পরে সেটআপ করব, সরাসরি চাকরি দেখুন
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => handleFinish(false)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>শুরু করুন — আমার পছন্দমতো চাকরি দেখান</span>
          </button>
        </div>
      </div>
    </div>
  );
};

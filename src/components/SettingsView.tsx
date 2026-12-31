import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, ExternalLink, FileText, LogOut, Mail, Upload } from 'lucide-react';
import type { CandidateProfile } from '../types';
import { buildEmailSignature } from '../lib/gmail';

interface SettingsViewProps {
  profile: CandidateProfile;
  googleUser: User | null;
  hasGmailToken: boolean;
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onSaveProfile: (patch: Partial<CandidateProfile>) => Promise<void>;
  onUploadResume: (file: File, mergeSkills: boolean) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  googleUser,
  hasGmailToken,
  isSigningIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onSaveProfile,
  onUploadResume,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [headline, setHeadline] = useState(profile.headline || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [portfolioUrl, setPortfolioUrl] = useState(profile.portfolioUrl || '');
  const [linkedinUrl, setLinkedinUrl] = useState(profile.linkedinUrl || '');
  const [followUpCadenceDays, setFollowUpCadenceDays] = useState(
    profile.followUpCadenceDays ?? 2
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    setFullName(profile.fullName);
    setHeadline(profile.headline || '');
    setPhone(profile.phone || '');
    setPortfolioUrl(profile.portfolioUrl || '');
    setLinkedinUrl(profile.linkedinUrl || '');
    setFollowUpCadenceDays(profile.followUpCadenceDays ?? 2);
  }, [profile]);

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
              <a
                href={profile.activeResume.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline shrink-0"
              >
                <span>পিডিএফ খুলুন</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50">
          <Upload className="h-3.5 w-3.5" />
          <span>{isUploading ? 'আপলোড হচ্ছে...' : 'পোর্টফোলিও সিভি পরিবর্তন করুন (PDF / DOCX / TXT)'}</span>
          <input
            type="file"
            accept=".pdf,.txt,.md,.doc,.docx"
            onChange={handleFileChange}
            disabled={isUploading}
            className="hidden"
          />
        </label>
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
            <label className="block text-xs font-medium text-slate-600">লিংকডইন লিংক</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
              placeholder="Enterprise Application Executive | Software Engineer"
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">পোর্টফোলিও লিংক</label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-slate-600 mb-1">
            ইমেইল সিগনেচার প্রিভিউ (প্রতিটি ইমেইলের শেষে যুক্ত হবে)
          </div>
          <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-700">
            {buildEmailSignature({
              fullName,
              headline,
              phone,
              email: profile.notificationEmail,
              portfolioUrl,
              linkedinUrl,
            })}
          </pre>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            ফলো-আপ রিমাইন্ডারের ব্যবধান
          </label>
          <select
            value={followUpCadenceDays}
            onChange={(e) => setFollowUpCadenceDays(Number(e.target.value))}
            className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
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
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? 'সেভ হচ্ছে...' : 'সেটিংস সেভ করুন'}
          </button>
        </div>
      </form>
    </div>
  );
};

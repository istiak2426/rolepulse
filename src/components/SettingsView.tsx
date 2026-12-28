import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, ExternalLink, FileText, LogOut, Mail, Upload } from 'lucide-react';
import type { CandidateProfile } from '../types';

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
              <span>Gmail Connection</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Used when you click <strong>Email (Gmail)</strong> on any recruiter follow-up card.
            </p>
          </div>
          {googleUser && hasGmailToken ? (
            <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
              Connected
            </span>
          ) : (
            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 whitespace-nowrap">
              Not connected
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
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onGoogleSignIn}
            disabled={isSigningIn}
            className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {isSigningIn ? 'Connecting Gmail...' : 'Connect Gmail Account'}
          </button>
        )}
      </div>

      {/* Contact Info / Email Signature */}
      <form onSubmit={handleSave} className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Email Signature & Contact Details
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Automatically added at the bottom of your recruiter follow-up emails.
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+8801748008483"
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">LinkedIn URL</label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">Portfolio URL</label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            Default follow-up reminder interval
          </label>
          <select
            value={followUpCadenceDays}
            onChange={(e) => setFollowUpCadenceDays(Number(e.target.value))}
            className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value={1}>Every 1 day</option>
            <option value={2}>Every 2 days (recommended)</option>
            <option value={3}>Every 3 days</option>
            <option value={5}>Every 5 days</option>
          </select>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Active Resume / CV */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">Your CV / Resume</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Keep your latest CV PDF handy for quick access when applying.
          </p>
        </div>

        {profile.activeResume && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="h-4 w-4 shrink-0 text-blue-700" />
              <span className="truncate text-xs font-medium text-slate-900">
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
                <span>Open PDF</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
          <Upload className="h-3.5 w-3.5" />
          <span>{isUploading ? 'Uploading...' : 'Replace CV (PDF / DOCX / TXT)'}</span>
          <input
            type="file"
            accept=".pdf,.txt,.md,.doc,.docx"
            onChange={handleFileChange}
            disabled={isUploading}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
};

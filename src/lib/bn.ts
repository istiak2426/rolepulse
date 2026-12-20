import type {
  ApplicationStatus,
  DealPriority,
  FollowUpChannel,
  NotificationRecord,
  WorkMode,
} from '../types';

export const STATUS_LABELS_BN: Record<ApplicationStatus, string> = {
  Saved: 'লিড সংরক্ষিত',
  Applied: 'আবেদন করা হয়েছে',
  Screening: 'স্ক্রিনিং',
  Interview: 'ইন্টারভিউ',
  Offer: 'অফার',
  Rejected: 'প্রত্যাখ্যাত',
  Withdrawn: 'প্রত্যাহারকৃত',
};

export const CHANNEL_LABELS_BN: Record<FollowUpChannel, string> = {
  Email: 'Email',
  Phone: 'ফোন কল',
  WhatsApp: 'WhatsApp',
  LinkedIn: 'LinkedIn',
  Portal: 'জব পোর্টাল',
};

export const PRIORITY_LABELS_BN: Record<DealPriority, string> = {
  High: 'উচ্চ অগ্রাধিকার',
  Medium: 'মাঝারি',
  Low: 'সাধারণ',
};

export function formatCleanDomain(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return url;
  }
}

export const WORK_MODE_LABELS_BN: Record<WorkMode, string> = {
  Any: 'যেকোনো ধরন (রিমোট, হাইব্রিড, অফিস)',
  Remote: 'রিমোট',
  Hybrid: 'হাইব্রিড',
  'On-site': 'অফিসে',
};

export const TRIGGER_LABELS_BN: Record<NotificationRecord['trigger'], string> = {
  'Application Submitted': 'আবেদন জমা হয়েছে',
  'Status Updated': 'অবস্থা হালনাগাদ',
  'Follow-Up Sent': 'ফলো-আপ পাঠানো হয়েছে',
  'Test Alert': 'পরীক্ষামূলক বার্তা',
};

export const DELIVERY_LABELS_BN: Record<NotificationRecord['deliveryStatus'], string> = {
  'Sent via Gmail': 'Gmail-এ পাঠানো হয়েছে',
  Skipped: 'বাতিল / এড়ানো হয়েছে',
  Failed: 'ব্যর্থ হয়েছে',
  'Logged Locally': 'স্থানীয়ভাবে সংরক্ষিত',
};

export const METHOD_LABELS_BN: Record<'Auto-Applied' | 'Manual', string> = {
  'Auto-Applied': 'স্বয়ংক্রিয় আবেদন',
  Manual: 'ম্যানুয়াল আবেদন',
};

export const REGION_LABELS_BN: Record<string, string> = {
  Bangladesh: 'বাংলাদেশ',
  Germany: 'Germany',
  Japan: 'Japan',
  'South Korea': 'South Korea',
  China: 'China',
  Remote: 'Global Remote',
};

export const SOURCE_LABELS_BN: Record<string, string> = {
  'Bdjobs Live': 'Bdjobs',
  'SkillJobs BD': 'SkillJobs BD',
  'Nextjobz BD': 'Nextjobz BD',
  'LinkedIn Feed': 'LinkedIn BD',
  'LinkedIn Global': 'LinkedIn Global',
  'Relocate.me': 'Relocate.me',
  BerlinStartupJobs: 'BerlinStartupJobs',
  JapanDev: 'JapanDev',
  DevKorea: 'DevKorea',
  'Remotive Live': 'Remotive',
  'RemoteOK Live': 'RemoteOK',
  'Jobicy Live': 'Jobicy',
  'Himalayas Live': 'Himalayas',
  'Arbeitnow Live': 'Arbeitnow',
  'WeWorkRemotely Live': 'WeWorkRemotely',
  'Imported URL': 'আমদানিকৃত লিংক',
};

export function formatSalaryBn(
  min: number | null,
  max: number | null,
  currency: string = 'BDT'
): string {
  if (!min && !max) return 'উল্লেখ নেই';
  if (currency === 'BDT') {
    const fmtBdt = (n: number) => `৳${n.toLocaleString('en-US')}`;
    if (min && max) return `${fmtBdt(min)}–${fmtBdt(max)}/মাস`;
    if (min) return `${fmtBdt(min)}+/মাস`;
    return `সর্বোচ্চ ${fmtBdt(max!)}/মাস`;
  }
  if (currency === 'EUR') {
    const fmt = (n: number) => (n >= 1000 ? `€${Math.round(n / 1000)}k` : `€${n}`);
    if (min && max) return `${fmt(min)}–${fmt(max)}`;
    if (min) return `${fmt(min)}+`;
    return `সর্বোচ্চ ${fmt(max!)}`;
  }
  if (currency === 'JPY') {
    const fmt = (n: number) =>
      n >= 1_000_000 ? `¥${(n / 1_000_000).toFixed(1)}M` : `¥${n.toLocaleString('en-US')}`;
    if (min && max) return `${fmt(min)}–${fmt(max)}`;
    if (min) return `${fmt(min)}+`;
    return `সর্বোচ্চ ${fmt(max!)}`;
  }
  if (currency === 'KRW') {
    const fmt = (n: number) =>
      n >= 1_000_000 ? `₩${(n / 1_000_000).toFixed(0)}M` : `₩${n.toLocaleString('en-US')}`;
    if (min && max) return `${fmt(min)}–${fmt(max)}`;
    if (min) return `${fmt(min)}+`;
    return `সর্বোচ্চ ${fmt(max!)}`;
  }
  if (currency === 'CNY') {
    const fmt = (n: number) => (n >= 1000 ? `CN¥${Math.round(n / 1000)}k` : `CN¥${n}`);
    if (min && max) return `${fmt(min)}–${fmt(max)}`;
    if (min) return `${fmt(min)}+`;
    return `সর্বোচ্চ ${fmt(max!)}`;
  }
  const fmtUsd = (n: number) => (n >= 1000 ? `$${Math.round(n / 1000)}k` : `$${n}`);
  if (min && max) return `${fmtUsd(min)}–${fmtUsd(max)}`;
  if (min) return `${fmtUsd(min)}+`;
  return `সর্বোচ্চ ${fmtUsd(max!)}`;
}

export function formatDateBn(iso: string): string {
  return new Date(iso).toLocaleDateString('bn-BD', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTimeBn(iso: string): string {
  return new Date(iso).toLocaleString('bn-BD', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

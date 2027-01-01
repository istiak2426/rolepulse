import React from 'react';
import { RefreshCw, Menu } from 'lucide-react';
import type { NavTab } from './Sidebar';

interface TopBarProps {
  activeTab: NavTab;
  isSyncing: boolean;
  onSyncJobs: () => void;
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  jobs: 'বাংলাদেশের চাকরি',
  overview: 'ফলো-আপ ও রিক্রুটার যোগাযোগ',
  profile: 'সেটিংস',
};

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  isSyncing,
  onSyncJobs,
  onOpenMobileMenu,
}) => {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-md sm:h-16 sm:gap-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="মেনু খুলুন"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="truncate font-display text-[15px] font-semibold text-slate-900 sm:text-base">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      <button
        type="button"
        onClick={onSyncJobs}
        disabled={isSyncing}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap cursor-pointer sm:px-3.5"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
        <span className="sm:hidden">{isSyncing ? 'লোড...' : 'রিফ্রেশ'}</span>
        <span className="hidden sm:inline">
          {isSyncing ? 'নতুন চাকরি লোড হচ্ছে...' : 'নতুন চাকরি আনুন'}
        </span>
      </button>
    </header>
  );
};

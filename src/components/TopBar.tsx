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
    <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="মেনু খুলুন"
          className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <h1 className="font-display text-base font-semibold text-slate-900 truncate">
          {TAB_TITLES[activeTab]}
        </h1>
      </div>

      <button
        type="button"
        onClick={onSyncJobs}
        disabled={isSyncing}
        className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
        <span>{isSyncing ? 'নতুন চাকরি লোড হচ্ছে...' : 'নতুন চাকরি আনুন'}</span>
      </button>
    </header>
  );
};

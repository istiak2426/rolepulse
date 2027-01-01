import React from 'react';
import { Briefcase, PhoneCall, Settings } from 'lucide-react';
import type { NavTab } from './Sidebar';

interface MobileBottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  followUpsDue: number;
  totalJobs: number;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  followUpsDue,
  totalJobs,
}) => {
  const items: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    isAlert?: boolean;
  }> = [
    {
      id: 'jobs',
      label: 'চাকরি',
      icon: Briefcase,
      badge: totalJobs > 0 ? String(totalJobs) : undefined,
    },
    {
      id: 'overview',
      label: 'ফলো-আপ',
      icon: PhoneCall,
      badge: followUpsDue > 0 ? String(followUpsDue) : undefined,
      isAlert: followUpsDue > 0,
    },
    {
      id: 'profile',
      label: 'সেটিংস',
      icon: Settings,
    },
  ];

  return (
    <nav
      aria-label="মোবাইল প্রধান নেভিগেশন"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
    >
      <div className="grid grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-blue-700' : 'text-slate-500 active:text-slate-900'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon className={`h-5 w-5 ${isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
                {item.badge && (
                  <span
                    className={`absolute -right-3.5 -top-1.5 min-w-[16px] rounded-full px-1 text-center font-mono text-[9px] font-bold leading-4 tabular-nums ${
                      item.isAlert
                        ? 'bg-amber-500 text-white'
                        : isActive
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </span>
              <span className="leading-none whitespace-nowrap">{item.label}</span>
              {isActive && (
                <span className="absolute top-0 left-1/2 h-0.5 w-10 -translate-x-1/2 rounded-b bg-blue-700" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

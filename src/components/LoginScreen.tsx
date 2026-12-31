import React from 'react';
import { AlertCircle, Lock, Loader2 } from 'lucide-react';

interface LoginScreenProps {
  isSigningIn: boolean;
  errorMsg: string | null;
  onSignIn: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  isSigningIn,
  errorMsg,
  onSignIn,
}) => {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-7 shadow-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
              RolePulse
            </h1>
            <p className="text-xs leading-relaxed text-slate-600">
              ব্যক্তিগত জব ট্র্যাকার ও ফলো-আপ ওয়ার্কস্পেস দেখতে আগে সাইন ইন করুন।
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={isSigningIn}
          onClick={onSignIn}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isSigningIn ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#ffffff"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
          )}
          <span>{isSigningIn ? 'সাইন ইন হচ্ছে...' : 'Google দিয়ে সাইন ইন করুন'}</span>
        </button>
      </div>
    </div>
  );
};

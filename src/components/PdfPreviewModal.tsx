import React, { useEffect, useState } from 'react';
import { AlertCircle, Download, Loader2, X } from 'lucide-react';
import { downloadProtectedFile, fetchProtectedBlobUrl } from '../lib/firebase';

interface PdfPreviewModalProps {
  target: { url: string; filename: string } | null;
  onClose: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({ target, onClose }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) {
      setBlobUrl(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    let activeObjectUrl: string | null = null;
    setIsLoading(true);
    setErrorMsg(null);
    setBlobUrl(null);

    fetchProtectedBlobUrl(target.url)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        activeObjectUrl = url;
        setBlobUrl(url);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setErrorMsg(err?.message || 'পিডিএফ লোড করা যায়নি।');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeObjectUrl) URL.revokeObjectURL(activeObjectUrl);
    };
  }, [target?.url]);

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`পিডিএফ প্রিভিউ: ${target.filename}`}
    >
      <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0 truncate font-mono text-xs font-medium text-slate-800">
            {target.filename}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadProtectedFile(target.url, target.filename)}
              className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>ডাউনলোড</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100">
          {isLoading ? (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
              <span>পিডিএফ লোড হচ্ছে...</span>
            </div>
          ) : errorMsg ? (
            <div className="flex h-full items-center justify-center p-6">
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            </div>
          ) : blobUrl ? (
            <iframe
              src={blobUrl}
              title={target.filename}
              className="h-full w-full border-0"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};

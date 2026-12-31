/**
 * Helper to ensure job links open in a real web browser instead of being
 * hijacked by native mobile apps (e.g., Bdjobs Android App Links via
 * `com.bdjobs.app/.well-known/assetlinks.json`).
 */

export function isAndroidBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

export function isIosBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

export function isAppHijackDomain(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host.includes('bdjobs.com') ||
      host.includes('linkedin.com')
    );
  } catch {
    return false;
  }
}

/**
 * Returns a browser-targeted href:
 * - On Android for domains known to hijack links into native apps (Bdjobs / LinkedIn),
 *   uses a Chrome Intent URI with `S.browser_fallback_url` so Android opens the exact
 *   web URL inside Chrome instead of dropping the user into the app home screen.
 * - On Desktop and iOS, returns the exact HTTPS URL unchanged.
 */
export function getWebOnlyHref(url: string): string {
  const clean = (url || '').trim();
  if (!clean) return clean;
  try {
    const parsed = new URL(clean);
    if (isAndroidBrowser() && isAppHijackDomain(clean)) {
      const withoutScheme = clean.replace(/^https?:\/\//i, '');
      const scheme = parsed.protocol.replace(':', '') || 'https';
      return `intent://${withoutScheme}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(clean)};end`;
    }
    return clean;
  } catch {
    return clean;
  }
}

export function getOpenInBrowserLabel(url: string): string {
  if (isAndroidBrowser() && isAppHijackDomain(url)) {
    return 'Open in Chrome (Web)';
  }
  return 'Open Web Link';
}

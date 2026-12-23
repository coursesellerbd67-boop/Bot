import { useMemo, useState } from 'react';
import { Copy, Check, BookmarkPlus, ShieldCheck, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { JubayrixLogo } from './JubayrixLogo.tsx';

interface BookmarkletViewProps {
  showWidget: boolean;
  onToggleWidget: () => void;
}

export function BookmarkletView({ showWidget, onToggleWidget }: BookmarkletViewProps) {
  const [copiedKey, setCopiedKey] = useState<'loader' | 'inline' | null>(null);

  const appUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return window.location.origin;
  }, []);

  // Option 1: Short hosted <script> loader bookmarklet (no eval, no hidden base64)
  const loaderBookmarklet = useMemo(() => {
    const widgetUrl = `${appUrl}/jubayrix-widget.js`;
    return `javascript:(function(){var s=document.createElement('script');s.src=${JSON.stringify(widgetUrl)}+'?t='+Date.now();document.body.appendChild(s);})();`;
  }, [appUrl]);

  // Option 2: Self-contained inline overlay bookmarklet (zero external network request)
  const inlineBookmarklet = useMemo(() => {
    const safeUrl = JSON.stringify(appUrl);
    return `javascript:(function(){if(document.getElementById('jubayrix-edu-overlay')){document.getElementById('jubayrix-edu-overlay').remove();return;}var box=document.createElement('div');box.id='jubayrix-edu-overlay';box.style.cssText='position:fixed;bottom:24px;right:24px;z-index:2147483647;width:240px;padding:14px;border-radius:16px;background:rgba(6,14,10,0.94);border:1px solid rgba(52,211,153,0.45);box-shadow:0 12px 32px rgba(0,0,0,0.55);color:#edf5f1;font-family:system-ui,sans-serif;font-size:12px;';var h=document.createElement('div');h.style.cssText='display:flex;align-items:center;justify-content:space-between;font-weight:700;margin-bottom:8px;color:#34d399;';h.textContent='JUBAYRIX TRADER';var close=document.createElement('button');close.textContent='×';close.style.cssText='background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;';close.onclick=function(){box.remove();};h.appendChild(close);var p=document.createElement('p');p.style.cssText='margin:0 0 10px;line-height:1.45;color:#cbd5e1;font-size:11px;';p.textContent='Educational overlay only. Does not inspect page data or interact with trading controls.';var a=document.createElement('a');a.href=${safeUrl};a.target='_blank';a.rel='noopener noreferrer';a.textContent='Open Research Console';a.style.cssText='display:block;text-align:center;padding:8px 10px;border-radius:10px;background:#10b981;color:#03100a;font-weight:700;text-decoration:none;';box.appendChild(h);box.appendChild(p);box.appendChild(a);document.body.appendChild(box);})();`;
  }, [appUrl]);

  async function handleCopy(code: string, key: 'loader' | 'inline') {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Fallback ignored
    }
  }

  return (
    <div className="space-y-5">
      <div className="jb-panel rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="shrink-0 rounded-full p-1 jb-widget-glow">
            <JubayrixLogo size={46} />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold jb-text-primary">
              Floating Scanner Widget & Bookmarklet
            </h2>
            <p className="mt-1 text-xs jb-text-secondary leading-relaxed max-w-xl">
              Drag the circular JUBAYRIX icon right inside this app, or save the short bookmarklet code below to open the floating educational overlay on authorized demo chart pages.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleWidget}
          className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#03100a] text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showWidget ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          <span>{showWidget ? 'Hide Floating Widget' : 'Show Floating Widget'}</span>
        </button>
      </div>

      {/* Primary Short Loader Bookmarklet */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="jb-surface rounded-2xl p-6 space-y-4">
          <h3 className="font-display text-base font-semibold jb-text-primary">
            1. Short Hosted Loader Bookmarklet (Recommended)
          </h3>
          <p className="text-xs jb-text-secondary leading-relaxed">
            Just like the short bookmarklet snippets used for floating consoles, this loads our hosted educational widget script directly (<code className="font-mono-num">/jubayrix-widget.js</code>) — cleanly without obfuscated <code className="font-mono-num">atob()</code> or unsafe <code className="font-mono-num">eval()</code>.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={loaderBookmarklet}
              onClick={(e) => e.preventDefault()}
              title="Drag this link to your browser bookmarks bar"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#03100a] text-xs font-bold transition shadow-md cursor-grab active:cursor-grabbing"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>JUBAYRIX Floating Widget</span>
            </a>

            <button
              type="button"
              onClick={() => handleCopy(loaderBookmarklet, 'loader')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl jb-panel text-xs font-medium jb-text-primary hover:border-emerald-400/50 transition cursor-pointer"
            >
              {copiedKey === 'loader' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied Code</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 jb-text-muted" />
                  <span>Copy Short Code</span>
                </>
              )}
            </button>
          </div>

          <pre className="p-3 rounded-xl bg-black/50 border jb-border text-[10.5px] font-mono-num text-emerald-300 overflow-x-auto whitespace-pre-wrap break-all">
            {loaderBookmarklet}
          </pre>

          <div className="pt-2 border-t jb-border space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold jb-text-primary">
                2. Self-Contained Offline Bookmarklet
              </span>
              <button
                type="button"
                onClick={() => handleCopy(inlineBookmarklet, 'inline')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg jb-panel text-[11px] jb-text-primary hover:border-emerald-400/50 transition cursor-pointer"
              >
                {copiedKey === 'inline' ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 jb-text-muted" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] jb-text-muted">
              Use this version if the site’s Content Security Policy blocks external <code className="font-mono-num">&lt;script&gt;</code> tags.
            </p>
          </div>
        </div>

        {/* Bilingual Setup & Safety Guide */}
        <div className="jb-surface rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold jb-text-primary">
              How to Use / কিভাবে ব্যবহার করবেন
            </h3>
          </div>

          <div className="space-y-2.5 text-xs jb-text-secondary leading-relaxed">
            <p>
              <strong className="jb-text-primary">Desktop (Chrome / Edge / Brave):</strong>{' '}
              বুকমার্ক বার দেখাতে <code className="font-mono-num">Ctrl+Shift+B</code> চাপুন। এরপর সবুজ বাটনটি টেনে বুকমার্ক বারে রাখুন, অথবা নতুন বুকমার্ক তৈরি করে URL-এর জায়গায় উপরের কোডটি পেস্ট করুন।
            </p>
            <p>
              <strong className="jb-text-primary">Mobile (Android Chrome):</strong>{' '}
              যেকোনো একটি পেজ বুকমার্ক করে তার <strong>Edit</strong> অপশনে যান। Name-এ লিখুন <strong>JUBAYRIX</strong> এবং URL-এ কপি করা কোডটি পেস্ট করে সেভ করুন। যেকোনো ডেমো পেজে গিয়ে অ্যাড্রেস বারে <code className="font-mono-num">JUBAYRIX</code> লিখে সাজেশন থেকে ক্লিক করলেই ফ্লোটিং আইকন চলে আসবে।
            </p>
            <p>
              <strong className="jb-text-primary">Published URL Note:</strong>{' '}
              শেয়ার/পাবলিশ করার পর <strong>Shared App URL</strong>-এ গিয়ে কোডটি কপি করুন—তাহলে অন্য ডিভাইস থেকেও সহজে লোড হবে। (Private dev preview URL শুধু লগইন থাকা ব্রাউজারে কাজ করে।)
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-start gap-2.5 text-[11px] text-amber-200 leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>
              <strong>Security Warning:</strong> অন্য কারও দেওয়া অজানা <code className="font-mono-num">atob(...)</code> + <code className="font-mono-num">eval(...)</code> বুকমার্কলেট কখনো পেস্ট করবেন না—সেগুলো আপনার ব্রাউজার পেজের সম্পূর্ণ নিয়ন্ত্রণ নিয়ে নিতে পারে। JUBAYRIX শুধুমাত্র শিক্ষামূলক ওভারলে দেখায় এবং কখনো ট্রেড বা বাটন ক্লিক করে না।
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

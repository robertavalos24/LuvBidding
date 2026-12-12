/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw, CheckCircle2, X, Lock } from 'lucide-react';
import { BrandMark } from './BrandMark';

export const DISCLAIMER_VERSION = 'v1';
const KEY = `luvbidder:disclaimer:${DISCLAIMER_VERSION}`;

export function hasAcceptedDisclaimer(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

function acceptedAt(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

export const DisclaimerModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const already = hasAcceptedDisclaimer();
  const [checked, setChecked] = useState(already);

  useEffect(() => {
    if (!already) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [already, onClose]);

  const accept = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* private mode: show again next visit */
    }
    onClose();
  };

  const at = acceptedAt();

  return (
    <div
      className="overlay-in fixed inset-0 z-[60] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={already ? onClose : undefined}
      role="dialog"
      aria-modal="true"
      aria-labelledby="disclaimer-title"
    >
      <div
        className="pop-in relative w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 shrink-0" style={{ background: 'var(--brand-stripe)' }} />
        <div className="glass-header !static px-6 py-5 text-white flex items-center gap-3 shrink-0 after:hidden">
          <BrandMark />
          <div className="flex-1 min-w-0">
            <h2 id="disclaimer-title" className="text-base font-extrabold leading-tight">
              Before you start
            </h2>
            <p className="text-[12px] text-blue-100/90">Please read and acknowledge</p>
          </div>
          {already && (
            <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4 overflow-y-auto text-[13px] text-slate-700 leading-relaxed">
          <Point icon={<ShieldAlert className="w-4 h-4" />} tone="bg-rose-50 text-swa-red" title="Unofficial helper — use at your own risk">
            LUV BIDDER is an unofficial planning tool provided “as is”, with no guarantee of accuracy. It is not
            affiliated with or endorsed by Southwest Airlines. Always confirm line details, hours and pay, and submit
            your bid in the official bidding system.
          </Point>
          <Point icon={<RefreshCw className="w-4 h-4" />} tone="bg-swa-blue-light text-swa-blue" title="Use the latest bid workbook">
            Bid packets can be revised. Upload the newest workbook each time so you never compare outdated lines.
          </Point>
          <Point icon={<Lock className="w-4 h-4" />} tone="bg-emerald-50 text-emerald-700" title="Private by design">
            Your file is read in this browser only. Nothing is uploaded, and no account or sign-in is needed. Proposed
            bids are saved on this device.
          </Point>
          <p className="text-[12px] text-slate-500">
            Proposed bids are what-if scenarios only and do not change any official schedule. The creator of this tool is
            not responsible for missed bids, pay differences or schedule errors.
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 shrink-0">
          {already ? (
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-[12px] text-emerald-700 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                Acknowledged{at ? ` on ${new Date(at).toLocaleDateString()}` : ''}
              </span>
              <button onClick={onClose} className="btn-3d rounded-xl bg-swa-blue text-white px-5 py-2 text-[13px] font-bold">
                Close
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-start gap-2.5 cursor-pointer text-[13px] text-slate-700">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-[#304CB2] cursor-pointer"
                />
                I understand this is an unofficial tool and I will confirm everything in the official bidding system.
              </label>
              <button
                onClick={accept}
                disabled={!checked}
                className="btn-3d w-full rounded-xl bg-swa-yellow text-swa-blue-dark py-2.5 text-[14px] font-extrabold"
              >
                I agree — let’s bid
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Point: React.FC<{ icon: React.ReactNode; tone: string; title: string; children: React.ReactNode }> = ({
  icon,
  tone,
  title,
  children
}) => (
  <div className="flex gap-3">
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>{icon}</div>
    <div>
      <div className="font-bold text-slate-900">{title}</div>
      <p>{children}</p>
    </div>
  </div>
);

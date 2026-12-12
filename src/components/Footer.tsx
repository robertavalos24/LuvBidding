/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

export const Footer: React.FC<{ onShowDisclaimer: () => void }> = ({ onShowDisclaimer }) => (
  <footer className="px-4 pb-8 text-center text-[11px] text-slate-400">
    LUV BIDDER · Unofficial planning tool, not affiliated with Southwest Airlines ·{' '}
    <button onClick={onShowDisclaimer} className="font-semibold text-slate-500 hover:text-swa-blue underline">
      Disclaimer
    </button>
  </footer>
);

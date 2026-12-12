/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

/** LUV BIDDER app icon (same artwork as the favicon and home-screen icon). */
export const BrandMark: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <img
    src="/icon.svg"
    alt=""
    aria-hidden="true"
    className={`${className} rounded-xl shadow-sm ring-1 ring-white/40 shrink-0`}
  />
);

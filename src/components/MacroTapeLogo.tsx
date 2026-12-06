import React from 'react';

interface MacroTapeLogoProps {
  className?: string;
}

export const MacroTapeLogo: React.FC<MacroTapeLogoProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="MacroTape Logo"
  >
    <defs>
      <linearGradient id="mt-hdr-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0b1325" />
        <stop offset="55%" stopColor="#111e3a" />
        <stop offset="100%" stopColor="#091020" />
      </linearGradient>
      <linearGradient id="mt-hdr-rim" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="100%" stopColor="#34d399" />
      </linearGradient>
      <linearGradient id="mt-hdr-m" x1="12" y1="46" x2="52" y2="20" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#38bdf8" />
        <stop offset="50%" stopColor="#2dd4bf" />
        <stop offset="100%" stopColor="#34d399" />
      </linearGradient>
    </defs>
    <rect
      x="2"
      y="2"
      width="60"
      height="60"
      rx="15"
      fill="url(#mt-hdr-bg)"
      stroke="url(#mt-hdr-rim)"
      strokeWidth="2.4"
    />
    <g fill="#64748b" opacity="0.55">
      <rect x="12" y="9" width="4.5" height="2" rx="1" />
      <rect x="20" y="9" width="4.5" height="2" rx="1" />
      <rect x="28" y="9" width="4.5" height="2" rx="1" />
      <rect x="36" y="9" width="4.5" height="2" rx="1" />
      <rect x="44" y="9" width="4.5" height="2" rx="1" />
      <rect x="12" y="53" width="4.5" height="2" rx="1" />
      <rect x="20" y="53" width="4.5" height="2" rx="1" />
      <rect x="28" y="53" width="4.5" height="2" rx="1" />
      <rect x="36" y="53" width="4.5" height="2" rx="1" />
      <rect x="44" y="53" width="4.5" height="2" rx="1" />
    </g>
    <path
      d="M13 45 L23 20 L32 42 L41 21 L51 45"
      stroke="url(#mt-hdr-m)"
      strokeWidth="5.2"
      strokeLinecap="butt"
      strokeLinejoin="miter"
    />
    <circle cx="41" cy="21" r="7.8" fill="#34d399" opacity="0.26" />
    <circle cx="41" cy="21" r="4.4" fill="#34d399" />
  </svg>
);

import React from 'react';

interface AppGlyphProps {
  appId: string;
  name: string;
  accentColor: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_CLASSES: Record<NonNullable<AppGlyphProps['size']>, string> = {
  sm: 'w-9 h-9 rounded-[9px]',
  md: 'w-12 h-12 rounded-[12px]',
  lg: 'w-14 h-14 rounded-[14px]',
  xl: 'w-20 h-20 rounded-[18px]',
};

function renderMark(appId: string, name: string): React.ReactNode {
  switch (appId) {
    case 'powertoys':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="10.5" height="10.5" rx="2.5" fill="#FFFFFF" fillOpacity="0.95" />
          <rect x="17.5" y="4" width="10.5" height="10.5" rx="2.5" fill="#90E0FF" />
          <rect x="4" y="17.5" width="10.5" height="10.5" rx="2.5" fill="#FFD166" />
          <rect x="17.5" y="17.5" width="10.5" height="10.5" rx="2.5" fill="#7CE38B" />
        </svg>
      );
    case 'blender':
      return (
        <svg viewBox="0 0 32 32" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
          <circle cx="17.5" cy="18.5" r="7.5" stroke="#FFFFFF" strokeWidth="3" />
          <circle cx="17.5" cy="18.5" r="3" fill="#BFE3FF" />
          <path d="M5 18.5H10M11 8.5L19 11.5M8.5 25L12 22.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'obs-studio':
      return (
        <svg viewBox="0 0 32 32" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="11" stroke="#FFFFFF" strokeWidth="2.2" strokeOpacity="0.85" />
          <path d="M16 7a5 5 0 0 1 4.2 7.7M23.5 20.5a5 5 0 0 1-8.5 1.8M8.5 20.5a5 5 0 0 1 3.3-8.1" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
        </svg>
      );
    case 'vscodium':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M22.5 5.5L10.5 17L5.5 13.5L3.5 15L8.5 20L3.5 25L5.5 26.5L10.5 23L22.5 26.5L27 24V8L22.5 5.5ZM22.5 21L14.5 16L22.5 11V21Z" fill="#FFFFFF" fillOpacity="0.96" />
        </svg>
      );
    case 'windows-terminal':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M7 11L13.5 16L7 21" stroke="#60CDFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M15.5 21.5H25" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'git':
      return (
        <svg viewBox="0 0 32 32" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
          <path d="M16 5L27 16L16 27L5 16L16 5Z" fill="#FFFFFF" fillOpacity="0.95" />
          <circle cx="16" cy="12" r="2.2" fill="#F05032" />
          <circle cx="16" cy="20.5" r="2.2" fill="#F05032" />
          <circle cx="20.5" cy="16" r="2.2" fill="#F05032" />
          <path d="M16 12V20.5M16 13.5L20.5 16" stroke="#F05032" strokeWidth="2" />
        </svg>
      );
    case '7zip':
      return (
        <svg viewBox="0 0 32 32" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
          <rect x="4" y="6" width="24" height="20" rx="3" fill="#FFFFFF" fillOpacity="0.16" stroke="#FFFFFF" strokeWidth="2.2" />
          <path d="M8.5 11.5H16L11.5 20.5" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M18.5 13H23.5L18.5 20.5H23.5" stroke="#90E0FF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'vlc':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M13 6H19L23.5 22H8.5L13 6Z" fill="#FFFFFF" />
          <path d="M10.5 14H21.5M9.5 18.5H22.5" stroke="#E5710A" strokeWidth="2.6" />
          <rect x="5.5" y="22.5" width="21" height="3.5" rx="1.5" fill="#FFFFFF" fillOpacity="0.92" />
        </svg>
      );
    case 'localsend':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="11" stroke="#FFFFFF" strokeWidth="2.2" strokeOpacity="0.45" />
          <circle cx="16" cy="16" r="7" stroke="#FFFFFF" strokeWidth="2.4" strokeOpacity="0.78" />
          <circle cx="16" cy="16" r="3" fill="#FFFFFF" />
          <path d="M16 5V10M27 16H22" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'keepassxc':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <circle cx="16" cy="11.5" r="5" stroke="#FFFFFF" strokeWidth="2.8" />
          <path d="M16 16.5V26M16 21H20.5M16 24.5H19" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'firefox':
      return (
        <svg viewBox="0 0 32 32" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
          <circle cx="16" cy="16.5" r="9.5" stroke="#FFFFFF" strokeWidth="3.2" />
          <circle cx="16" cy="16.5" r="4" fill="#90E0FF" />
          <path d="M22.5 8.5C20 6.5 17 6 14 7" stroke="#FFD166" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'bitwarden':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M6 6H26V15.5C26 21.8 19.8 25.4 16 27C12.2 25.4 6 21.8 6 15.5V6Z" stroke="#FFFFFF" strokeWidth="2.6" fill="#FFFFFF" fillOpacity="0.16" />
          <path d="M16 6V26.5" stroke="#FFFFFF" strokeWidth="2.4" />
        </svg>
      );
    case 'thunderbird':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <rect x="5" y="9" width="22" height="15" rx="3" stroke="#FFFFFF" strokeWidth="2.4" fill="#FFFFFF" fillOpacity="0.16" />
          <path d="M6.5 10.5L16 17.5L25.5 10.5" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'libreoffice':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M8 5H18L24 11V27H8V5Z" fill="#FFFFFF" fillOpacity="0.95" />
          <path d="M18 5V11H24" fill="#B8F2B0" />
          <path d="M11.5 16H20.5M11.5 20H18" stroke="#18A303" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'sumatrapdf':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M6 8C9 8 12.5 9 16 11C19.5 9 23 8 26 8V23C23 23 19.5 24 16 26C12.5 24 9 23 6 23V8Z" stroke="#FFFFFF" strokeWidth="2.4" strokeLinejoin="round" fill="#FFFFFF" fillOpacity="0.18" />
          <path d="M16 11V26" stroke="#FFFFFF" strokeWidth="2.2" />
        </svg>
      );
    case 'notepadpp':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <rect x="6" y="5" width="20" height="22" rx="3" fill="#FFFFFF" fillOpacity="0.94" />
          <path d="M11 11H21M11 15.5H21M11 20H17" stroke="#5B9A3A" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M19.5 19.5L23.5 15.5" stroke="#30571D" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'godot':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M6 12L9 7L12 10H20L23 7L26 12V21C26 24 21.5 26 16 26C10.5 26 6 24 6 21V12Z" fill="#FFFFFF" fillOpacity="0.95" />
          <circle cx="12" cy="17" r="2.2" fill="#478CBF" />
          <circle cx="20" cy="17" r="2.2" fill="#478CBF" />
          <rect x="14.5" y="19" width="3" height="2.2" rx="0.8" fill="#478CBF" />
        </svg>
      );
    case 'krita':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10.5" fill="#FFFFFF" fillOpacity="0.2" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M9 23L21 9" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M9 23C11 22 14 23 15 20" stroke="#FFD166" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'inkscape':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M16 5L26 15L21 19L23 23L16 27L9 23L11 19L6 15L16 5Z" fill="#FFFFFF" fillOpacity="0.94" />
          <path d="M16 9L21.5 14.5L16 17L10.5 14.5L16 9Z" fill="#2B303A" />
        </svg>
      );
    case 'audacity':
      return (
        <svg viewBox="0 0 32 32" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
          <path d="M5 18C5 11.4 9.9 6.5 16 6.5C22.1 6.5 27 11.4 27 18" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="4" y="16" width="4.5" height="9" rx="2" fill="#FFFFFF" />
          <rect x="23.5" y="16" width="4.5" height="9" rx="2" fill="#FFFFFF" />
          <path d="M11 21L13.5 14L16 23L18.5 12L21 20" stroke="#FFD166" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'handbrake':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <rect x="7" y="11" width="18" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.94" />
          <path d="M11 11L13.5 6H18.5L21 11" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="16" cy="18" r="3.6" fill="#4A6E82" />
        </svg>
      );
    case 'sharex':
      return (
        <svg viewBox="0 0 32 32" className="w-[64%] h-[64%]" fill="none" aria-hidden="true">
          <path d="M6 12V7H11M21 7H26V12M26 20V25H21M11 25H6V20" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="11.5" y="11.5" width="9" height="9" rx="2" fill="#FFFFFF" fillOpacity="0.9" />
        </svg>
      );
    case 'rufus':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <rect x="9" y="12" width="14" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.94" />
          <rect x="12" y="6" width="8" height="6" rx="1.2" fill="#BFE3FF" />
          <path d="M14 17V21M18 17V21" stroke="#0B63A6" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'obsidian-alt-joplin':
      return (
        <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path d="M20 7V19.5C20 22.8 17.5 25 14.2 25C10.9 25 8.5 23 8.5 20C8.5 17.5 10.3 15.8 13 15.8" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M16.5 7H23.5" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    default: {
      const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || '')
        .join('');
      return (
        <span className="font-display font-bold text-white tracking-tight text-sm leading-none select-none">
          {initials || 'ND'}
        </span>
      );
    }
  }
}

export function AppGlyph({ appId, name, accentColor, size = 'md' }: AppGlyphProps) {
  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_1px_2px_rgba(15,23,42,0.12)]`}
      style={{
        background: `linear-gradient(155deg, ${accentColor}, ${accentColor}DD)`,
      }}
      aria-hidden="true"
    >
      {renderMark(appId, name)}
    </div>
  );
}

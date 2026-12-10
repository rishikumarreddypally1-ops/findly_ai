interface BrandLogoProps {
  compact?: boolean;
  showTagline?: boolean;
  className?: string;
}

export const BRAND_NAME = 'FINDLY AI';
export const BRAND_TAGLINE = 'Lost it? Let AI find it.';
export const BRAND_ASSET_INSTRUCTIONS_PATH = 'public/brand/findly-logo.png';

/**
 * Displays the approved FINDLY AI logo asset when placed inside `public/brand/`.
 * Falls back cleanly to a text-only placeholder without inventing any replacement graphic.
 */
export function BrandLogo({
  compact = false,
  showTagline = true,
  className = '',
}: BrandLogoProps) {
  const resolvedAsset = compact
    ? (__BRAND_ICON_PATH__ ?? __BRAND_LOGO_PATH__)
    : __BRAND_LOGO_PATH__;

  if (resolvedAsset) {
    return (
      <div className={`inline-flex items-center gap-3 ${className}`}>
        <img
          src={resolvedAsset}
          alt={`${BRAND_NAME} — ${BRAND_TAGLINE}`}
          className={compact ? 'h-9 w-auto object-contain' : 'h-11 w-auto object-contain'}
        />
      </div>
    );
  }

  return (
    <div className={`inline-flex flex-col ${className}`}>
      <div className="inline-flex items-baseline gap-1.5 leading-none">
        <span
          className={`font-bold tracking-tight text-white ${
            compact ? 'text-lg' : 'text-xl'
          }`}
        >
          FINDLY
        </span>
        <span
          className={`font-bold tracking-tight bg-gradient-to-r from-indigo-400 to-electric-400 bg-clip-text text-transparent ${
            compact ? 'text-lg' : 'text-xl'
          }`}
        >
          AI
        </span>
      </div>
      {showTagline && !compact && (
        <span className="mt-1 text-xs font-medium tracking-wide text-slate-400">
          {BRAND_TAGLINE}
        </span>
      )}
    </div>
  );
}

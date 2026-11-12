const GOLD = '#EBA51E';
const INK = '#111111';
const WHITE = '#FFFFFF';
const FONT = { fontFamily: "Barlow, 'Arial Black', system-ui, sans-serif", fontWeight: 900, fontStyle: 'italic' } as const;

interface Props {
  /** "full" = mark + wordmark side by side, "stacked" = mark above wordmark (+ tagline), "mark" = symbol only */
  variant?: 'full' | 'stacked' | 'mark';
  /** Background the logo sits on: light surfaces use black, dark surfaces swap black for white. */
  on?: 'light' | 'dark';
  /** Stacked lockup only: show "FITNESS · STRENGTH · CONDITIONING" under the wordmark. */
  tagline?: boolean;
  className?: string;
}

/** The PEAKFORM peak symbol: gold summit dot, black (or white) chevron, gold chevron. Drawn in a 0..300 × 0..226 box. */
function Mark({ on }: { on: 'light' | 'dark' }) {
  return (
    <g>
      <circle cx="134" cy="26" r="20" fill={GOLD} />
      <polygon points="22,201 134,38 200,135 181,157 134,91 49,218" fill={on === 'dark' ? WHITE : INK} />
      <polygon points="226,83 296,187 268,204 226,141 174,217 147,200" fill={GOLD} />
    </g>
  );
}

/** "PEAK" in gold + "FORM" in black/white as one word, stretched to an exact width so layout never depends on font metrics. */
function Wordmark({ x, y, size, width, form }: { x: number; y: number; size: number; width: number; form: string }) {
  return (
    <text x={x} y={y} fontSize={size} textLength={width} lengthAdjust="spacingAndGlyphs" style={FONT}>
      <tspan fill={GOLD}>PEAK</tspan>
      <tspan fill={form}>FORM</tspan>
    </text>
  );
}

/**
 * PEAKFORM logo, drawn as SVG so it stays crisp at any size. Size it by height only
 * (e.g. className="h-10") and the width follows the artwork's proportions.
 */
export default function Logo({ variant = 'full', on = 'light', tagline = false, className = 'h-10' }: Props) {
  const form = on === 'dark' ? WHITE : INK;
  const cls = `${className} w-auto shrink-0 select-none`;

  if (variant === 'mark') {
    return (
      <svg viewBox="14 0 290 226" className={cls} role="img" aria-label="PEAKFORM">
        <Mark on={on} />
      </svg>
    );
  }

  if (variant === 'stacked') {
    return (
      <svg viewBox={`0 0 400 ${tagline ? 282 : 240}`} className={cls} role="img" aria-label="PEAKFORM">
        <g transform="translate(104 4) scale(0.6)">
          <Mark on={on} />
        </g>
        <Wordmark x={22} y={222} size={86} width={356} form={form} />
        {tagline && (
          <text x="22" y="270" fontSize="15" textLength="356" lengthAdjust="spacing" fill={on === 'dark' ? 'rgb(255 255 255 / 0.7)' : '#4a4a4a'} style={{ fontFamily: FONT.fontFamily, fontWeight: 600 }}>
            FITNESS · STRENGTH · CONDITIONING
          </text>
        )}
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 520 106" className={cls} role="img" aria-label="PEAKFORM">
      <g transform="translate(-6 4) scale(0.45)">
        <Mark on={on} />
      </g>
      <Wordmark x={146} y={90} size={80} width={360} form={form} />
    </svg>
  );
}

/**
 * Hex mirrors of src/app/tokens.css for renderers that can't read CSS variables: the theme-color meta tag
 * and generated Open Graph images. `npm run check:tokens` fails if these drift from tokens.css.
 */
export const BRAND_HEX = {
  light: {
    "--brand-cream": "#f7f3ea",
    "--brand-paper": "#fffdf8",
    "--brand-paper-2": "#f1ece1",
    "--brand-line": "#e6ded1",
    "--brand-ink": "#1c1715",
    "--brand-ink-2": "#655e58",
    "--brand-gold": "#d4a02a",
    "--brand-gold-ink": "#8a6514",
  },
  dark: {
    "--brand-cream": "#15110f",
    "--brand-paper": "#1f1a18",
    "--brand-paper-2": "#29221f",
    "--brand-line": "#2e2724",
    "--brand-ink": "#f3eee4",
    "--brand-ink-2": "#a39a90",
    "--brand-gold": "#e0b24a",
    "--brand-gold-ink": "#e0b24a",
  },
} as const;

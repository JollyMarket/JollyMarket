/**
 * Hex mirrors of src/app/tokens.css for renderers that can't read CSS variables: the theme-color meta tag
 * and generated Open Graph images. `npm run check:tokens` fails if these drift from tokens.css.
 */
export const BRAND_HEX = {
  light: {
    "--brand-cream": "#f7f3ea",
  },
  dark: {
    "--brand-cream": "#15110f",
  },
} as const;

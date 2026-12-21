# JollyMarket brand

A premium, year-round product: cream filling and cookie dark, with ink, gold and deep cranberry from the tree mark. The holiday is a garnish, not the base.

Every value below lives in `src/app/tokens.css` and nowhere else (`npm run check:tokens`). `/design` renders all of them.

## Palette

Brand colors are for chrome, text and decoration. Green and red never appear here.

| Token            | Light     | Dark      | Use |
|------------------|-----------|-----------|-----|
| bg (cream)       | `#F7F3EA` | `#15110F` | Page background |
| surface (paper)  | `#FFFDF8` | `#1F1A18` | Cards, inputs |
| surface-2        | `#F1ECE1` | `#29221F` | Sunken areas, neutral chips |
| line             | `#E6DED1` | `#2E2724` | Borders, dividers |
| ink              | `#1C1715` | `#F3EEE4` | Text, primary buttons |
| muted (secondary ink) | `#655E58` | `#A39A90` | Secondary text, labels. 5.75:1 on cream |
| gold             | `#D4A02A` | `#E0B24A` | Ornament fills only (2.1:1 on cream, so never text) |
| gold-ink         | `#8A6514` | `#E0B24A` | Gold text, the focus ring. 4.8:1 on cream |
| cranberry-deep   | `#7A2530` | `#E0939A` | Errors, destructive actions |
| evergreen        | `#244B32` | `#244B32` | The logo's tree, nowhere else |
| band / on-band   | ink / cream | ink / cream | The inverted "cookie" layer |

Data colors are only for prices, probability bars, deltas and Yes/No, and never change with the season:

| Token                | Light     | Dark      |
|----------------------|-----------|-----------|
| market-yes, delta-up | `#2E5E3E` | `#5FA673` |
| market-no, delta-down | `#A63A35` | `#D56A63` |
| market-yes-soft      | `#E3EDE4` | `#1F2E23` |
| market-no-soft       | `#F5E3E1` | `#36201E` |
| on-market-yes / -no  | `#FFFFFF` | `#15110F` |

Seasonal garnish (`--seasonal-1`, `--seasonal-2`, the shard band) sits in its own block in the token file so it can be deleted in January.

## Shape and ornament

- Radii: `rounded-chip` (8px), `rounded-control` (12px, buttons and inputs), `rounded-card` (16px), `rounded-full`.
- Cards are flat. Only floating layers (menus, dialogs, toasts) use `shadow-pop`.
- The one ornament is the shard: facets lifted from the logo (`src/components/shard.tsx`). It marks the standings leader, sits in empty states and makes the seasonal band, and appears at most three times on a page. No sparkles, dot grids or numbered circles.

## Typography

- **Fraunces** (variable): wordmark and display headings (`heading`: wght 600, SOFT 50). Taglines use wght 400.
- **Inter**: all UI text.
- **Scale:** `text-display-1` (hero), `text-display-2` (page and section headings), `text-display-3`, `text-title`, `text-body`, `text-small`, plus `text-label` (13px) and `text-caption` (12px) for UI chrome.
- **Small label above headings:** `<Eyebrow>`: sentence case, 13px, semibold, secondary ink. Headings are sentence case everywhere.
- **Numbers:** `num` (Inter tabular figures) for anything in a column or that changes in place. `num-display` (Fraunces) for standalone, static figures. Fraunces has no tabular figures, so it never sits in a column or animates.
- **Email**: `"Fraunces", Georgia, serif` for headings and the system sans stack for body text. Email clients don't load web fonts.

## Logo usage

- **Clear space**: keep at least the star's height (about 12% of the mark's height) clear on every side of the mark or lockup.
- **Minimum size**: 16px for the mark. At 32px and below, use `logo-mark-simple.svg`. The lockup is 24px tall at minimum (32px in email).
- Use `lockup.svg` on light backgrounds and `lockup-dark.svg` on dark ones. Don't recolor, outline or rotate the mark, and don't put it on busy imagery.

## Asset inventory

| Path | Size | Notes |
|------|------|-------|
| `public/brand/logo-mark.svg` | viewBox 740² | Hand-drawn polygons that follow `logo.webp` facet by facet. Colors were sampled from the source. Each facet has a same-color 1-unit stroke to hide anti-aliasing seams. |
| `public/brand/logo-mark-simple.svg` | viewBox 580×720 | Simplified mark with 3 tiers, one cranberry band, one gold facet and a larger star. Used for favicon sizes. |
| `public/brand/logo-mark.png` | 512×512, transparent | Rendered from `logo-mark.svg` |
| `public/brand/lockup.svg` / `lockup-dark.svg` | viewBox 2378×740 | Mark plus wordmark. The wordmark is converted to paths, in ink `#1C1715` / `#F3EEE4`. |
| `public/brand/email-logo.png` | 412×128, transparent | Rendered from `lockup.svg` at 2x and shown at 32px tall in email |
| `src/app/icon.svg` | — | Copy of `logo-mark-simple.svg` (browsers prefer the SVG favicon, so it must be the small-size mark) |
| `src/app/apple-icon.png` | 180×180, opaque | Mark at 130px on `#F7F3EA` (about 14% padding) |
| `src/app/favicon.ico` | 16/32/48 | Rendered from `logo-mark-simple.svg` on a transparent background |
| `src/app/opengraph-image.png` / `twitter-image.png` | 1200×630, opaque | Static marketing preview. Cream background, lockup and a two-line Fraunces 400 tagline in secondary ink on the left; a Standings card (surface, border, 20px radius, shadow) with four ranked friends, net worth in tabular figures and yes/no return pills on the right. No decoration. Checked for legibility at 600×315. |
| `src/app/invite/[code]/opengraph-image.tsx` | 1200×630, generated | Invite preview, rendered per request through satori. Shows the Jolly name and member count only (never markets or members); generic card for unknown/expired codes. Colors come from `BRAND_HEX`; the mark is embedded from `public/brand/logo-mark.png`. |
| `src/app/opengraph-image.alt.txt` / `twitter-image.alt.txt` | — | Alt text |

### How they were generated

The fonts come from google/fonts and are not committed:

```sh
curl -sL -o /tmp/Fraunces.ttf "https://github.com/google/fonts/raw/main/ofl/fraunces/Fraunces%5BSOFT,WONK,opsz,wght%5D.ttf"
curl -sL -o /tmp/Inter.ttf "https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz,wght%5D.ttf"
python3 -m venv /tmp/ftv && /tmp/ftv/bin/pip install fonttools uharfbuzz
```

To outline the wordmark and tagline, instance the font with fontTools:

```python
from fontTools.varLib.instancer import instantiateVariableFont
f = instantiateVariableFont(TTFont("Fraunces.ttf"), {"wght": 600, "opsz": 144, "SOFT": 50, "WONK": 0})
# draw each glyph through TransformPen(SVGPathPen) at size 100, advancing by hmtx
```

In the lockup, the mark group is placed at `translate(-142 -142)` and the wordmark path at `translate(800 482) scale(3.2)`.

The OG source `scripts/brand/og.svg` is generated by `scripts/brand/og_standings.py`, run from the repo root with `/tmp/ftv/bin/python scripts/brand/og_standings.py`. It embeds `public/brand/lockup.svg` at scale 0.225, flush with a 72px left margin. The tagline is set in two lines of Fraunces 400 at 42px. The Standings card is 500×400 with a 72px right margin. Its title is Fraunces 600 and its row text is Inter, with `tnum` turned on for figures. HarfBuzz shapes the text and every glyph is outlined to a path, so the SVG doesn't depend on any font. The image has no corner sparkles or other generic decoration.

Rasterize with resvg:

```sh
R="npx --yes @resvg/resvg-js-cli"
$R --fit-width 512 public/brand/logo-mark.svg public/brand/logo-mark.png
$R --fit-height 128 public/brand/lockup.svg public/brand/email-logo.png
$R --fit-width 130 public/brand/logo-mark.svg /tmp/a130.png
magick -size 180x180 xc:'#F7F3EA' /tmp/a130.png -gravity center -composite -alpha off -depth 8 PNG24:src/app/apple-icon.png
for n in 16 32 48; do $R --fit-width $n public/brand/logo-mark-simple.svg /tmp/s$n.png; done
magick /tmp/s16.png /tmp/s32.png /tmp/s48.png src/app/favicon.ico
$R --fit-width 1200 scripts/brand/og.svg /tmp/og.png
magick /tmp/og.png -alpha off -depth 8 PNG24:src/app/opengraph-image.png
cp src/app/opengraph-image.png src/app/twitter-image.png
cp public/brand/logo-mark.svg src/app/icon.svg
```

## Email templates

The Supabase auth templates are in `supabase/templates/`. They are table-based with inline CSS only: a 520px max-width card on cream with a pine button, a plain-text fallback link, a line explaining why the email was sent, and a footer with a small gold ✦.

| File | Heading | Variables |
|------|---------|-----------|
| `magic_link.html` | Your sign-in link | `{{ .ConfirmationURL }}` |
| `confirmation.html` | Confirm your email | `{{ .ConfirmationURL }}` |
| `recovery.html` | Reset your password | `{{ .ConfirmationURL }}` |
| `email_change.html` | Confirm your new email | `{{ .ConfirmationURL }}`, `{{ .Email }}`, `{{ .NewEmail }}` |
| `invite.html` | You've been invited to JollyMarket | `{{ .ConfirmationURL }}` |

To use them, wire them into `supabase/config.toml` under `[auth.email.template.<type>]` with `content_path`. The logo is loaded from `https://jollymarket.fyi/brand/email-logo.png`, so it must be deployed.

### Generator sources

The scripts used above are committed in `scripts/brand/` (`wm.py` outlines the wordmark, `build.py` composes the lockups, `em.py` generates the email templates, `og_standings.py` generates `og.svg`, the Open Graph source). They expect `/tmp/Fraunces.ttf`, `/tmp/Inter.ttf` and the venv from the commands above.

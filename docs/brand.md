# JollyMarket brand

A premium product with a cozy December palette: cream filling and cookie dark, with pine, cranberry and gold from the tree mark. Keep the holiday notes subtle.

## Palette

| Token      | Light ("cream filling") | Dark ("cookie") |
|------------|-------------------------|-----------------|
| background | `#F7F3EA`               | `#15110F`       |
| surface    | `#FFFDF8`               | `#1F1A18`       |
| ink        | `#1C1715`               | `#F3EEE4`       |
| muted      | `#6F6862`               | `#A39A90`       |
| border     | `#E6DED1`               | `#2E2724`       |

Secondary surfaces and the contrasting "band" (the Oreo layer that inverts between themes):

| Token      | Light     | Dark      |
|------------|-----------|-----------|
| surface-2  | `#F1ECE1` | `#29221F` |
| band       | `#1C1715` | `#EFE8DA` |
| on-band    | `#F3EEE4` | `#1C1715` |

Accents (dark mode lifts them for contrast on the cookie background):

| Accent    | Light     | Dark      | Text on it (light / dark) | Use                     |
|-----------|-----------|-----------|---------------------------|-------------------------|
| pine      | `#2E5E3E` | `#5FA673` | `#FFFFFF` / `#15110F`     | YES, primary buttons    |
| cranberry | `#A63A35` | `#D56A63` | `#FFFFFF` / `#15110F`     | NO, destructive         |
| gold      | `#D4A02A` | `#E0B24A` | `#1C1715`                 | star, highlights, focus |

Soft tints (`pine-soft`, `cranberry-soft`) back YES/NO chips: light `#E3EDE4` / `#F5E3E1`, dark `#1F2E23` / `#36201E`.

## Typography

- **Fraunces** (variable): wordmark and display headings. The wordmark uses wght 600, opsz 144, SOFT 50, WONK 0; taglines use wght 400.
- **Inter**: all UI text.
- **Prices and percentages**: use tabular numerals (`font-variant-numeric: tabular-nums`) so columns don't shift as values change.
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
| `src/app/opengraph-image.png` / `twitter-image.png` | 1200×630 | Cream background, lockup, Fraunces 400 tagline in muted, faint gold sparkles |
| `src/app/opengraph-image.alt.txt` / `twitter-image.alt.txt` | — | Alt text |

### How they were generated

The font comes from google/fonts and is not committed:

```sh
curl -sL -o /tmp/Fraunces.ttf "https://github.com/google/fonts/raw/main/ofl/fraunces/Fraunces%5BSOFT,WONK,opsz,wght%5D.ttf"
python3 -m venv /tmp/ftv && /tmp/ftv/bin/pip install fonttools
```

To outline the wordmark and tagline, instance the font with fontTools:

```python
from fontTools.varLib.instancer import instantiateVariableFont
f = instantiateVariableFont(TTFont("Fraunces.ttf"), {"wght": 600, "opsz": 144, "SOFT": 50, "WONK": 0})
# draw each glyph through TransformPen(SVGPathPen) at size 100, advancing by hmtx
```

In the lockup, the mark group is placed at `translate(-142 -142)` and the wordmark path at `translate(800 482) scale(3.2)`. The OG image places the lockup at `translate(96 170) scale(0.3)` and the tagline (wght 400) at `scale(0.4)` under the wordmark. Six 4-point gold stars at 7–10% opacity sit on the right.

Rasterize with resvg:

```sh
R="npx --yes @resvg/resvg-js-cli"
$R --fit-width 512 public/brand/logo-mark.svg public/brand/logo-mark.png
$R --fit-height 128 public/brand/lockup.svg public/brand/email-logo.png
$R --fit-width 130 public/brand/logo-mark.svg /tmp/a130.png
magick -size 180x180 xc:'#F7F3EA' /tmp/a130.png -gravity center -composite -alpha off -depth 8 PNG24:src/app/apple-icon.png
for n in 16 32 48; do $R --fit-width $n public/brand/logo-mark-simple.svg /tmp/s$n.png; done
magick /tmp/s16.png /tmp/s32.png /tmp/s48.png src/app/favicon.ico
$R --fit-width 1200 /tmp/og.svg /tmp/og.png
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

The scripts used above are committed in `scripts/brand/` (`wm.py` outlines the wordmark, `build.py` composes the lockups, `em.py` generates the email templates, `og.svg` is the Open Graph source). They expect `/tmp/Fraunces.ttf` and the fontTools venv from the commands above.

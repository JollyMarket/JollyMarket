# Signed-in app audit (Dec 2026 design refresh)

First review of the signed-in app, part of the design-refresh brief (Workstream E). Screenshots: `verifications/32/audit/` at 390 and 1280 px, light mode, test tenant (`[TEST] Design review`, `[TEST] Empty`, `test+*@jollymarket.fyi`).

## Coverage

| Screen | State | Files |
|---|---|---|
| `/app` | With Jollies; empty (new user, no Jollies) | `app`, `app-empty` |
| Jolly home | Populated; empty (`[TEST] Empty`) | `board`, `board-empty` |
| Market page | Binary open, multi-choice open, resolved with write-up + evidence, holding positions | `market-binary`, `market-multi`, `market-resolved` |
| Trade sheet | Buy tab with quote and payout row; sell tab; option selection | inside `market-*` |
| Standings | Four-member Jolly; solo member | `standings`, `standings-solo` |
| Members | Invite links (active), market-maker grants | `members` |
| New market | Binary and multi-choice forms | `new-market` |
| Resolution write-up | Resolve form, choose winner, write-up, evidence upload | `resolve` |
| Invite flow | Signed out (create account / sign in) and signed in (Join button) | `invite-arrival-signed-out`, `invite-arrival-signed-in` |
| Empty states | `/app` no Jollies, Jolly with no markets, solo standings | `app-empty`, `board-empty`, `standings-solo` |

## Applied by Workstream A (#28)

No screen-specific work was needed for these: tokens (`src/app/tokens.css`), focus ring on every control, flat cards, one button radius with 44 px touch targets, `Eyebrow` labels, tabular numbers in tables and standings, the shard in empty states, and market colors limited to Yes/No data (multi-choice outcomes are now neutral).

## Fixed in #32 (most-seen screens first)

1. **Market page — activity feed clipped the outcome.** "Test Theo bought 5 Yes" rendered as "Test Theo bought 5…" at both widths. The label is now always visible; relative time hides on mobile and the cost stays right-aligned.
2. **Trade sheet — Buy/Sell tabs too small on mobile.** ~24 px tall; now 44 px.
3. **Market page — multi-choice Buy buttons.** 36 px → 44 px on touch layouts.
4. **Resolution write-up — heading on mobile.** "Resolve: {title}" used `display-2` and wrapped to five lines at 390 px; now `display-3` below `sm`. Back link is 44 px.
5. **Members — Revoke link.** 36 px → 44 px on touch.
6. **CTA copy.** `/app` create form button said "Create Jolly"; now "Start a Jolly" everywhere.
7. **Jolly home / standings at 360 px.** The board grid let the leaderboard column exceed the viewport by 23 px on the home Jolly view; the grid is now `minmax(0,1fr)` and the sidebar `min-w-0`. Verified no document overflow at 360, 390 and 1280 on board, market modal, standings, members, empty Jolly and `/app`.

## Backlog (not in this sprint)

| # | Screen | Issue | Suggested fix |
|---|---|---|---|
| 1 | `/app` | A Jolly card with no description leaves a large blank area above its footer (equal-height grid next to the create form). | Let the list row size to content or pin the footer to the bottom with a flex spacer. |
| 2 | Market page / trade sheet | Optional brief item E4: confirming a trade does not animate the bar/percentage the way the home-page sample market does. | Reuse the sample-market motion rules (fixed slots, reduced-motion static frame) around the trade result. |
| 3 | Market page | Price-chart axis labels are 11 px; legible but the smallest text in the app. | Raise to `text-caption` (12 px) or drop the 25%/75% gridlines on narrow screens. |
| 4 | Market page | Header meta (tokens traded · by · opened · closes) is one caption line that wraps unevenly. | Present as a short facts list with `dl`/pills. |
| 5 | Market page | Multi-choice "Outcomes" list shows label + percentage only. | Add a small probability bar so it matches the tile's visual language. |
| 6 | Resolve form | "Write / Preview" toggle is a small segmented control (under 44 px on mobile). | Use the 44 px segmented pattern from the login method toggle. |
| 7 | Members | Market-maker duration `<select>` is a native small control on mobile. | Ensure the select is `min-h-11` and full width on narrow screens. |
| 8 | All | Dark mode was not screenshot-audited; tokens mirror light/dark and pass `check:tokens`, but no visual pass was done. | Capture the same matrix with `colorScheme: dark` at both widths. |
| 9 | Trade sheet | After a successful trade the sheet shows an informational alert rather than updating the quote area. | Fold into item 2 (trade moment). |

# Barter preparation data and calculations

`/tools/barter` consumes committed local files. Fixed goods come from the common
Prilus snapshot, which already includes `BarterList`, `CommercePostNameMap`,
`ItemList` and `StringTable`. Raw records, IDs and their checksums are preserved.
The fixed coverage is currently 28 goods: eight at Skatha and five at each of
Karu/Oasis/Calida/Pera. Empty entries from the 17-name post map are not catalogs.
`BarterList.Id` identifies a trade good; only `Prices[].Id` joins to an item.

The common snapshot was refreshed to Prilus version `1790058363` on 2026-09-23.
All 128 barter rows are unchanged by ID; the existing fixed-good selection and
seasonal material identities remain valid.

On 2026-10-08, the common snapshot was refreshed to `1791426211`; all 128 barter
rows remain unchanged. Labanyu now supplies season **17/version 2**, effective
2026-10-01 07:00 through 2026-11-05 07:00 Asia/Seoul (end exclusive). The four
goods are 나무 조각 퍼즐, 바람의 물병, 물의 정령 조각상, and 붉은 물고기 조각상.
Their materials and limits match the previously committed October supplement.
The collector restores the source attribution and uses upstream season ID 17
instead of the previous local ID 20261001. Saved plans retain their original
rows; users may see the existing source-change notice and select the current
season entry. All 65 currently used local material icons were fetched again.

On 2026-10-15, Prilus version `1792036284` removes 80 legacy barter rows
(20101–20120, 20201–20220, 20301–20320, 20401–20420), leaving 48 rows.
The retained rows preserve all previous fields and add `Grade`, `MaxBundle`
and `Weight`. The 28 selected fixed goods and their plan keys remain unchanged.
Live Labanyu collection still returns season 17/version 2 with the same four
goods, quantities, limits and October 1–November 5 period. The supplement's
collection time and source version were refreshed, and all 65 material icons
were fetched successfully (identical bytes).

The 2026-09-11 refresh to Prilus version `1789022199` (2026-09-10 15:36:39
Asia/Seoul) contains 128 raw barter rows, including legacy definitions and
rotating candidates. Matched names, weekly limits and ingredient names/counts
against the live Labanyu season 16/version 2 response at that time: fixed IDs are
901–908 and 21001–21005/22001–22005/23001–23005/24001–24005. The builder
selects these 28 rows and retains the previous `fixed:post:id` plan keys for the
renumbered Iria goods; raw source IDs remain untouched in the snapshot.
Do not publish every raw row as a fixed good. Review this selection when the
upstream catalog changes. The four active tier-six goods below are unchanged;
they also match Prilus IDs 21008/22007/23007/24008 and remain season-bound.

On 2026-11-14, a fresh collection at Prilus version `1794561420` returns
byte-identical `BarterList` and `CommercePostNameMap` tables compared with
the November 12 snapshot. Labanyu still publishes season 17/version 2 as its
latest season, ending November 5 at 07:00 Asia/Seoul. A second page request
with cache bypass also contains no currently effective season. The collector
rejects publication with `Expected one active season`, preserving the expired
supplement and its October 29 collection timestamp. The 28 selected fixed goods,
material identities, and saved-plan keys remain unchanged. All 65 referenced
material icons were fetched again with identical bytes. The
[November 14 recheck report](data-refresh-2026-11-14.md) records the remaining
source limitations.

`scripts/build-barter-reference.ts` uses `readSnapshot` and `resolveItems` to
generate `src/data/barter-reference.json`. The page receives only selected
material metadata. The full, minimal ID/name/searchability index is imported
only by `/api/barter/materials`: name search returns at most 20 results, or an
explicit ID lookup accepts at most 100 IDs. It does not query an external source.
Duplicate names retain separate IDs and cannot automatically share market prices.

## Independently refreshed seasonal supplement

Source: [Labanyu trade calculator](https://labanyu.com/trade). This is an internal
upstream endpoint, not a guaranteed public API. The local Node collector uses
native `fetch`: obtain the visitor cookie and page CSRF in memory, select the
unique season containing the current instant from `__NEXT_DATA__`, then POST
JSON text to `/api/trade/season-item`. Both HTTP success and JSON `code: 200`
are required. HTTP 200/code 500 is a failure. Each request has a 15-second timeout;
unexpected redirects are rejected. No login, API key or additional browser
automation is needed for this collector. Prilus's existing collector remains
independent and retains its own Playwright prerequisites.

The actual upstream field is `tear`. Only tier six at Karu/Oasis/Calida/Pera is
extracted; Skatha tier six is not a monthly rotating entry. `weekCount` is the
exchange limit and ingredient counts are per exchange; `bundleCount` is not
multiplied into those requirements. Upstream item keys are never decoded as game
IDs. Exact ingredient names must match exactly one resolved Prilus ID. Missing
or ambiguous matches fail publication; review the source before introducing any
small, explicitly documented ID mapping. No mapping is currently needed.

The supplement `src/data/barter-season.json` contains only attribution, collection
time, source versions, effective dates and four validated goods with game material
IDs. All four posts must succeed together. A temporary file on the same filesystem
is renamed only after validation; failures retain the previous file. Cookie/CSRF,
unrelated production data and source market observations are never published.

Initial live implementation check on 2026-09-10 succeeded for season 16/version 2,
effective **2026-09-03 07:00 through 2026-10-01 07:00 Asia/Seoul** (end exclusive):

| Post   | Good           | Material IDs (one each)   | Weekly exchanges |
| ------ | -------------- | ------------------------- | ---------------- |
| Karu   | 나무 조각 퍼즐 | 5041005, 5041008, 5041013 | 3                |
| Oasis  | 유적 탐사 개론 | 5041016, 5041022          | 2                |
| Calida | 대형 해먹      | 5100409, 5100405          | 2                |
| Pera   | 불의 수정구    | 5000318, 5100404          | 2                |

This is dated evidence and a deterministic test fixture, not a future-season
default. The exact live collection timestamp is stored in the committed file.

## Manual supplement while Labanyu lags (2026-12-03)

When the December rotation began, Labanyu's page listed no season after 17
(effective through 2026-11-05), so `pnpm barter:season:collect` failed with
`Expected one active season`. Following the 2026-10-01 precedent, a local
supplement was committed instead: no `source` attribution, local season ID
`20261203` (the first Thursday's date) and `seasonVersion` equal to the SHA-256
of the four good revisions. The goods were identified from independent evidence
and checked against the game data, never inferred from the table alone:

| Post   | `BarterList.Id` | Good               | Materials (one each)                     | Weekly exchanges |
| ------ | --------------- | ------------------ | ---------------------------------------- | ---------------- |
| Karu   | 21006           | 흔들 의자          | 5041003, 5041009, 5041018 (탈틴 농장)    | 3                |
| Oasis  | 22009           | 붉은 모래 시계     | 5041011, 5041021 (탈틴 농장)             | 2                |
| Calida | 23010           | 호박 보석 조각     | 5100408, 5100405                         | 2                |
| Pera   | 24009           | 붉은 물고기 조각상 | 5100408, 5100410                         | 2                |

- Evidence: the in-game tooltip screenshot and text of a community post
  (gall.dcinside.com `morianmabi` #465211, posted 2026-12-03 14:39 KST), whose
  totals (4 moonlight-shoal bread boxes, 2 raspberry cream sauce boxes, 2 hematite
  plates) equal the two Calida/Pera goods at two exchanges each. Each good's name,
  limit, ingredient names and counts equal the Prilus `BarterList` row (snapshot
  `1796252335`), and every ingredient name resolves to exactly one `ItemList` ID.
- `BarterList` alone cannot identify the active goods: it has no period or active
  flag and lists five grade-1 candidates per post. Never promote those rows to a
  season without independent evidence.
- The period **2026-12-03 07:00 through 2027-01-07 07:00 Asia/Seoul** is inferred
  from the first-Thursday cadence of Labanyu seasons 8-17, not observed. Confirm it
  against the real season when it appears.
- The next successful `pnpm barter:refresh` overwrites this file with Labanyu's
  authoritative season (new ID, attribution restored), as happened on 2026-10-08.
  Saved plans keep their original rows and show the existing source-change notice.

On 2026-12-10, Labanyu published season **18/version 2** and `pnpm barter:refresh`
replaced the supplement. The four goods, weekly limits, material IDs and counts
are identical to the supplement. The observed period, 2026-12-03 07:00 through
2027-01-07 07:00 Asia/Seoul, confirms the inferred one. Only the season identity
changed (local `20261203` to upstream `18`, attribution restored), so seasonal plan
keys became `season:<post>:18`. All 64 referenced material icons were fetched
again with identical bytes; Calida and Pera share material 5100408.

## Maintainer refresh and review

After the first-Thursday monthly rotation, when upstream current data is available:

```sh
# Only if the underlying Prilus references also need refreshing:
pnpm data:collect
# Regenerate the existing consumers affected by any common snapshot refresh.

# Independently collect the current seasonal supplement:
pnpm barter:refresh
# This runs barter:season:collect, barter:build and barter:icons:collect.
pnpm data:check
pnpm exec jest --runInBand src/lib/__tests__/barter.test.ts src/lib/__tests__/barter-state.test.ts
pnpm typecheck
pnpm build
git diff -- src/data/barter-season.json src/data/barter-reference.json src/data/barter-material-index.json
```

Review post coverage, names/IDs, limits, dates, attribution and absence of secrets.
Commit the reviewed supplement and derived files together. A common Prilus refresh
also needs its manifest/raw tables and all affected existing consumer indexes
reviewed together. No collector runs from `prebuild`, deployment, CI, page load or
the materials API. `prebuild` runs the offline builder only; `data:check` runs
deterministic collector fixtures and compares generated bytes.

On a failure, inspect the reported field or network status and fix/retry without
changing the old file's date. To roll back, restore the reviewed supplement and
derived files from the same known-good commit, regenerate and check before
committing the rollback. Do not change raw Prilus barter rows to fill season gaps.
Expired files remain valid historical build inputs; the UI disables expired goods
until the maintained supplement is refreshed. Unknown future rotations are never inferred.

## Input and inventory semantics

- `q` means additional exchanges, and `used` means already exchanged this week.
  Both are nonnegative integers with `q <= limit-used`; invalid values remain
  visible instead of being clamped. Safe-integer bounds apply to products/sums.
- Aggregate chosen ingredients by actual ID first, then allocate owned stock
  once: `usedOwned=min(required,owned)`, `missing=max(0,required-owned)`.
  Duplicate names never merge variants. Choose one alternative per group.
- Checklist changes and recalculation do not consume inventory. Explicit exchange
  recording adds q to used and clears q; undo restores these counts. Users adjust
  inventory themselves. Clearing a plan preserves stock, prices and used counts.
- Weekly rollover is Thursday 07:00 Seoul time, irrespective of device timezone.
  The visible carry-forward action resets only usage. Monthly effective periods
  invalidate seasonal entries separately. Open pages recheck at the next boundary
  and on focus/visibility return; there is no background service.
- Existing shared/saved manual seasons remain readable with verified material IDs
  and explicit source selection. The creation/editing form was removed at user
  request; new plans use maintained seasonal data.
- Replacement value uses required units; additional purchase cost uses deficits.
  Unknown price differs from explicit zero. Price lookup is explicit, deduplicated,
  limited to three concurrent requests, and calls existing validated
  `fetchItemPriceSummary`. Manual overrides, even an explicit blank, take priority.
  No market request occurs while typing or checking rows. Empty observations are
  unknown; partial results and observed stock shortages remain visible. Minimum
  price times deficit is an estimate, not an executable basket or bundle optimizer.

## Local storage, shares and crafting boundary

`erinn-barter-v1` stores versioned drafts, definitions, week key, choices, stock,
prices, observations and checklist state. Restoration finishes before editing;
corrupt or incompatible saved content is retained for inspection. Shared URLs open
temporary plans and never overwrite storage until an explicit import. Source
definitions are compared against the local catalog, not trusted because a URL
claims the current revision. Removed IDs remain visible for review.

Shares are limited to 8,192 encoded query characters and 16,384 decoded UTF-8
bytes; local storage to 256KiB. A plan has at most 100 rows, each with at most
20 groups of 20 alternatives, and maps have at most 1,000 item keys. The share-link
copy button was removed; existing links remain readable. Text export includes counts, deficits,
coverage, period, prices and assumptions. Clipboard failure leaves selectable text.

The released **부족 재료 제작 준비** button sends `barterDeficits` through
`buildCraftingHandoff`: bounded `{itemId,count}` net targets with source version and
`barter-net-deficit` origin. Invalid, expired-week or zero-deficit plans cannot send.
No inventory is transferred. `/tools/crafting` opens a temporary plan without
merging previously saved crafting stock, so the original barter allocation is never
subtracted twice. Any additionally entered stock must be residual stock after the
barter allocation. Oversized links offer the complete text export. Preparation
checks and recalculations never mutate either planner's stored inventory.

## Verification

`check-barter-season.ts` checks anonymous request shape, dynamic season selection,
HTTP/internal failures, malformed data, missing/duplicate posts, quantities,
name/ID ambiguity, expiry, secret exclusion and write/rename rollback. Unit and
component tests cover the documented 12/6 → 7/4 material example, 2,400/1,500 Gold,
cross-post allocation, alternatives, bounds, independent periods, sharing, storage,
explicit market concurrency/cancellation and legacy manual data. `e2e/barter.spec.ts`
exercises browser preparation, weekly selection, export/import, rollover, metadata
and navigation; existing home and auction calculator regressions remain active.

## Planner presentation

Goods are selected at their remaining weekly limit by default. The limit is a
read-only label; partial plans use a compact quantity control. Prior exchanges
are optional adjustments under **이미 교환했다면**. Four monthly sixth-tier goods
appear together above the fixed post selector. Material rows show required, owned
and missing counts; price and contribution details are secondary disclosures.
See [UI research and decisions](barter-ui-research.md) for the sources reviewed.

`barter:icons:collect` saves the 65 currently referenced material PNGs under
`public/images/barter`. These are local assets at runtime, with a neutral fallback
for custom materials. Refreshing icons is a separate maintainer command and is
never part of prebuild or page rendering.

The visible data-explanation section and manual season entry form were removed
at user request. Attribution, refresh procedures and calculation details remain
in this maintainer document. The page uses the shared MabinogiClassic font and
DaisyUI theme/button tokens, matching the existing calculator.

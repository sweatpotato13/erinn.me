# Game data refresh, 2026-12-10

Collected all 25 Prilus Korean tables at version `1796875285` (2026-12-10 13:01 Asia/Seoul), replacing `1796252335`. The first collection attempt returned the previous version because the CDN served a cached `kr_resourceversion.json` (`max-age=1800`); the origin already had the new version and a second run collected it. No commits were created.

## Source changes

Fourteen tables changed; 11 are byte-identical (all Echostone, Miniature, Ogham, Barter and MetalWareLevel tables). The ID-based comparison is saved in `artifacts/refresh-2026-12-10/semantic-diff.json`. `ProductionList` has no ID and is compared by whole-row fingerprint.

- ItemList adds 286 items and removes none. 8,228 existing records change only `CategoryId`; 94 gain names/descriptions. ItemCategoryList adds 23 categories and changes 7,811 masks; ItemCategoryGroups changes with it.
- OptionSetList adds 70137 (Usage 4, no name: healing +3%). The enchant builder selects Usage 0/1/11/12 only, so it is excluded by design. The fishing skill string moved from `skillinfo.7048` to `skillinfo.7559`; three enchants (한가한, 행운아, 평화로운) now reference the new key, which still resolves to 낚시. The other 1,767 changes are category references. 156 removed `optionset.*` strings were unreferenced before and after.
- Reforging adds tool 10 빛나는 세공 도구 (item 5050043) and 79 equipment entries. Abilities 1002302 and 1002304 become 낚시 입질 속도 and 낚시 물고기 최대 크기 (% 증가); 1002304 changes from 1 to 0.4 per level.
- RandomTableList 3 (echostone) unlinks its two fishing options (`MWAbilityId` 0); names, maxima and weights are unchanged.
- ProductionList adds 페러시우스 클리브 액스 (블랙스미스) and 페러시우스 솔레이싱 원드 (매직 크래프트), and replaces the 튜닝 플루트 recipe with one that accepts item 1080040 as an alternative.
- ItemExtendTotemList adds 별과 달 애뮬릿 (5160534, enhance type, no fixed bonuses). SkillList adds 20 skills and reworks 낚시.

These match the official [December update notes](https://mabinogi.nexon.com/page/news/notice_view.asp?id=4893973) and [reforging tool announcement](https://mabinogi.nexon.com/page/news/update_view.asp?id=4893986).

## Generated consumers

All 13 outputs were regenerated. `enchant-index.json` is byte-identical: 1,375 records, unchanged. Reforge, echostone (60 explicitly unavailable effects, previously 58), totem, crafting, item, auction-filter and barter outputs carry the semantic changes above. Miniature, Murias and Ogham outputs change only their source version and collection time.

The official notes state that 빛나는 세공 도구 has the same options and probabilities as 정교한 세공 도구, but the source lists no ability membership for tool 10. The builder initially kept it marked unsupported; issue #267 later mapped it to tool 1's membership with guards, skipped auction lookups for unsearchable tools and added its icon. The notes also apply the fishing option changes to existing echostones, while the source now unlinks those echostone options; they remain shown as unavailable instead of guessing a mapping.

## Independent sources

- Labanyu now publishes season 18/version 2. Its goods, limits, materials and period equal the December 3 supplement, confirming the inferred period (through 2027-01-07 07:00). Seasonal plan keys changed to `season:<post>:18`. All 64 referenced icons were fetched with identical bytes.
- Polishing tables 10001–10020, all grade/agent adjustments and item 53940 are unchanged; the numerical fixtures passed before accepting the new evidence version/date.
- The current Prilus `consts-B6zvUUeD.js` is unchanged. `productionInfo` moved to `productionInfo-CKEcv2-3.js`; its rule-relevant tokens match the saved 2026-11-12 copy, and all production types remain mapped. Updated the crafting rule source and date. The crafting regression pin changed only for the three expected outputs and was updated after that check.
- The auction catalog was rechecked: 498 current listings, two published-ranking observations. Oldest evidence now expires 2027-01-09 13:23:17 Asia/Seoul. See [auction item catalog](auction-item-catalog.md).
- Cash packages: the notice is unchanged and all three product pages still redirect to errors; `verifiedAt` remains 2026-10-15. The reforging tool sale ending does not change this historical package data.
- Murias rules, auction option observations, missing-string exceptions and non-barter artwork were retained. Server/NPC/channel enums, auction fees and live API option spellings were not reobserved; the notes announce new auction detail-search options for installations, which this site does not yet use.

## Validation

`data:check`, `catalog:validate`, `data:expiry`, lint (69 warnings, no errors), `next typegen`, `typecheck`, all 76 unit suites (869 tests, excluding historical copies under `artifacts/`) and the production build passed. 105 Chromium tests passed across 12 suites (item, enchant, barter, miniature, totem, reforge, crafting, echostone, auction filters, audited regressions, Ogham, Murias simulator). Other browsers were not tested.

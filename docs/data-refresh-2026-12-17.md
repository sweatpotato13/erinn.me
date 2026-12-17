# Game data refresh, 2026-12-17

Collected all 25 Prilus Korean tables at version `1797474249` (2026-12-17 11:24 Asia/Seoul), replacing `1796875285`. The version matches the uncached origin file.

## Source changes

Nine tables changed; 16 are byte-identical. The ID-based comparison is saved in `artifacts/refresh-2026-12-17/semantic-diff.json`.

- ItemList adds six items and removes none: 크리스마스 쿠키 트레이, 꼬마 트리 모자, 따뜻한 크리스마스 선물 상자 and three 산타 pet whistles. All six are unsearchable in the auction house.
- One category was inserted at ID 5890, so every later category ID moved by one. This accounts for all 1,771 changed OptionSetList rows; none differ after undoing the shift. Only six existing items really changed category (four 카웬나의 가발, two 펠롬 가발, 6462 to 895); their category-group flags are unchanged.
- ItemExtendMetalWareList adds 꼬마 트리 모자 as Headgear.
- RandomTableList 3 (yellow echostone) links its two fishing options again: 낚시 입질 속도 (1002302) and 낚시 물고기 최대 크기 (1002304). They were unlinked on December 10.
- RandomTableList 5 (black echostone) lowers 하이드라 연성 마법 보호 감소 수치 from 20 to 10, matching the official November correction.
- StringTable adds 19 strings, removes one unused race name and fills numbers into 220 skill descriptions that had placeholders. These account for the 14 skills whose resolved text changed.
- MetalWareAbilityList gains `SkillId` and `SkillVar`; SkillList levels gain `ExprValues` and `Vars`. They are kept in the raw snapshot. No consumer uses them.

The official [December 17 notes](https://mabinogi.nexon.com/page/news/notice_view.asp?id=4893994) list no enchant, reforge, recipe, Ogham, Murias or barter data changes. They restore 16 missing additional options on 별과 달 애뮬릿. The source does not contain that option list and the site does not model it.

## Generated consumers

All 13 outputs were regenerated.

- `enchant-index.json` is byte-identical: 1,375 records.
- Item, material and reforge outputs add the items above.
- Echostone now has 58 unavailable effects, down from 60. Auction filter suggestions use the two new fishing names. Share links that target the old names open the default settings with an error.
- The builder's Hydra override was removed because the source now has the official maximum. The assertion that the maximum is 10 remains, and the output is identical with and without the override.
- Totem, miniature, crafting, Murias, Ogham and barter outputs change only version and collection metadata.

## Independent sources

- Labanyu still publishes season 18/version 2 with the same goods and period (through 2027-01-07 07:00). All 64 icons were fetched with identical bytes.
- Polishing tables 10001–10020, all grade/agent adjustments and item 53940 are unchanged. The fixtures passed with the new evidence version/date.
- Prilus `consts-B6zvUUeD.js` is byte-identical. `productionInfo` moved to `productionInfo-Ba-D72wu.js` and differs only in four import file names. The crafting pin changed only its catalog version; its recipe digest is unchanged.
- The auction catalog was validated, not recollected. Its oldest evidence expires 2027-01-09 13:23:17 Asia/Seoul.
- Cash packages could not be reverified: all three product pages redirect to errors. `verifiedAt` remains 2026-10-15.
- Murias rules, auction option observations, missing-string exceptions and non-barter artwork were retained. Server/NPC/channel enums, auction fees and live API option spellings were not reobserved.

## Validation

`data:check`, `catalog:validate`, `data:expiry`, lint (69 warnings, no errors), `next typegen`, `typecheck`, all 76 unit suites (870 tests, excluding historical copies under `artifacts/`) and the production build passed. 106 Chromium tests passed across 12 suites. Other browsers were not tested.

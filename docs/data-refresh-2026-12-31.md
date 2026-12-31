# Game data refresh, 2026-12-31

The [Korean Prilus source](https://mabires2.pril.cc/resourceversion/kr/kr_resourceversion.json) advanced from `1797474249` to `1798683921` at 11:25:21 Asia/Seoul. The collector read all 25 tables. Seven changed and 18 matched the previous snapshot byte for byte.

## Changes by ID

- ItemList adds 62 IDs, including Night Mage equipment, appearance scrolls, title coupons, and 아기 양 모자(거래 불가). The source marks 47 as auction searchable. All 62 names enter autocomplete, image lookup, and the barter material index. No existing item disappeared, changed its name, or lost its image mapping.
- ItemExtendMetalWareList adds 20 equipment IDs. ItemExtendUpgradeList adds two staves and eight outfits.
- ItemCategoryList adds category 6058 for the two Night Mage scythes. References at or above the insertion point shift by one. This explains all 8,112 existing ItemList changes and all 1,771 OptionSetList changes. Tag masks changed, but all existing categories retain their membership in each of the 24 ItemCategoryGroups.
- Comparing tags by category membership reveals one further change. An unnamed tag no longer includes the categories for 대정령 팩 서포트 퍼핏 (12198) and 인챈트가 깃든 부서진 장비(계승 전용) (5041208). The patch notes list both in the equipment inheritance fix. The snapshot does not identify the tag's purpose.
- StringTable adds 154 item strings and one shop name. It removes 513 skill description keys that SkillList does not reference. Sixteen 풍년가 descriptions changed, consistent with the [December 31 patch notes](https://mabinogi.nexon.com/m/news/notice_view.asp?id=4894012). SkillList itself is unchanged.

## Generated data

`pnpm prebuild` regenerated 13 files. The suggestion, image, barter material, and reforge indexes gained new entries. The enchant index and auction filter reference are byte-identical. Only version and collection metadata changed for barter goods, crafting, echostones, miniatures, Murias, Ogham, and totems.

The six polishing fixtures still match the level weights, grade caps, and lower bounds for 에코스톤 각성제, item 53940. The [crafting constants](https://prilus.gitlab.io/assets/consts-B6zvUUeD.js) are unchanged. The [display module](https://prilus.gitlab.io/assets/productionInfo-CJRTMRQc.js) still uses the same type mappings and unlock conditions. All 1,632 recipes and the output index digest match. Only the catalog version changed in the test fixture.

## Independent checks

- [Labanyu](https://labanyu.com/trade) still returns season 18, version 2. The 28 fixed and four seasonal goods retain their quantities and identities. The 64 active material icons matched. `pnpm data:expiry` exited 1 because the season ends within seven days, on 2027-01-07 at 07:00 Asia/Seoul.
- Both Prilus mirrors returned identical replacements for nine echostone, 30 Murias skill, and 29 Ogham icons. These files differ in pixel values from the stored images and retain their dimensions. The Labanyu relic image matched. All 62 new inventory image IDs returned PNGs.
- The 500 active auction identities passed validation. The oldest evidence expires on 2027-01-09 at 13:23:17 Asia/Seoul. The selection, observation dates, and 104 archived identities remain unchanged.
- The [2026 Chuseok notice](https://mabinogi.nexon.com/m/news/notice_view.asp?id=4893855) and [sale image](https://ssl.nexon.com/s2/game/mabinogi/mabiweb/event/2026/0922_th_xbqmqp/bg.jpg) confirm the three prices, 36 entries, box contents, and trade restrictions. Sales ended October 21 at 23:59. All three product pages redirect to errors, so the product verification date remains October 15. The [New Year lucky pack](https://mabinogi.nexon.com/page/news/notice_view.asp?id=4894009) enters the item index. The Chuseok comparison still covers its original three sets.
- Nexon API samples passed the response schemas for all 79 supported auction categories, all 21 shops on 류트 channel 1, 델 on channel 42, and horn history on four servers. The API rejected 신비로운 나이트 메이지 팝업 스토어 as an NPC name. Keyword search, listings, and sales history passed. All 509 sampled Murias listings matched the 30 known effects. Four of six historical awakening names appeared in 1,564 echostone listings. Historical evidence and exceptions remain unchanged.
- The [auction guide](https://mabinogi.nexon.com/page/archive/guide_view.asp?id=4888135) supports the existing 5% and 4% fees. The snapshot contains all five coupon denominations. The patch notes give no reason to change stacking rules, simulator assumptions, or search exclusions. These mechanics were not retested in the game client.

## Validation

`pnpm data:check`, `pnpm catalog:validate`, type generation, type checking, and the production build passed. Lint reported 70 warnings and no errors. All 45 data file checksums matched after the build.

All 981 unit tests in 83 current suites passed. The run excluded old copies under `artifacts/`. All 148 Chromium tests passed. A separate check found all 62 names through the suggestion API and selected 나이트 메이지 가발(여성용) in Chromium. The proxy returned the image for ID 2120708. Other browsers were not tested.

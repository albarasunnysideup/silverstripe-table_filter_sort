# Changelog

## Unreleased

### Added
- keywordRanking: a "Best match first" button next to the keyword field puts the ranked order back after
  the visitor sorted the results by a column (`rankByBestMatch()`, `rankResetSelector`, `rankResetLabel`,
  `rankDismissedClass`).
- `keywordIgnoreCategories` (empty by default): categories the keyword search does not look in, so
  e.g. branch names or links no longer make a row match. They can still be filtered and shown.
- `keywordRanking` (off by default): keyword search results are ordered by a points score, best
  match first, instead of by the current sort. Whole-value, whole-word and phrase matches score
  highest, matches inside other words lowest, and each category can be weighted with
  `keywordRankingWeights` / `keywordRankingOtherWeight`. Clicking a sort link still sorts the
  results. New class `tfs-ranked` (`rankedClass`) on the holder while ranked, a `rank` event and
  `myRowScores`.
- "Exclude" mode for checkbox and tag filters: a second (Material `block`) icon next to
  the "invert selection" icon switches a filter from "must have one of these" to
  "must have none of these". The state is stored in `cfx` (`{ Colour: true }`), so it is
  kept in the URL and in saved filters. New options: `excludeSelectionHTML`,
  `excludeSelectionTitle`, `excludeSelectionFilterClass`, `excludingClass`,
  `excludedSummaryLabel`, `inverseSelectionTitle`.

### Fixed
- Excluding values in a filter group now only crosses out the selected values, not the whole list.

## 2.0.0

Complete rewrite. See [UPGRADING.md](UPGRADING.md) for details.

### Removed
- jQuery, jquery.simplemodal, js-cookie, Awesomplete, doT and jsurl dependencies
  (template engine and JSURL are bundled as small, compatible ES modules).
- The cloned "floating" table header.
- `String.prototype` extensions.

### Added
- ES module + classic auto-initialising script builds, TypeScript types.
- Sticky header with plain CSS (`position: sticky`).
- Theme driven by CSS custom properties (`--tfs-*`).
- `tfs:ready`, `tfs:filter`, `tfs:sort`, `tfs:render` events; `ready` promise; `destroy()`.
- Accessible tag autocomplete (ARIA combobox), `aria-sort`, `aria-busy`,
  `aria-current` pagination, keyboard operable "invert selection".
- Date range filters for `DataType: 'date'` categories.
- `<script type="text/x-tfs-template">` support for row templates.
- Options: `templateCompiler`, `templateRowSelector`, `keywordSearchDelay`,
  `slideDuration`, `tagMinChars`, `tagMaxItems`, `storageKeyPrefix`,
  `fixedTableLayout`, `busyClass`, `onError` and the wording options.

### Fixed
- Many bugs (favourites persistence, lost rows / sort order, async loading,
  XSS via the URL fragment, …) - listed in UPGRADING.md.

### Performance (headless Chrome, same data, v1 → v2)
- HTML mode, 5,000 rows: ready 2.9× faster, first keyword search ~97× faster,
  sort 7× faster.
- JSON mode, 20,000 rows: ready 2.5× faster.

## 1.1.0 / 1.0.0

jQuery plugin.

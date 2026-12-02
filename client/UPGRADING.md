# Upgrading from 1.x (jQuery) to 2.x

Version 2 is a rewrite without jQuery or any other dependency. **The HTML,
the option names, the URL format and the server requests are unchanged**, so
for most sites the upgrade is just swapping the script tags.

## 1. Swap the files

Remove all of these:

```
jquery.js
client/javascript/jsurl.js
client/javascript/jquery.simplemodal-1.4.5.js
client/javascript/js.cookies.js
client/javascript/awesomplete.js
client/javascript/doT.js
client/javascript/TableFilterSort.js
client/css/awesomplete.css
client/css/awesomplete.theme.css
client/css/TableFilterSort.css
client/css/TableFilterSort.theme.css
https://fonts.googleapis.com/icon?family=Material+Icons   (no longer needed)
```

and add:

```html
<link rel="stylesheet" href="…/table-filter-sort/dist/table-filter-sort.min.css">
<link rel="stylesheet" href="…/table-filter-sort/dist/table-filter-sort.theme.min.css"> <!-- optional -->
<script src="…/table-filter-sort/dist/table-filter-sort.min.js"></script>
```

### Silverstripe

In the controller / page that sets up the requirements (exact paths depend on
where you install the package - e.g. via `npm install` inside the module's
`client` folder, or by copying `dist/` into the module):

```php
use SilverStripe\View\Requirements;

// remove the old Requirements::javascript() calls for jQuery, jsurl, simplemodal,
// js.cookies, awesomplete, doT and TableFilterSort.js, and the old CSS, then:
Requirements::css('sunnysideup/table_filter_sort: client/dist/table-filter-sort.min.css');
Requirements::css('sunnysideup/table_filter_sort: client/dist/table-filter-sort.theme.min.css');
Requirements::javascript('sunnysideup/table_filter_sort: client/dist/table-filter-sort.min.js');
```

Keep outputting the `TableFilterSortVars.push({...})` snippet exactly as now -
it is picked up automatically (also when it runs after the library loads).

The `/tfs/` controller does not need changes: requests still send
`X-Requested-With: XMLHttpRequest`, bodies are encoded exactly like
`jQuery.param` (`cfi[Colour][0][vtm]=red`), and `start/`, `index/` and
`load/CODE/` are called as before.

## 2. Things that behave differently (all bug fixes)

| Area | v1 | v2 |
| --- | --- | --- |
| Favourites in localStorage | saved as `"a,b"` and never read back (always lost) | saved as JSON under `TFS_mfv_<favouritesParentPageID or path>` and restored |
| Fixed header | cloned the whole table and resized it on every scroll | real `<thead>` with `position: sticky`; the clone and its CSS are gone |
| Rows without a value in the sort column | disappeared from the table after sorting | kept (sorted as empty) |
| Third+ value of a category in one HTML row | silently dropped | kept |
| Clearing a filter in JSON mode | lost the current sort order | keeps it |
| Hidden identical column | removed the wrong header cell when a row had a `<th>` | removes the matching header |
| `?load=CODE` from the server | applied *before* the response arrived (did nothing) | applied when it arrives |
| "Show favourites" after loading saved favourites | form was rebuilt and the favourites filter lost | works |
| Enter in a filter text field | submitted the form and reloaded the page | ignored |
| Keyword field | only the last phrase was put back into the field | all phrases (`a, b`) |
| ` OR ` in keyword search | intended, but never worked | `red OR blue` = `red, blue` |
| Category labels | `replaceAll` bug: `my-field` stayed `my-field` | `my field` |
| Date filters | broken (`datetime-local`, no matching) | `<input type="date">` range filter for categories with `DataType: 'date'` (dd/mm/yyyy or ISO) |
| Numbers in a text column | turned into empty strings | kept |
| Page number after filtering / sorting | stayed in the URL | reset to page 1 |
| Several tables on one page | shared one state object and clashing IDs | fully independent |
| The `.tfs-more-entries` row count input | default selector only matched a `<select>` | matches `select` and `input` |
| Pressing the quick search | re-filtered on every keystroke | debounced (`keywordSearchDelay`, 150 ms) |

## 3. Security fixes

- Filter values from the URL `#fragment` were turned into HTML in a detached
  `<div>`, which runs `onerror` handlers - a crafted link could run script.
  Everything user/URL controlled is now escaped, and HTML→text conversion uses
  an inert `<template>`.
- The `#fragment` could set *any* option (e.g. `serverConnectionURL`). Only
  `cfi`, `cfc`, `cfx`, `csr` and `pge` are accepted now, and they are sanitised.
- The save/load modal only opens `http(s):` URLs returned by the server.
- `String.prototype.raw2safe / raw2attr / attr2raw` are no longer added to every
  string on your site.

## 4. Small API notes

- `jQuery(selector).tableFilterSort(options)` is gone. Use
  `TableFilterSort.init(selector, options)` (returns an array) or
  `new TableFilterSort(element, options)`.
- `TableFilterSortVars[i].myObject` still holds the instance and still has
  `getVar`, `setVar`, `gotoPage`, `reloadCurrentPage`, `reloadCurrentSelection`,
  `updateDataDictionaryForCategoryRow`, `updateMatchingRowsInDataDictionary` and
  `resetAll`. It is now the instance itself, so every other method is available too.
- Callbacks (`initFX1`, `endRowFX2`, …) receive the instance as argument and as `this`.
- `hasFormElements` now defaults to auto-detect (v1 defaulted to `false`, so
  editable cells never updated the filter unless you switched it on).
- New DOM events on the holder: `tfs:ready`, `tfs:filter`, `tfs:sort`, `tfs:render`.
- `millisecondsBetweenActionsShort` now only debounces form changes; renders
  are batched automatically.
- The table is no longer hidden (`table.hide`) while recalculating; the holder
  gets `tfs-busy` and the table `aria-busy="true"` instead.
- The modal is a native `<dialog class="tfs-modal">`; restyle
  `.simplemodal-*` rules as `.tfs-modal`, `.tfs-modal::backdrop`, `.tfs-modal-close`.

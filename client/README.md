# table-filter-sort

Fast, dependency-free **filtering, sorting, paging and favourites** for big HTML
tables. Primarily written for the [Silverstripe CMS](https://www.silverstripe.org/),
but works on any page.

- **No jQuery, no dependencies.** One 18 kB (gzip) script, or ES modules.
- **Two modes**: rows already in the page (*HTML mode*), or rows as JSON +
  a row template where only the visible page is ever rendered (*JSON mode*,
  great for tens of thousands of rows).
- Faceted filter form built automatically from your data: checkboxes,
  autocomplete tags, number / date ranges, keyword search, favourites.
- Filter, sort and page live in the URL, so links can be shared and the back
  button works. Filters and favourites can be saved on the server.
- Sticky filter bar and table header (pure CSS), themable with CSS variables,
  accessible (ARIA combobox, `aria-sort`, `aria-busy`, keyboard support).
- Drop-in replacement for v1: same HTML, same options, same URLs,
  same server requests. See [UPGRADING.md](UPGRADING.md).

## Install

```bash
npm install table-filter-sort
```

```js
import { TableFilterSort } from 'table-filter-sort';
import 'table-filter-sort/css';        // required
import 'table-filter-sort/theme.css';  // optional default look

const [table] = TableFilterSort.init('.tfs-holder', { visibleRowCount: 25 });
await table.ready;
```

Or without a bundler (this build auto-initialises `window.TableFilterSortVars`):

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/table-filter-sort@2/dist/table-filter-sort.min.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/table-filter-sort@2/dist/table-filter-sort.theme.min.css">
<script src="https://cdn.jsdelivr.net/npm/table-filter-sort@2/dist/table-filter-sort.min.js"></script>
<script>
    window.TableFilterSortVars = window.TableFilterSortVars || [];
    TableFilterSortVars.push({ mySelector: '.tfs-holder', visibleRowCount: 25 });
</script>
```

### Silverstripe

```php
Requirements::css('sunnysideup/table_filter_sort: client/dist/table-filter-sort.min.css');
Requirements::css('sunnysideup/table_filter_sort: client/dist/table-filter-sort.theme.min.css');
Requirements::javascript('sunnysideup/table_filter_sort: client/dist/table-filter-sort.min.js');
```

Keep outputting `TableFilterSortVars.push({...})` from your template / controller
as before. The script picks up every entry - also ones pushed after it loaded -
and stores the instance in `TableFilterSortVars[i].myObject`.

## Markup

Only `.tfs-holder` and the table are required; everything else is optional and
simply not used when it is missing.

```html
<main class="tfs-holder loading">
    <div class="loading-screen">loading ...</div>

    <div class="tfs-common-content-holder header-block" data-title="Common Info"></div>

    <div class="tfs-filter-form-holder header-block">
        <a href="#" class="tfs-open-filter-form">Create Filter</a>
        <input name="QuickKeyword" placeholder="Quick Search ..." aria-label="Quick search">
        <span class="tfs-current-search-holder" data-no-filter-text="No filter selected"></span>
        <span class="tfs-match-count-holder"><span class="match-row-number"></span> / <span class="total-row-number"></span></span>
        <span class="tfs-no-match-count-holder"><span class="total-row-number"></span> rows</span>
        <div class="tfs-filter-form-inner"></div>          <!-- the form is built in here -->
        <span class="tfs-clear"><a href="#">Clear Filter</a></span>
    </div>

    <table class="tfs-table">
        <thead>
            <tr>
                <th><a href="#" class="sortable" data-sort-field="Price" data-sort-direction="desc" data-sort-default="true">Price</a></th>
                <th>Colour</th>
            </tr>
        </thead>
        <tbody>
            <!-- HTML mode: your rows -->
            <tr class="tfstr" id="product-1">
                <td><span data-filter="Price">12.50</span></td>
                <td><span data-filter="Colour" class="dl">Red</span></td>   <!-- .dl = click to filter -->
            </tr>
        </tbody>
    </table>

    <p class="no-matches-message">No entries match your filter</p>
    <div class="tfs-more-entries"><span class="pagination"></span></div>
    <span class="total-showing-row-number"><input type="number" aria-label="rows per page"></span>
    <span class="min-row-number"></span> - <span class="max-row-number"></span>
</main>
```

- `data-filter="Category"` marks a value. Several elements with the same
  category in a row = several values (e.g. tags).
- Values that are the same in every row are moved into
  `.tfs-common-content-holder` (a collapsed, click-to-open box - see
  `commonContentOpen`) and their column is removed.
- Favourites: put `<a href="#" class="adf">♥</a>` in the rows and
  `<span class="filter-for-favourites"><a href="#">Show favourites</a></span>` anywhere.
- More details: `<a href="#" class="more">+</a>` toggles `.hidden` elements in its row.
- Editable cells: `input`, `select` and `textarea` with `data-filter` update the
  filter data when changed.

### JSON mode

Pass the rows as `rowRawData` and provide one row template
([doT](https://olado.github.io/doT/) syntax - the engine is built in). The
safest place for the template is a script tag, because its content is not
parsed as HTML:

```html
<script type="text/x-tfs-template">
    <tr class="tfstr" id="{{=it.RowID}}">
        <td><span data-filter="Price">{{=it.Price}}</span></td>
        <td>{{~it.Tags :tag}}<span data-filter="Tags" class="dl">{{=tag}}</span> {{~}}</td>
    </tr>
</script>
```

```js
TableFilterSortVars.push({
    mySelector: '.tfs-holder',
    rowRawData: {
        p1: { Price: 12.5, Colour: 'Red', Tags: ['new', 'sale'] },
        p2: { Price: 99, Colour: 'Blue', Tags: [] },
    },
});
```

Each value reaches the template as an array (`it.Price` is `[12.5]`), exactly
like v1. A single `<tr class="tfstr">` inside the `<tbody>` (v1 style) or a
`templateRow` option work too.

## Configuration

Every option, with its default and a comment, is in
**[`src/defaults.js`](src/defaults.js)** - grouped into behaviour, data,
server, callbacks, wording (translations), selectors, classes and state.
The most useful ones:

| Option | Default | |
| --- | --- | --- |
| `visibleRowCount` | `10` | rows per page (the visitor's choice is remembered) |
| `includeInFilter` / `excludeFromFilter` | `[]` | which categories get a filter, and their order |
| `maximumNumberOfFilterOptions` | `12` | more options than this → autocomplete instead of checkboxes |
| `maximumNumberOfNumericFilterOptions` | `5` | more numbers than this → `>` `<` range |
| `keywordToFilterFieldArray` | `[]` | a keyword that equals an option of these categories filters that category |
| `dataDictionary` | `{}` | per category: `Label`, `DataType` (`string` `number` `date` `boolean`), `CanFilter`, `CanSort` |
| `hasFixedTableHeader` / `sizeOfFixedHeader` | `true` / `0` | sticky filter bar + header, below a fixed site header of N px |
| `filtersParentPageID` / `favouritesParentPageID` | `''` | enable saving filters / favourites on the server |
| `serverConnectionURL` | `'/tfs/'` | the server endpoint |
| `keywordSearchDelay` | `150` | ms to wait while typing |
| `keywordIgnoreCategories` | `[]` | categories the keyword search does not look in, e.g. `['Branches', 'URL']` (still filterable and shown) |
| `keywordRanking` | `false` | order keyword results by how well they match (see below) |
| `keywordRankingWeights` | `{}` | `keywordRanking`: weight per category, e.g. `{ Name: 10, Tags: 6, Description: 2 }` |
| `keywordRankingOtherWeight` | `1` | `keywordRanking`: weight for categories not in `keywordRankingWeights` (`0` = ignore) |
| `templateCompiler` | built-in doT | any `(template) => (data) => html` |

#### Keyword ranking

With `keywordRanking: true`, a keyword search puts the best matches first instead of keeping
the current sort. Nothing is removed: the same rows match, only the order changes.
Each category gets points for how well it matches, times its weight:

| Match | Points |
| --- | --- |
| the whole value is the search (a module called "ai" for "ai") | 8 |
| a search word is a whole word | 3 |
| a search word starts a word ("map" in "maps") | 1.5 |
| a search word is only inside another word ("ai" in "email") | 0.25 |
| all words of a phrase next to each other | +1.5 |

Matches near the start of a value get up to 50% more, and an OR search scores as its best phrase.
Rows with the same score keep the current sort order. Clicking a sort link sorts the results
instead (the holder loses the `tfs-ranked` class and gets `tfs-rank-dismissed`); a new search ranks again,
and so does a "Best match first" button that is added next to the keyword field (or any element matching
`rankResetSelector`, if the page has its own). The button only shows while the results are sorted by a column.
`rankByBestMatch()` does the same from code. While ranked,
`myRowScores` holds the score of each matching row.

Any method can be replaced per instance by passing a function with the same
name, e.g. `{ makeFieldForForm(type, category, tabIndex, value) { … } }`.

### Theming

The theme uses CSS custom properties:

```css
.tfs-holder {
    --tfs-font-family: system-ui, sans-serif;
    --tfs-font-size: 15px;
    --tfs-header-block-bg: #003366;
    --tfs-table-head-bg: #1f5c99;
    --tfs-filter-bg: #2b2b40;
    --tfs-row-bg: #f4f4f4;
}
```

See the top of `css/table-filter-sort.theme.css` for the full list. Or skip the
theme and only load `table-filter-sort.css` (the bits it needs to work).

## API

```js
const table = new TableFilterSort(element, options);   // or TableFilterSort.init(selector, options)
await table.ready;                                      // resolves after the first render

table.gotoPage(2);                  // 0 based
table.setVar('visibleRowCount', 50).reloadCurrentSelection();
table.cfi = { Colour: [{ vtm: 'red' }] };  table.createFilterForm(); table.runCurrentFilter();
table.csr = { sct: 'Price', sdi: 'asc' };  table.runCurrentSort();
table.resetAll();                   // clear the filter
table.toggleFilterForm(true);       // open the filter form
table.toggleFavouritesFilter();     // show only favourites / show all
table.updateDataDictionaryForCategoryRow('Stock', 'p1', 0);
table.currentURL();                 // shareable link for the current view
table.destroy();
```

Events (they bubble, `event.detail.instance` is the table):

```js
document.addEventListener('tfs:render', (e) => console.log(e.detail.matchCount, e.detail.visible));
// also: tfs:ready, tfs:filter (detail.cfi), tfs:sort (detail.csr)
```

The v1 callbacks (`initFX1`, `initFX2`, `startRowFX1/2`, `endRowFX1/2`,
`moreDetailsFX`) still work and receive the instance.

## Server

When `filtersParentPageID` / `favouritesParentPageID` are set, the
`.tfs-save-and-load` links talk to `serverConnectionURL`:

| Request | When | Expects |
| --- | --- | --- |
| `POST {url}start/` (`cfi`, `csr`, … + `ParentPageID`, form encoded) | save | a URL to show in a modal `<iframe>` |
| `POST {url}index/` (`ParentPageID`) | load | a URL to show in a modal `<iframe>` |
| `GET {url}load/{code}/` | page opened with `?load={code}` | JSON `{ "Data": "<json string of the state>" }` |

Requests send `X-Requested-With: XMLHttpRequest` and use PHP-style nested form
fields (`cfi[Colour][0][vtm]=red`), exactly like jQuery did.

## Performance

Headless Chrome, same data and markup, v1 (jQuery) vs v2 - median of 3 runs,
times in ms until the screen shows the result:

| | rows | v1 | v2 | |
| --- | ---: | ---: | ---: | ---: |
| HTML mode - ready | 5,000 | 2,095 | 715 | 2.9× |
| HTML mode - first keyword search | 5,000 | 11,823 | 122 | 97× |
| HTML mode - next keyword search | 5,000 | 367 | 103 | 3.6× |
| HTML mode - sort | 5,000 | 505 | 70 | 7.2× |
| HTML mode - next page | 5,000 | 374 | 80 | 4.7× |
| JSON mode - ready | 20,000 | 836 | 328 | 2.5× |
| JSON mode - sort | 20,000 | 44 | 18 | 2.4× |
| JSON mode - next page | 20,000 | 30 | 6 | 5× |

Download: v1 needed jQuery + 6 scripts (~51 kB gzip); v2 is one 18 kB file.

What makes it fast: values are normalised once and cached per row, matching
uses `Set`s instead of `indexOf` loops, only rows whose state changed are
touched, renders are batched into one, there is no cloned header to keep in
sync on scroll (the scroll listener is passive and throttled to one per frame),
and HTML is only parsed when a value actually contains `<` or `&`.

## Browser support

All evergreen browsers (Chrome/Edge 90+, Firefox 90+, Safari 15+). Uses
`<dialog>`, `position: sticky`, `ResizeObserver` and `fetch` - no polyfills.

JSON mode compiles the row template with `new Function` (as doT always did),
so a strict Content-Security-Policy needs `'unsafe-eval'` there, or pass your
own `templateCompiler`.

## Development

```bash
npm install
npm test          # vitest + jsdom, incl. byte-for-byte compatibility tests against v1's doT, JSURL and jQuery.param
npm run build     # dist/
npm run size      # bundle sizes
npm run demo      # build, then open http://localhost:3000/demo/
```

### Publishing

```bash
npm version major   # or minor / patch
npm publish         # runs the tests and the build first
```

or push a `v*` tag and let `.github/workflows/ci.yml` publish it (add an
`NPM_TOKEN` secret to the repository first).

## Licence

ISC. Includes modernised ports of JSURL and the doT compiler (both MIT) - see [LICENSE](LICENSE).

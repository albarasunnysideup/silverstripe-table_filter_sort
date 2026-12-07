/**
 * ALL configuration lives here.
 *
 * Every option keeps its v1 name, so the `TableFilterSortVars` that your
 * Silverstripe templates already output keep working unchanged.
 *
 * Pass any of these as the second argument to `new TableFilterSort(el, options)`
 * or inside a `TableFilterSortVars.push({ mySelector: '...', ... })` entry.
 *
 * `createDefaults()` returns a fresh object each time so instances never
 * share mutable state.
 */
import { compileTemplate } from './lib/template.js';

export function createDefaults() {
    return {
        // ------------------------------------------------------------------
        // BEHAVIOUR
        // ------------------------------------------------------------------

        /** log timings and state to the console */
        debug: false,
        /** also run console.profile() around each step (needs `debug`) */
        profile: false,
        /** show this many rows per page (user's choice is remembered in localStorage) */
        visibleRowCount: 10,
        /** switch a filter from checkboxes to a tag/autocomplete field above this many options */
        maximumNumberOfFilterOptions: 12,
        /** ... and for numbers, switch to a "> <" range above this many options */
        maximumNumberOfNumericFilterOptions: 5,
        /** columns whose value is identical in every row are moved into the "common content" box - skipped above this many rows */
        maximumRowsForHideIdentical: 5000,
        /** common content box: false = collapsed (click to open), true = open, 'always' = not collapsible (v1 style) */
        commonContentOpen: false,
        /** categories shown in the filter form, in this order (empty = all filterable ones) */
        includeInFilter: [],
        /** categories never shown in the filter form */
        excludeFromFilter: [],
        /** keyword search phrases that exactly match an option of these categories become a filter on that category */
        keywordToFilterFieldArray: [],
        /** show the keyword search field */
        hasKeywordSearch: true,
        /** null = auto-detect (true when rows contain `favouriteLinkSelector` links) */
        hasFavourites: null,
        /** null = auto-detect (true when rows contain editable inputs with a data-filter attribute) */
        hasFormElements: null,
        /** keep the filter bar and the table header stuck to the top of the screen while scrolling */
        hasFixedTableHeader: true,
        /** height (px) of a fixed site header that the sticky table header should sit below */
        sizeOfFixedHeader: 0,
        /** scroll the page to the top of the table after paging / filtering (when the filter form is closed) */
        scrollToTopAtPageOpening: true,
        /** open the filter form straight after loading */
        startWithOpenFilter: false,
        /** force `table-layout: fixed` on the table (v1 always did) */
        fixedTableLayout: true,
        /** debounce (ms) for filter form changes (renders themselves are batched automatically) */
        millisecondsBetweenActionsShort: 20,
        /** debounce (ms) for "rows per page" input and scroll-after-render */
        millisecondsBetweenActionsLong: 300,
        /** categories the keyword search does not look in, e.g. ['Branches', 'URL'] (they can still be filtered and shown) */
        keywordIgnoreCategories: [],
        /** debounce (ms) while typing in a keyword field */
        keywordSearchDelay: 150,
        /**
         * order keyword search results by how well they match (best first) instead of by the current sort.
         * Clicking a sort link still sorts the results; a new search ranks them again.
         */
        keywordRanking: false,
        /** keywordRanking: weight per category, e.g. { Name: 10, Tags: 6, Description: 2 } */
        keywordRankingWeights: {},
        /** keywordRanking: weight for categories not listed in keywordRankingWeights (0 = ignore them) */
        keywordRankingOtherWeight: 1,
        /** duration (ms) of open/close animations, 0 = none (reduced-motion users never get animations) */
        slideDuration: 200,
        /** min characters before the tag autocomplete suggests anything */
        tagMinChars: 2,
        /** max suggestions in the tag autocomplete */
        tagMaxItems: 10,
        /** order matters: object and array are left out */
        validDataTypes: ['date', 'number', 'boolean', 'string'],
        /** prefix for localStorage keys */
        storageKeyPrefix: 'TFS_',

        // ------------------------------------------------------------------
        // DATA (JSON mode)
        // ------------------------------------------------------------------

        /** rows as { rowID: { Category: value|[values] } } - providing this switches on JSON mode */
        rowRawData: null,
        /** map of short keys used in rowRawData to their real category names, e.g. { c: 'Colour' } */
        rawDataFieldKey: null,
        /** doT template for one row (JSON mode). Empty = read from the page (see templateRowSelector / the single tbody row) */
        templateRow: '',
        /** pre-compiled template function `(it) => html` (optional) */
        templateRowCompiled: null,
        /** template compiler (default: built-in doT 1.1.1 compatible). Swap in any `(string) => (data) => html` */
        templateCompiler: compileTemplate,
        /**
         * Where to find the row template in the page. A <script type="text/x-tfs-template"> is best:
         * its content is not parsed as HTML, so `&&`, `<` etc. in template code survive intact.
         */
        templateRowSelector: 'script[type="text/x-tfs-template"], template[data-tfs-row-template]',
        /** value to show for missing data */
        placeholderValue: 'N/A',
        /**
         * Per category settings, e.g.
         *   { Price: { Label: 'Price (NZD)', DataType: 'number', CanFilter: true, CanSort: true } }
         * Unset keys are worked out from the data.
         */
        dataDictionary: {},

        // ------------------------------------------------------------------
        // SERVER (saving / loading filters and favourites)
        // ------------------------------------------------------------------

        /** base URL of the Silverstripe controller (gets start/ index/ load/CODE/ appended) */
        serverConnectionURL: '/tfs/',
        /** code shared by all pages that share the same saved filters ('' = no filter saving) */
        filtersParentPageID: '',
        /** code shared by all pages that share the same favourites ('' = no favourites saving) */
        favouritesParentPageID: '',
        /** which state is applied on load ({ cfi, csr, mfv, pge }) */
        serverDataToApply: { cfi: true, csr: true, mfv: true },

        // ------------------------------------------------------------------
        // CALLBACKS - each receives the instance as its only argument
        // (you can also listen to the tfs:ready / tfs:filter / tfs:sort /
        //  tfs:render DOM events on the holder element)
        // ------------------------------------------------------------------

        initFX1: null,
        initFX2: null,
        startRowFX1: null,
        startRowFX2: null,
        endRowFX1: null,
        endRowFX2: null,
        moreDetailsFX: null,
        /** (message, error) => void - default shows an alert() */
        onError: null,

        // ------------------------------------------------------------------
        // WORDING (translate here)
        // ------------------------------------------------------------------

        greaterThanLabel: '&gt; ',
        lowerThanLabel: '&lt; ',
        keywordPlaceholder: 'separate phrases by comma',
        favouritesFilterLabel: '❤ ❤ ❤',
        inverseSelectionHTML: '<i class="material-icons">flip</i>',
        inverseSelectionTitle: 'invert selection',
        excludeSelectionHTML: '<i class="material-icons">block</i>',
        excludeSelectionTitle: 'exclude the selection (instead of must have)',
        /** shown in the "current filter" summary in front of excluded values */
        excludedSummaryLabel: 'not',
        modalCloseLabel: 'close',
        errorMessage: 'ERROR!',
        loadErrorMessage: 'Error - trying it again ...',
        paginationLabel: 'Pagination',
        /** heading of the common content box when it has no data-title attribute */
        commonContentLabel: 'Common info',

        // ------------------------------------------------------------------
        // SELECTORS - where things are in your HTML
        // ------------------------------------------------------------------

        tableSelector: 'table.tfs-table',
        rowSelector: 'tbody > tr.tfstr',
        filterFormHolderSelector: '.tfs-filter-form-holder',
        filterFormInnerSelector: '.tfs-filter-form-inner',
        matchRowCountSelector: '.match-row-number',
        minRowSelector: '.min-row-number',
        maxRowSelector: '.max-row-number',
        totalRowCountSelector: '.total-row-number',
        visibleRowCountSelector: '.total-showing-row-number select, .total-showing-row-number input',
        paginationSelector: '.pagination',
        filteredCountHolder: '.tfs-match-count-holder',
        unfilteredCountHolder: '.tfs-no-match-count-holder',
        moreRowEntriesSelector: '.tfs-more-entries',
        quickKeywordFilterSelector: 'input[name="QuickKeyword"]',
        sortLinkSelector: 'a.sortable',
        showMoreDetailsSelector: '.more',
        moreDetailsSelector: '.hidden',
        favouriteLinkSelector: 'a.adf',
        showFavouritesSelector: '.filter-for-favourites a',
        /** attribute marking filterable / sortable values in a row */
        filterItemAttribute: 'data-filter',
        /** attribute caching the value of an input in a row */
        inputValueDataAttribute: 'data-tfsvalue',

        // ------------------------------------------------------------------
        // CLASSES - added / read by the script
        // ------------------------------------------------------------------

        loadingClass: 'loading',
        busyClass: 'tfs-busy',
        fixedHeaderClass: 'fixed-header',
        filterInUseClass: 'tfs-filter-in-use',
        filterNotInUseClass: 'tfs-filter-not-in-use',
        filterIsOpenClass: 'filter-is-open',
        hasFilterClass: 'tfs-has-filter',
        doesNotHaveFilterClass: 'tfs-does-not-have-filter',
        hasFavouritesClass: 'tfs-has-favourites',
        hasFavouritesInFilterClass: 'tfs-has-favourites-in-filter',
        commonContentHolderClass: 'tfs-common-content-holder',
        noMatchMessageClass: 'no-matches-message',
        showClass: 'show',
        hideClass: 'hide',
        matchClass: 'match',
        notMatchClass: 'no-match',
        openedClass: 'opened',
        directLinkClass: 'dl',
        selectedFilterItem: 'dl-on',
        favouriteClass: 'fav',
        currentSearchFilterClass: 'tfs-current-search-holder',
        openAndCloseFilterFormClass: 'tfs-open-filter-form',
        saveAndLoadClass: 'tfs-save-and-load',
        clearFilterClass: 'tfs-clear',
        sectionFilterClassAppendix: 'Filter',
        filterOptionsHolderClass: 'tfs-filter-form-options',
        filterGroupClass: 'tfs-filter-column',
        groupLabelClass: 'tfs-group-label',
        inverseSelectionFilterClass: 'inverse-selection',
        excludeSelectionFilterClass: 'exclude-selection',
        excludingClass: 'excluding',
        sortAscClass: 'sort-asc',
        sortDescClass: 'sort-desc',
        /** on the holder while keyword results are in ranked order (keywordRanking) */
        rankedClass: 'tfs-ranked',
        /** on the holder while a keyword search is sorted by a column instead of ranked (keywordRanking) */
        rankDismissedClass: 'tfs-rank-dismissed',
        /** keywordRanking: clicking an element matching this puts ranked order back (a button is added next to the keyword field when the page has none) */
        rankResetSelector: '.tfs-rank-reset',
        rankResetLabel: 'Best match first',
        rankResetTitle: 'Order the results by how well they match your search',

        // ------------------------------------------------------------------
        // STATE - normally set from the URL / server, but you can preset it
        // ------------------------------------------------------------------

        /** current filter: { Colour: [{ ivl: 'Red', vtm: 'red' }], Price: [{ gt: 10, lt: 99 }] } */
        cfi: {},
        /** reserved: categories that are OR instead of AND (kept in URLs for compatibility) */
        cfc: [],
        /** categories where the selected values are excluded instead of required: { Colour: true } */
        cfx: {},
        /** current sort: { sct: 'Price', sdi: 'asc' | 'desc' } */
        csr: {},
        /** current page (0 based) */
        pge: 0,
        /** favourite row IDs */
        mfv: [],
        /** state written to the URL #fragment */
        filterAndSortVariables: ['cfi', 'cfc', 'cfx', 'csr', 'pge'],
        /** state saved with favourites */
        favouritesVariables: ['mfv'],
    };
}

/** Options that are callbacks (called with the instance). */
export const CALLBACKS = ['initFX1', 'initFX2', 'startRowFX1', 'startRowFX2', 'endRowFX1', 'endRowFX2', 'moreDetailsFX'];

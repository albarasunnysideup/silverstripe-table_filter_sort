// Type definitions for table-filter-sort 2.x

export type DataType = 'string' | 'number' | 'date' | 'boolean' | 'object' | '';

export interface CategoryDefinition {
    /** heading shown in the filter form (HTML allowed) */
    Label?: string;
    CanFilter?: boolean | null;
    CanSort?: boolean | null;
    DataType?: DataType;
    /** all distinct values (filled in automatically) */
    Options?: Array<string | number | boolean>;
    /** values per row ID (filled in automatically) */
    Values?: Record<string, unknown[]>;
    IsEditable?: boolean | null;
}

export interface FilterValue {
    /** value to match (lower case) */
    vtm?: string | number;
    /** value as shown to the user */
    ivl?: string | number;
    /** greater than or equal (number / date ranges) */
    gt?: string | number;
    /** lower than or equal (number / date ranges) */
    lt?: string | number;
}

export type CurrentFilter = Record<string, FilterValue[]>;

export interface CurrentSort {
    /** category to sort by */
    sct?: string;
    /** direction */
    sdi?: 'asc' | 'desc';
}

export type InstanceCallback = (instance: TableFilterSort) => void;

export interface TableFilterSortOptions {
    /** used by TableFilterSortVars / autoInit only */
    mySelector?: string;

    // behaviour
    debug?: boolean;
    profile?: boolean;
    visibleRowCount?: number;
    maximumNumberOfFilterOptions?: number;
    maximumNumberOfNumericFilterOptions?: number;
    maximumRowsForHideIdentical?: number;
    /** common content box: false = collapsed, true = open, 'always' = not collapsible */
    commonContentOpen?: boolean | 'always';
    includeInFilter?: string[];
    excludeFromFilter?: string[];
    keywordToFilterFieldArray?: string[];
    hasKeywordSearch?: boolean;
    hasFavourites?: boolean | null;
    hasFormElements?: boolean | null;
    hasFixedTableHeader?: boolean;
    sizeOfFixedHeader?: number;
    scrollToTopAtPageOpening?: boolean;
    startWithOpenFilter?: boolean;
    fixedTableLayout?: boolean;
    millisecondsBetweenActionsShort?: number;
    millisecondsBetweenActionsLong?: number;
    keywordSearchDelay?: number;
    /** categories the keyword search does not look in */
    keywordIgnoreCategories?: string[];
    /** order keyword search results by match score, best first */
    keywordRanking?: boolean;
    /** keywordRanking: weight per category */
    keywordRankingWeights?: Record<string, number>;
    /** keywordRanking: weight for categories not in keywordRankingWeights */
    keywordRankingOtherWeight?: number;
    slideDuration?: number;
    tagMinChars?: number;
    tagMaxItems?: number;
    validDataTypes?: string[];
    storageKeyPrefix?: string;

    // data (JSON mode)
    rowRawData?: Record<string, Record<string, unknown>> | null;
    rawDataFieldKey?: Record<string, string> | null;
    templateRow?: string;
    templateRowCompiled?: ((data: Record<string, unknown>) => string) | null;
    templateCompiler?: (template: string) => (data: Record<string, unknown>) => string;
    templateRowSelector?: string;
    placeholderValue?: string;
    dataDictionary?: Record<string, CategoryDefinition>;

    // server
    serverConnectionURL?: string;
    filtersParentPageID?: string;
    favouritesParentPageID?: string;
    serverDataToApply?: Partial<Record<'cfi' | 'csr' | 'mfv' | 'pge', boolean>>;

    // callbacks
    initFX1?: InstanceCallback | null;
    initFX2?: InstanceCallback | null;
    startRowFX1?: InstanceCallback | null;
    startRowFX2?: InstanceCallback | null;
    endRowFX1?: InstanceCallback | null;
    endRowFX2?: InstanceCallback | null;
    moreDetailsFX?: InstanceCallback | null;
    onError?: ((message: string, error: unknown) => void) | null;

    // wording
    greaterThanLabel?: string;
    lowerThanLabel?: string;
    keywordPlaceholder?: string;
    favouritesFilterLabel?: string;
    inverseSelectionHTML?: string;
    inverseSelectionTitle?: string;
    excludeSelectionHTML?: string;
    excludeSelectionTitle?: string;
    excludedSummaryLabel?: string;
    modalCloseLabel?: string;
    errorMessage?: string;
    loadErrorMessage?: string;
    paginationLabel?: string;
    commonContentLabel?: string;

    // selectors
    tableSelector?: string;
    rowSelector?: string;
    filterFormHolderSelector?: string;
    filterFormInnerSelector?: string;
    matchRowCountSelector?: string;
    minRowSelector?: string;
    maxRowSelector?: string;
    totalRowCountSelector?: string;
    visibleRowCountSelector?: string;
    paginationSelector?: string;
    filteredCountHolder?: string;
    unfilteredCountHolder?: string;
    moreRowEntriesSelector?: string;
    quickKeywordFilterSelector?: string;
    sortLinkSelector?: string;
    showMoreDetailsSelector?: string;
    moreDetailsSelector?: string;
    favouriteLinkSelector?: string;
    showFavouritesSelector?: string;
    filterItemAttribute?: string;
    inputValueDataAttribute?: string;

    // classes
    loadingClass?: string;
    busyClass?: string;
    fixedHeaderClass?: string;
    filterIsOpenClass?: string;
    hasFilterClass?: string;
    doesNotHaveFilterClass?: string;
    hasFavouritesClass?: string;
    hasFavouritesInFilterClass?: string;
    commonContentHolderClass?: string;
    noMatchMessageClass?: string;
    showClass?: string;
    hideClass?: string;
    matchClass?: string;
    notMatchClass?: string;
    openedClass?: string;
    directLinkClass?: string;
    selectedFilterItem?: string;
    favouriteClass?: string;
    currentSearchFilterClass?: string;
    openAndCloseFilterFormClass?: string;
    saveAndLoadClass?: string;
    clearFilterClass?: string;
    sectionFilterClassAppendix?: string;
    filterOptionsHolderClass?: string;
    filterGroupClass?: string;
    groupLabelClass?: string;
    inverseSelectionFilterClass?: string;
    excludeSelectionFilterClass?: string;
    excludingClass?: string;
    sortAscClass?: string;
    sortDescClass?: string;
    rankedClass?: string;
    rankDismissedClass?: string;
    rankResetSelector?: string;
    rankResetLabel?: string;
    rankResetTitle?: string;

    // state
    cfi?: CurrentFilter;
    cfc?: string[];
    /** categories whose selected values are excluded instead of required, e.g. `{ Colour: true }` */
    cfx?: Record<string, boolean>;
    csr?: CurrentSort;
    pge?: number;
    mfv?: string[];
    filterAndSortVariables?: string[];
    favouritesVariables?: string[];

    /** any method of TableFilterSort can be overridden by passing a function of the same name */
    [method: string]: unknown;
}

export interface RenderEventDetail {
    instance: TableFilterSort;
    matchCount: number;
    visible: string[];
    page: number;
    pageCount: number;
}

declare global {
    interface HTMLElementEventMap {
        'tfs:ready': CustomEvent<{ instance: TableFilterSort }>;
        'tfs:render': CustomEvent<RenderEventDetail>;
        'tfs:filter': CustomEvent<{ instance: TableFilterSort; cfi: CurrentFilter; matchCount: number }>;
        'tfs:sort': CustomEvent<{ instance: TableFilterSort; csr: CurrentSort }>;
    }
    interface Window {
        TableFilterSort?: typeof TableFilterSort;
        TableFilterSortVars?: Array<TableFilterSortOptions & { myObject?: TableFilterSort; myObjects?: TableFilterSort[] }>;
    }
}

export class TableFilterSort {
    constructor(holder: Element | string, options?: TableFilterSortOptions);

    static init: typeof init;
    static autoInit: typeof autoInit;
    static createDefaults: typeof createDefaults;
    static compileTemplate: typeof compileTemplate;
    static version: string;

    /** resolves after the first render */
    readonly ready: Promise<TableFilterSort>;
    readonly myTableHolder: HTMLElement;
    readonly myTable: HTMLTableElement;
    readonly useJSON: boolean;
    dataDictionary: Record<string, Required<CategoryDefinition>>;
    cfi: CurrentFilter;
    csr: CurrentSort;
    pge: number;
    mfv: string[];
    visibleRowCount: number;
    myRowsTotalCount: number;
    myRowsSorted: string[];
    myRowsMatching: string[];
    myRowsVisible: string[];
    /** score per matching row while keyword results are ranked (keywordRanking), otherwise null */
    myRowScores: Map<string, number> | null;

    // v1 API
    getVar<T = unknown>(name: string): T;
    setVar(name: string, value: unknown): this;
    reloadCurrentPage(): this;
    gotoPage(page: number | string, force?: boolean): this;
    reloadCurrentSelection(): this;
    updateDataDictionaryForCategoryRow(category: string, rowID: string, newValue: unknown): this;
    updateMatchingRowsInDataDictionary(category: string, newValue: unknown): this;
    resetAll(): this;

    // extras
    runCurrentFilter(): this;
    /** back to ranked order (best match first) for the current keyword search (keywordRanking) */
    rankByBestMatch(): this;
    runCurrentSort(): this;
    toggleFilterForm(open?: boolean): Promise<this>;
    toggleFavouritesFilter(forceOn?: boolean): this;
    addDirectlyToFilter(category: string, lowerCaseValue: string, alwaysTurnOn?: boolean): this;
    currentURL(): string;
    hasFilter(): boolean;
    destroy(): void;
}

export function init(target: string | Element | Iterable<Element>, options?: TableFilterSortOptions): TableFilterSort[];
export function autoInit(globalName?: string): void;
export function createDefaults(): Required<TableFilterSortOptions>;
export function compileTemplate(template: string, def?: object): (data: Record<string, unknown>) => string;
export const JSURL: {
    stringify(value: unknown): string | undefined;
    parse(value: string): unknown;
    tryParse<T>(value: string, fallback: T): unknown | T;
};
export const version: string;
export default TableFilterSort;

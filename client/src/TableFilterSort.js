/**
 * TableFilterSort - filter, sort, page and favourite rows of a big HTML table.
 *
 * Two modes:
 *  - HTML mode: the rows are in the page; values are read from elements with
 *    a `data-filter="Category"` attribute.
 *  - JSON mode: pass `rowRawData` + a doT row template; only the visible page
 *    of rows is ever rendered (best for thousands of rows).
 *
 * Every method can be overridden per instance by passing a function with the
 * same name in the options (just like v1, where options were merged into the
 * plugin object).
 */
import { createDefaults } from './defaults.js';
import {
    qs,
    qsa,
    byAttr,
    on,
    escapeHtml,
    htmlToText,
    fragmentFromHTML,
    isShown,
    hide,
    toggle,
    slide,
    documentTop,
    isOnScreen,
} from './lib/dom.js';
import {
    isEmptyValue,
    findDataTypeOfValue,
    validateValue as coerce,
    joinRecursively,
    parseDate,
    comparatorFor,
    compareStrings,
    toNumber,
} from './lib/values.js';
import { stringify as jsurlStringify, tryParse as jsurlTryParse } from './lib/jsurl.js';
import { postForm, getJSON } from './lib/http.js';
import { openIframeModal } from './lib/modal.js';
import { Autocomplete } from './lib/autocomplete.js';
import { readJSON, writeJSON } from './lib/storage.js';
import { normaliseForRanking, rowScore } from './lib/ranking.js';

const own = (obj, key) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);
/** undo an inline `display: none` (like jQuery.show for elements CSS does not hide) */
const unhide = (el) => {
    if (el.style.display === 'none') el.style.display = '';
};
const FORM_ELEMENTS = 'input, select, textarea';
const FAVOURITE_FILTER = () => [{ vtm: 'on', ivl: 'on' }];

let instanceCount = 0;

export class TableFilterSort {
    /**
     * @param {Element|string} holder  the `.tfs-holder` element (or a selector)
     * @param {object} [options]       see src/defaults.js
     */
    constructor(holder, options = {}) {
        const element = typeof holder === 'string' ? document.querySelector(holder) : holder;
        if (!(element instanceof Element)) {
            throw new Error(`TableFilterSort: holder "${holder}" not found`);
        }
        if (element.tableFilterSort instanceof TableFilterSort) {
            return element.tableFilterSort; // already initialised
        }

        Object.assign(this, createDefaults());
        Object.keys(options).forEach((key) => {
            if (options[key] !== undefined && key !== 'myObject' && key !== 'myObjects') {
                this[key] = options[key];
            }
        });
        // copy, so we never mutate the caller's dictionary
        const dd = {};
        Object.keys(this.dataDictionary || {}).forEach((category) => {
            dd[category] = { ...this.dataDictionary[category] };
        });
        this.dataDictionary = dd;
        this.cfi = { ...this.cfi };
        this.cfx = { ...this.cfx };
        this.csr = { ...this.csr };
        this.mfv = [...this.mfv];
        this.serverDataToApply = { ...this.serverDataToApply };

        this.holderNumber = instanceCount;
        this.idPrefix = instanceCount === 0 ? 'TFS_' : `TFS${instanceCount}_`;
        instanceCount += 1;

        this.myTableHolder = element;
        element.tableFilterSort = this;

        // internals
        this.canPushState = false;
        this.urlToLoad = '';
        this.baseURL = '';
        this.useJSON = false;
        this.sfr = 0;
        this.myRowsTotalCount = 0;
        this.myRowsSorted = [];
        this.myRowsMatching = [];
        this.myRowsVisible = [];
        this.myRows = [];
        this.hasFavouritesSaving = false;
        this.hasFilterSaving = false;
        this.fixedTableHeaderIsOn = null;
        this.windowTimeoutStore = {};
        this._offs = [];
        this._keyCache = {};
        this._rankTextCache = new Map();
        /** rows in ranked order while a keyword search is ranked (null = use the current sort) */
        this._rankedRows = null;
        /** score per matching row while ranked (Map rowID => score), for debugging and themes */
        this.myRowScores = null;
        /** the keyword search the visitor re-sorted by clicking a sort link (not ranked again until it changes) */
        this._rankingDismissedFor = null;
        this._optionSets = {};
        this._dirtyOptions = new Set();
        this._rowElements = new Map();
        this._shown = new Map();
        this._matched = new Map();
        this._allRowIDs = new Set();
        this._autocompletes = [];
        this._usedIds = new Set();
        this._readyResolved = false;
        this._renderPending = false;
        this.ready = new Promise((resolve) => {
            this._resolveReady = resolve;
        });

        this.init();
    }

    // =====================================================================
    // STARTUP
    // =====================================================================

    init() {
        this.myTableHolder.classList.add(this.loadingClass);
        this.setHTMLAndTemplateRow();
        this.collectRows();
        this.whatIsIncluded();

        if (this.myRowsTotalCount === 0) {
            this.myTableHolder.classList.remove(this.loadingClass);
            this._markReady();
            return this;
        }
        this._call('initFX1');
        this._setText(this.matchRowCountSelector, '...');
        // let the browser paint the loading screen before the heavy lifting
        this.windowTimeoutStoreSetter('init', () => this.initData(), this.millisecondsBetweenActionsShort);
        return this;
    }

    initData() {
        try {
            // COLLECT AND FIX
            this.turnHTMLIntoJSON();
            this.dataSampling();
            this.filterItemCollector();
            this.dataDictionaryCollector();
            this.hideIdenticalCols();
            this.findDefaultSort();

            // LISTENERS
            this.fixTableHeaderListener();
            this.setupFilterFormListeners();
            this.setupSortListeners();
            this.paginationListeners();
            this.setupMoreDetailsListener();
            this.openServerModalWindowListener();
            this.favouriteLinkListener();
            this.directFilterLinkListener();
            this.formElementsListener();
            this.addURLChangeListener();

            // STATE: local storage, then #fragment, then ?load=CODE from the server
            this.retrieveLocalCookie();
            this.retrieveDataFromFragment();
            this.retrieveDataFromGetVar();
            this.retrieveDataFromServer();
            if (!this._renderPending) {
                this.reloadCurrentPage();
            }
        } catch (error) {
            this.myTableHolder.classList.remove(this.loadingClass);
            throw error;
        }

        this.myTableHolder.classList.remove(this.loadingClass);
        this.fixTableHeader();
        this._call('initFX2');
        this.canPushState = true;
        if (this.startWithOpenFilter) {
            this.windowTimeoutStoreSetter('openFilter', () => this.toggleFilterForm(true), 300);
        }
    }

    setHTMLAndTemplateRow() {
        this.profileStarter('setHTMLAndTemplateRow');
        const holder = this.myTableHolder;
        if (this.rowRawData !== null && typeof this.rowRawData === 'object') {
            this.useJSON = true;
        }
        // missing optional parts are replaced by detached elements, so the
        // rest of the code never needs null checks
        this.myFilterFormHolder = qs(holder, this.filterFormHolderSelector) || document.createElement('div');
        this.myFilterFormInner =
            qs(this.myFilterFormHolder, this.filterFormInnerSelector) || document.createElement('div');
        this.myTable = qs(holder, this.tableSelector);
        if (!this.myTable) {
            throw new Error(`TableFilterSort: no table matching "${this.tableSelector}"`);
        }
        this.myTableHead = this.myTable.tHead || document.createElement('thead');
        this.myTableBody = this.myTable.tBodies[0] || this.myTable.appendChild(document.createElement('tbody'));

        if (this.useJSON) {
            if (!this.templateRow && typeof this.templateRowCompiled !== 'function') {
                const source = qs(holder, this.templateRowSelector);
                if (source) {
                    this.templateRow = source.nodeName === 'TEMPLATE' ? source.innerHTML : source.textContent;
                } else if (qsa(this.myTable, this.rowSelector).length === 1) {
                    this.buildTemplateRow();
                }
            }
            if (this.templateRow && typeof this.templateRowCompiled !== 'function') {
                this.templateRowCompiled = this.templateCompiler(this.templateRow);
            }
            if (typeof this.templateRowCompiled !== 'function') {
                throw new Error('TableFilterSort: JSON mode (rowRawData) needs a row template');
            }
        }
        if (this.fixedTableLayout) {
            this.myTable.style.tableLayout = 'fixed';
        }
        this.baseURL = `${window.location.origin}${window.location.pathname}${window.location.search}`;
        this.profileEnder('setHTMLAndTemplateRow');
    }

    /** read the row IDs (and in HTML mode the row elements) */
    collectRows() {
        this.profileStarter('collectRows');
        this._rowElements.clear();
        if (this.useJSON) {
            this.myRowsSorted = Object.keys(this.rowRawData);
            this.myTableBody.textContent = '';
            this.myRows = [];
        } else {
            this.myRows = qsa(this.myTable, this.rowSelector);
            this.myRowsSorted = this.myRows.map((row, i) => {
                if (!row.id) row.id = `tfs-row-${i}`;
                this._rowElements.set(row.id, row);
                // hide everything up front (cheap layout); the first render shows one page
                row.classList.add(this.hideClass);
                row.classList.remove(this.showClass);
                this._shown.set(row.id, false);
                return row.id;
            });
        }
        this._allRowIDs = new Set(this.myRowsSorted);
        this.myRowsTotalCount = this.myRowsSorted.length;
        this.profileEnder('collectRows');
    }

    whatIsIncluded() {
        const removeSaveAndLoad = (type) =>
            qsa(this.myTableHolder, `.${this.saveAndLoadClass}.${type}`).forEach((el) => el.remove());

        this.hasFavouritesSaving = typeof this.favouritesParentPageID === 'string' && this.favouritesParentPageID !== '';
        if (!this.hasFavouritesSaving) removeSaveAndLoad('favourites');

        this.hasFilterSaving = typeof this.filtersParentPageID === 'string' && this.filtersParentPageID !== '';
        if (!this.hasFilterSaving) removeSaveAndLoad('filters');

        if (this.hasFavourites === null) {
            const scope = this.useJSON ? this._templateFragment() : this.myTableBody;
            this.hasFavourites = !!qs(scope, this.favouriteLinkSelector);
        }
        if (this.hasKeywordSearch) this.dataDictionaryBuildCategory('Keyword');
        if (this.hasFavourites) this.dataDictionaryBuildCategory('Favourites');
    }

    /** HTML mode: read every `[data-filter]` value into rowRawData */
    turnHTMLIntoJSON() {
        this.profileStarter('turnHTMLIntoJSON');
        if (!this.useJSON) {
            const attr = this.filterItemAttribute;
            this.rowRawData = {};
            this.myRows.forEach((row) => {
                const data = { ID: row.id };
                qsa(row, `[${attr}]`).forEach((el) => {
                    const category = el.getAttribute(attr);
                    this.dataDictionaryBuildCategory(category);
                    const value = this.findValueOfObject(el);
                    if (value.length > 0) {
                        if (!own(data, category)) {
                            data[category] = value;
                        } else if (Array.isArray(data[category])) {
                            data[category].push(value);
                        } else {
                            data[category] = [data[category], value];
                        }
                    }
                });
                this.rowRawData[row.id] = data;
            });
        }
        this.profileEnder('turnHTMLIntoJSON');
    }

    /** work out data types (and short-key mapping) from the raw data */
    dataSampling() {
        this.profileStarter('dataSampling');
        const map = this.rawDataFieldKey;
        if (map && typeof map === 'object') {
            Object.values(this.rowRawData).forEach((row) => {
                Object.keys(map).forEach((short) => {
                    if (own(row, short) && short !== map[short]) {
                        row[map[short]] = row[short];
                        delete row[short];
                    }
                });
            });
        }

        const first = this._firstRow();
        const editable = new Set(
            first ? qsa(first, FORM_ELEMENTS).map((el) => el.getAttribute(this.filterItemAttribute)) : [],
        );

        Object.values(this.rowRawData).forEach((row) => {
            Object.keys(row).forEach((category) => {
                this.dataDictionaryBuildCategory(category);
                const dd = this.dataDictionary[category];
                if (dd.IsEditable === null) {
                    dd.IsEditable = editable.has(category);
                }
                if (dd.DataType === '') {
                    let raw = row[category];
                    while (Array.isArray(raw)) {
                        raw = raw[0];
                        dd.CanSort = false;
                    }
                    const type = findDataTypeOfValue(raw);
                    if (type === 'object') {
                        dd.CanFilter = false;
                        dd.CanSort = false;
                        dd.IsEditable = false;
                    }
                    dd.DataType = type;
                }
            });
        });
        this.profileEnder('dataSampling');
    }

    // =====================================================================
    // COLLECTORS / DATA DICTIONARY
    // =====================================================================

    /** fill the data dictionary (Values + Options) and the keyword index */
    filterItemCollector() {
        this.profileStarter('filterItemCollector');
        // categories the keyword search should not look in (e.g. branch names or links)
        const ignored = new Set(Array.isArray(this.keywordIgnoreCategories) ? this.keywordIgnoreCategories : []);
        Object.keys(this.rowRawData).forEach((rowID) => {
            const rowData = this.rowRawData[rowID];
            const keywords = [];
            Object.keys(rowData).forEach((category) => {
                this.dataDictionaryBuildCategory(category);
                const values = Array.isArray(rowData[category]) ? rowData[category] : [rowData[category]];
                const searchable = !ignored.has(category);
                values.forEach((value) => {
                    this.addValueToRow(category, rowID, value);
                    if (searchable) keywords.push(joinRecursively(value, ' '));
                });
            });
            this.addValueToRow('Keyword', rowID, htmlToText(keywords.join(' ')).replace(/\s+/g, ' '));
        });
        this.profileEnder('filterItemCollector');
    }

    /** decide what can be sorted / filtered */
    dataDictionaryCollector() {
        this.profileStarter('dataDictionaryCollector');
        this._sortLinks = new Map();
        qsa(this.myTable, this.sortLinkSelector).forEach((link) => {
            const field = link.getAttribute('data-sort-field');
            if (!this._sortLinks.has(field)) this._sortLinks.set(field, link);
        });

        Object.keys(this.dataDictionary).forEach((category) => {
            this.dataDictionaryBuildCategory(category);
            const dd = this.dataDictionary[category];
            const sortLink = this._sortLinks.get(category);
            if (dd.CanSort === undefined || dd.CanSort === null) {
                dd.CanSort = !!sortLink;
            }
            this.dataDictionarySorter(category);
            if (dd.CanFilter === undefined || dd.CanFilter === null) {
                if (category === 'Keyword' || category === 'ID') {
                    dd.CanFilter = false;
                } else if (this.includeInFilter.length > 0 && !this.includeInFilter.includes(category)) {
                    dd.CanFilter = false;
                } else if (this.excludeFromFilter.includes(category)) {
                    dd.CanFilter = false;
                } else if (sortLink && sortLink.getAttribute('data-sort-only') === 'true') {
                    dd.CanFilter = false;
                } else {
                    dd.CanFilter = dd.Options.length > 1 || dd.IsEditable === true;
                }
            }
        });
        if (this.includeInFilter.length === 0) {
            this.includeInFilter = Object.keys(this.dataDictionary).filter((c) => this.dataDictionary[c].CanFilter);
        }
        if (this.hasFormElements === null) {
            this.hasFormElements = Object.values(this.dataDictionary).some((dd) => dd.IsEditable === true);
        }
        this.profileEnder('dataDictionaryCollector');
    }

    dataDictionaryBuildCategory(category) {
        let dd = this.dataDictionary[category];
        if (!dd) {
            dd = {};
            this.dataDictionary[category] = dd;
        }
        if (dd.Built === undefined) {
            if (dd.Label === undefined) dd.Label = String(category).split('-').join(' ');
            if (dd.CanFilter === undefined) dd.CanFilter = null;
            if (dd.CanSort === undefined) dd.CanSort = null;
            if (dd.DataType === undefined) dd.DataType = '';
            if (dd.Options === undefined) dd.Options = [];
            if (dd.Values === undefined) dd.Values = {};
            if (dd.IsEditable === undefined) dd.IsEditable = null;
            dd.Built = true;
            this._optionSets[category] = new Set(dd.Options);
        }
        return dd;
    }

    setCategoryLabel(category, label) {
        this.dataDictionaryBuildCategory(category).Label = label;
        return this;
    }

    getCategoryLabel(category) {
        if (!this.dataDictionary[category]) return category;
        return this.dataDictionaryBuildCategory(category).Label;
    }

    /** update a category value for all currently matching rows */
    updateMatchingRowsInDataDictionary(category, newValue) {
        this.myRowsMatching.forEach((rowID) => this.replaceRowValue(category, rowID, newValue));
        return this;
    }

    /** replace ALL the values of a category in a row */
    replaceRowValue(category, rowID, newValue) {
        const dd = this.dataDictionaryBuildCategory(category);
        dd.Values[rowID] = [];
        this.addValueToRow(category, rowID, newValue);
        return this;
    }

    replaceValueInRow(category, rowID, oldValue, newValue) {
        this.removeValueFromRow(category, rowID, oldValue);
        this.addValueToRow(category, rowID, newValue);
        this.standardiseEmptyRows(category, rowID);
    }

    addValueToRow(category, rowID, value) {
        const dd = this.dataDictionaryBuildCategory(category);
        if (!Array.isArray(dd.Values[rowID])) dd.Values[rowID] = [];
        dd.Values[rowID].push(value);
        this.addOptionToCategory(category, value);
        this._invalidateKeys(category, rowID);
    }

    removeValueFromRow(category, rowID, value) {
        const dd = this.dataDictionaryBuildCategory(category);
        const values = dd.Values[rowID];
        if (!Array.isArray(values)) return;
        if (value !== Object(value)) {
            const index = values.indexOf(value);
            if (index === -1) return;
            values.splice(index, 1);
        } else {
            console.warn('TableFilterSort: can only remove primitive values from rows');
        }
        this._invalidateKeys(category, rowID);
        this.standardiseEmptyRows(category, rowID);
    }

    standardiseEmptyRows(category, rowID) {
        const dd = this.dataDictionary[category];
        if (dd && isEmptyValue(dd.Values[rowID])) {
            dd.Values[rowID] = this.validateValue(category, dd.Values[rowID]);
        }
    }

    replaceOptionInCategory(category, oldValue, newValue) {
        this.addOptionToCategory(category, newValue);
    }

    addOptionToCategory(category, value) {
        if (category === 'Keyword') return; // one per row - never shown as options
        const dd = this.dataDictionaryBuildCategory(category);
        const v = this.validateValue(category, value);
        if (isEmptyValue(v)) return;
        if (Array.isArray(v)) {
            v.forEach((item) => this.addOptionToCategory(category, item));
            return;
        }
        if (typeof v === 'object') return; // objects are never options
        const set = this._optionSets[category];
        if (!set.has(v)) {
            set.add(v);
            dd.Options.push(v);
            this._dirtyOptions.add(category);
        }
    }

    removeOptionFromCategory(category, value) {
        const dd = this.dataDictionaryBuildCategory(category);
        const v = this.validateValue(category, value);
        if (isEmptyValue(v)) return;
        if (Array.isArray(v)) {
            v.forEach((item) => this.removeOptionFromCategory(category, item));
            return;
        }
        const index = dd.Options.indexOf(v);
        if (index > -1) {
            dd.Options.splice(index, 1);
            this._optionSets[category].delete(v);
        }
    }

    /**
     * Make a value fit the category's data type.
     * @param {string} category
     * @param {*} value
     * @param {string} [forcedDataType]
     */
    validateValue(category, value, forcedDataType) {
        const type =
            forcedDataType !== undefined
                ? forcedDataType
                : this.dataDictionary[category]
                  ? this.dataDictionary[category].DataType
                  : '';
        return coerce(value, type);
    }

    findDataTypeOfValue(value) {
        return findDataTypeOfValue(value);
    }

    isEmptyValue(value) {
        return isEmptyValue(value);
    }

    /** sort the Options of a category (numbers numerically, text naturally) */
    dataDictionarySorter(category) {
        const dd = this.dataDictionary[category];
        if (!dd || !Array.isArray(dd.Options)) return;
        dd.Options.sort(dd.DataType === 'number' ? (a, b) => toNumber(a) - toNumber(b) : compareStrings);
        this._dirtyOptions.delete(category);
    }

    /**
     * Columns with only one value in the whole table are removed from the
     * rows and shown once in the "common content" box instead.
     */
    hideIdenticalCols() {
        this.profileStarter('hideIdenticalCols');
        const commonHolder = qs(this.myTableHolder, `.${this.commonContentHolderClass}`);
        if (this.myRowsTotalCount > this.maximumRowsForHideIdentical) {
            if (commonHolder) commonHolder.remove();
            this.profileEnder('hideIdenticalCols');
            return;
        }
        const attr = this.filterItemAttribute;
        if (this.useJSON) {
            this.myTableBody.innerHTML = this.templateRow || '';
        }
        // group all [data-filter] elements by category in one pass
        const byCategory = new Map();
        qsa(this.myTableBody, `[${attr}]`).forEach((el) => {
            const category = el.getAttribute(attr);
            if (!byCategory.has(category)) byCategory.set(category, []);
            byCategory.get(category).push(el);
        });

        const items = [];
        let templateChanged = false;
        Object.keys(this.dataDictionary).forEach((category) => {
            const dd = this.dataDictionary[category];
            if (dd.Options.length !== 1 || dd.IsEditable === true) return;
            let added = false;
            (byCategory.get(category) || []).forEach((el, i) => {
                if (!added) {
                    const value = this.useJSON ? String(dd.Options[0]) : el.innerHTML;
                    if (value !== '' && !el.classList.contains('ignore-content')) {
                        items.push(
                            `<li class="${this.filterGroupClass}"><strong>${this.getCategoryLabel(category)}:</strong> <span>${value}</span></li>`,
                        );
                        added = true;
                    }
                }
                if (el.matches('input, select, textarea, button')) return;
                const parent = el.parentElement;
                el.remove();
                templateChanged = true;
                if (!parent) return;
                if (parent.nodeName === 'LI') {
                    hide(parent);
                } else if (parent.nodeName === 'TD' && parent.children.length === 0) {
                    if (i === 0) this._removeHeaderCellFor(parent);
                    parent.remove();
                }
            });
        });

        if (this.useJSON) {
            if (templateChanged) {
                this.templateRow = this.myTableBody.innerHTML;
                this.templateRowCompiled = this.templateCompiler(this.templateRow);
            }
            this.myTableBody.textContent = '';
        }

        if (commonHolder) {
            if (items.length > 0) {
                const title = commonHolder.getAttribute('data-title') || this.commonContentLabel;
                const list = `<ul>${items.join('')}</ul>`;
                // collapsible (native <details>) unless commonContentOpen === 'always'
                commonHolder.innerHTML =
                    this.commonContentOpen === 'always'
                        ? `<div class="${this.commonContentHolderClass}-inner"><h3>${escapeHtml(title)}</h3>${list}</div>`
                        : `<details class="${this.commonContentHolderClass}-inner"${this.commonContentOpen ? ' open' : ''}>` +
                          `<summary><h3>${escapeHtml(title)}</h3></summary>${list}</details>`;
            } else {
                commonHolder.remove();
            }
        }
        this.profileEnder('hideIdenticalCols');
    }

    _removeHeaderCellFor(cell) {
        const row = cell.parentElement;
        if (!row) return;
        const index = cell.cellIndex;
        const cellCount = row.cells.length;
        Array.from(this.myTableHead.rows).forEach((headRow) => {
            if (headRow.cells.length === cellCount && headRow.cells[index]) {
                headRow.cells[index].remove();
            }
        });
    }

    findDefaultSort() {
        const head = this.myTableHead;
        const link =
            qs(head, `.${this.sortDescClass}, .${this.sortAscClass}`) ||
            qs(head, `${this.sortLinkSelector}[data-sort-default="true"]`) ||
            qs(head, this.sortLinkSelector);
        if (link && !this.csr.sct) {
            this.csr = {
                sdi: link.getAttribute('data-sort-direction') || 'asc',
                sct: link.getAttribute('data-sort-field'),
            };
        }
    }

    // =====================================================================
    // LISTENERS
    // =====================================================================

    _listen(root, types, selector, handler, options) {
        this._offs.push(on(root, types, selector, handler, options));
    }

    /** sticky header: CSS does the work, this only tracks the "stuck" state */
    fixTableHeaderListener() {
        if (!this.hasFixedTableHeader) return;
        const holder = this.myTableHolder;
        holder.classList.add('tfs-sticky');
        holder.style.setProperty('--tfs-offset-top', `${Number(this.sizeOfFixedHeader) || 0}px`);

        let frame = 0;
        const onScroll = () => {
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                this.fixTableHeader();
            });
        };
        this._listen(window, 'scroll resize', null, onScroll, { passive: true });

        if (typeof ResizeObserver === 'function') {
            const setHeight = () =>
                holder.style.setProperty('--tfs-filter-height', `${this.myFilterFormHolder.offsetHeight || 0}px`);
            this._resizeObserver = new ResizeObserver(setHeight);
            this._resizeObserver.observe(this.myFilterFormHolder);
            setHeight();
        }
    }

    /** add / remove the fixed-header class (and close the form when the header becomes stuck) */
    fixTableHeader() {
        if (!this.hasFixedTableHeader || !this.myTableHolder.isConnected) return;
        let stuck = false;
        if (isOnScreen(this.myTableHolder)) {
            const isOpen = this.myTableHolder.classList.contains(this.filterIsOpenClass);
            // an open form is not sticky (see CSS), so it does not count
            const offset =
                (Number(this.sizeOfFixedHeader) || 0) + (isOpen ? 0 : this.myFilterFormHolder.offsetHeight || 0);
            stuck = this.myTableBody.getBoundingClientRect().top < offset;
        }
        if (stuck === this.fixedTableHeaderIsOn) return;
        this.fixedTableHeaderIsOn = stuck;
        this.myTableHolder.classList.toggle(this.fixedHeaderClass, stuck);
        if (stuck && this.myTableHolder.classList.contains(this.filterIsOpenClass)) {
            this.myTableHolder.classList.remove(this.filterIsOpenClass);
            hide(this.myFilterFormInner);
        }
    }

    setupFilterFormListeners() {
        const formHolder = this.myFilterFormHolder;
        const inner = this.myFilterFormInner;
        hide(inner);

        this._listen(formHolder, 'click', `.${this.openAndCloseFilterFormClass}`, (event) => {
            event.preventDefault();
            this.toggleFilterForm();
        });
        this._listen(formHolder, 'click', `.${this.clearFilterClass} a`, (event) => {
            event.preventDefault();
            this.resetAll();
        });
        // never let the filter form submit (Enter in a text field used to reload the page)
        this._listen(inner, 'submit', null, (event) => event.preventDefault());
        // (text typed into a tag autocomplete is a search term, not a filter value)
        this._listen(inner, 'change', 'input:not(.awesomplete)', () => this._scheduleFilter());

        this._listen(formHolder, 'input change', this.quickKeywordFilterSelector, (event, input) => {
            const keyword = this._keywordInput();
            if (keyword) keyword.value = input.value;
            this._scheduleFilter(this.keywordSearchDelay);
        });
        this._listen(inner, 'input change', 'input[name="Keyword"]', (event, input) => {
            const quick = qs(formHolder, this.quickKeywordFilterSelector);
            if (quick) quick.value = input.value;
            this._scheduleFilter(this.keywordSearchDelay);
        });
        // "best match first": puts ranked order back after the visitor sorted by a column (keywordRanking)
        this._listen(this.myTableHolder, 'click', this.rankResetSelector, (event) => {
            event.preventDefault();
            this.rankByBestMatch();
        });
        this._listen(inner, 'click', `.${this.inverseSelectionFilterClass}`, (event, button) => {
            button.classList.toggle('flipped');
            qsa(button.parentElement, 'input[type="checkbox"]').forEach((cb) => {
                cb.checked = !cb.checked;
            });
            this._scheduleFilter();
        });
        this._listen(inner, 'click', `.${this.excludeSelectionFilterClass}`, (event, button) => {
            const group = button.closest(`.${this.filterGroupClass}`);
            if (!group) return;
            const excluding = group.classList.toggle(this.excludingClass);
            button.setAttribute('aria-pressed', String(excluding));
            this._scheduleFilter();
        });
        const keyboardButtons = `.${this.inverseSelectionFilterClass}, .${this.excludeSelectionFilterClass}`;
        this._listen(inner, 'keydown', keyboardButtons, (event, button) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                button.click();
            }
        });
    }

    /** open / close the filter form (pass true / false to force) */
    async toggleFilterForm(force) {
        const inner = this.myFilterFormInner;
        const open = typeof force === 'boolean' ? force : !isShown(inner);
        await slide(inner, open, this.slideDuration);
        this.myTableHolder.classList.toggle(this.filterIsOpenClass, open);
        qsa(this.myFilterFormHolder, `.${this.openAndCloseFilterFormClass} a`).forEach((a) =>
            a.setAttribute('aria-expanded', String(open)),
        );
        if (open) this.scrollToTopOfHolder();
        return this;
    }

    setupSortListeners() {
        this._listen(this.myTableHolder, 'click', this.sortLinkSelector, (event, link) => {
            event.preventDefault();
            this.csr = {
                sdi: link.getAttribute('data-sort-direction') || 'asc',
                sct: link.getAttribute('data-sort-field'),
            };
            // the visitor chose an order: stop ranking this search
            if (this._rankedRows) {
                this._rankingDismissedFor = this._rankingKey();
                this._setRankedRows(null);
                this._showRankReset(true);
            }
            this.runCurrentSort();
        });
    }

    paginationListeners() {
        this._listen(this.myTableHolder, 'click', `${this.paginationSelector} a`, (event, link) => {
            event.preventDefault();
            this.gotoPage(link.getAttribute('data-page'));
        });
        this._listen(this.myTableHolder, 'input change', this.visibleRowCountSelector, (event, input) => {
            this.windowTimeoutStoreSetter(
                'visibleRowCount',
                () => {
                    const val = this.visibleRowCountValidator(input.value);
                    if (val !== false && val !== this.visibleRowCount) {
                        this.visibleRowCount = val;
                        writeJSON(`${this.storageKeyPrefix}visibleRowCount`, val);
                        this.gotoPage(0, true);
                    }
                },
                this.millisecondsBetweenActionsLong,
            );
        });
    }

    setupMoreDetailsListener() {
        this._listen(this.myTableHolder, 'click', this.showMoreDetailsSelector, (event, link) => {
            event.preventDefault();
            const isOpen = link.classList.toggle(this.openedClass);
            link.setAttribute('aria-expanded', String(isOpen));
            const row = link.closest('tr');
            if (row) {
                row.classList.toggle(this.openedClass, isOpen);
                qsa(row, this.moreDetailsSelector).forEach((el) => {
                    const opening = !isShown(el);
                    slide(el, opening, this.slideDuration);
                    el.classList.toggle(this.openedClass, opening);
                });
            }
            this._call('moreDetailsFX');
        });
    }

    addURLChangeListener() {
        this._listen(window, 'popstate', null, () => {
            this.canPushState = false;
            this.retrieveDataFromFragment();
            this.retrieveDataFromGetVar();
            this.retrieveDataFromServer();
            this.canPushState = true;
        });
    }

    /** click a value in a row (class "dl") to filter by it */
    directFilterLinkListener() {
        const attr = this.filterItemAttribute;
        this._listen(this.myTableBody, 'click', `[${attr}].${this.directLinkClass}`, (event, el) => {
            event.preventDefault();
            this.addDirectlyToFilter(el.getAttribute(attr), this.findValueOfObject(el).toLowerCase());
            this.runCurrentFilter();
        });
    }

    /**
     * Toggle (or with alwaysTurnOn: set) a value in the filter form.
     * @param {string} category
     * @param {string} filterValue  lower case value
     * @param {boolean} [alwaysTurnOn]
     */
    addDirectlyToFilter(category, filterValue, alwaysTurnOn = false) {
        const group = byAttr(this.myFilterFormInner, 'data-to-filter', category).find((el) =>
            el.classList.contains(this.filterGroupClass),
        );
        if (!group) return this;
        const checkbox = qsa(group, 'input.checkbox').find((input) => input.value === filterValue);
        if (checkbox) {
            checkbox.checked = alwaysTurnOn ? true : !checkbox.checked;
        } else if (group.getAttribute('field-type') === 'tag') {
            const option = this.dataDictionary[category].Options.find(
                (o) => htmlToText(o).toLowerCase() === filterValue,
            );
            this.makeCheckboxSection(qs(group, 'input.awesomplete'), option !== undefined ? option : filterValue);
        }
        return this;
    }

    /** editable inputs inside rows update the data dictionary */
    formElementsListener() {
        if (!this.hasFormElements) return;
        const attr = this.filterItemAttribute;
        const selector = FORM_ELEMENTS.split(', ')
            .map((tag) => `${tag}[${attr}]`)
            .join(', ');
        this._listen(this.myTableBody, 'change', selector, (event, el) => {
            const category = el.getAttribute(attr);
            if (this.dataDictionary[category]) {
                const oldValue = el.getAttribute(this.inputValueDataAttribute);
                const newValue = this.findCurrentValueOfInputObject(el);
                const row = el.closest('tr');
                this.replaceOptionInCategory(category, oldValue, newValue);
                if (row) this.replaceRowValue(category, row.id, newValue);
            }
            el.removeAttribute(this.inputValueDataAttribute);
            this.findValueOfObject(el);
        });
    }

    favouriteLinkListener() {
        if (!this.hasFavourites) return;
        this._listen(this.myTableBody, 'click', this.favouriteLinkSelector, (event, link) => {
            event.preventDefault();
            const row = link.closest('tr');
            if (!row) return;
            const isFav = row.classList.toggle(this.favouriteClass);
            link.setAttribute('aria-pressed', String(isFav));
            if (row.id) {
                this.toggleIdInFavourites(row.id);
                this.checkAndSaveFavourites();
            }
            this.myTableHolder.classList.toggle(this.hasFavouritesClass, this.mfv.length > 0);
        });
        this._listen(this.myTableHolder, 'click', this.showFavouritesSelector, (event) => {
            event.preventDefault();
            this.toggleFavouritesFilter();
        });
    }

    /** show only favourites (replacing the current filter) or switch that off again */
    toggleFavouritesFilter(forceOn = false) {
        const input = qs(this.myFilterFormInner, 'input[name="Favourites"]');
        if (input && input.checked && !forceOn) {
            input.checked = false;
        } else {
            this.cfi = { Favourites: FAVOURITE_FILTER() };
            this.cfx = {};
            this.createFilterForm();
        }
        this.runCurrentFilter();
        return this;
    }

    _favouritesStorageKey() {
        return `${this.storageKeyPrefix}mfv_${this.favouritesParentPageID || window.location.pathname}`;
    }

    checkAndSaveFavourites() {
        this.mfv = this.mfv.filter((id) => this._allRowIDs.has(id));
        writeJSON(this._favouritesStorageKey(), this.mfv);
    }

    toggleIdInFavourites(id) {
        const index = this.mfv.indexOf(id);
        if (index === -1) this.mfv.push(id);
        else this.mfv.splice(index, 1);
    }

    openServerModalWindowListener() {
        if (!this.hasFilterSaving && !this.hasFavouritesSaving) return;
        this._listen(this.myTableHolder, 'click', `.${this.saveAndLoadClass} a`, (event, link) => {
            event.preventDefault();
            this.openSaveAndLoadWindow(link.closest(`.${this.saveAndLoadClass}`));
        });
    }

    /**
     * Ask the server for a save / load page and show it in a modal.
     * @param {Element} trigger  element with classes save|load and filters|favourites
     */
    async openSaveAndLoadWindow(trigger) {
        let parentPageID = this.filtersParentPageID;
        let variables = this.filterAndSortVariables;
        if (trigger && trigger.classList.contains('favourites')) {
            parentPageID = this.favouritesParentPageID;
            variables = this.favouritesVariables;
        }
        const isSave = !!trigger && trigger.classList.contains('save');
        const url = `${this.serverConnectionURL}${isSave ? 'start/' : 'index/'}`;
        const data = {};
        if (isSave) variables.forEach((name) => (data[name] = this[name]));
        data.ParentPageID = parentPageID;
        try {
            const returnedURL = await postForm(url, data);
            openIframeModal(returnedURL, {
                closeLabel: this.modalCloseLabel,
                onClose: () => {
                    this.retrieveDataFromGetVar();
                    this.retrieveDataFromServer();
                },
            });
        } catch (error) {
            this._error(this.errorMessage, error);
        }
    }

    // =====================================================================
    // FILTER FORM
    // =====================================================================

    createFilterForm() {
        this.profileStarter('createFilterForm');
        const inner = this.myFilterFormInner;
        this._autocompletes.forEach((ac) => ac.destroy());
        this._autocompletes = [];
        this._usedIds.clear();

        const tagFields = [];
        let tabIndex = 0;
        let html = `<form class="${this.filterOptionsHolderClass}">`;
        this.includeInFilter.forEach((category, categoryIndex) => {
            const dd = this.dataDictionary[category];
            if (!dd || !dd.CanFilter) return;
            if (this._dirtyOptions.has(category)) this.dataDictionarySorter(category);
            tabIndex = categoryIndex + 2;
            const count = dd.Options.length;
            const isNumber = dd.DataType === 'number';
            if (
                (!isNumber && count <= this.maximumNumberOfFilterOptions) ||
                (isNumber && count <= this.maximumNumberOfNumericFilterOptions)
            ) {
                html += this.makeSectionHeaderForForm('checkbox', category);
                dd.Options.forEach((option) => {
                    html += this.makeFieldForForm('checkbox', category, tabIndex, option);
                });
                html += this.makeSectionFooterForForm('checkbox');
            } else {
                let type = dd.DataType;
                if (type === 'string' || type === '') {
                    type = 'tag';
                    tagFields.push(category);
                }
                if (type === 'boolean' || type === 'object') return;
                html += this.makeSectionHeaderForForm(type, category);
                html += this.makeFieldForForm(type, category, tabIndex, 0);
                html += this.makeSectionFooterForForm(type);
            }
        });
        if (this.hasFavourites) {
            html += this.makeSectionHeaderForForm('Favourites', 'Favourites');
            html += this.makeFieldForForm('favourites', 'Favourites', tabIndex, 0);
            html += this.makeSectionFooterForForm('favourites');
            tabIndex += 1;
        }
        if (this.hasKeywordSearch) {
            html += this.makeSectionHeaderForForm('Keyword', 'Keyword');
            html += this.makeFieldForForm('keyword', 'Keyword', tabIndex, 0);
            html += this.makeSectionFooterForForm('keyword');
        }
        html += '</form>';
        inner.innerHTML = html;

        if (this.hasKeywordSearch) {
            const keyword = this._keywordInput();
            const quick = qs(this.myFilterFormHolder, this.quickKeywordFilterSelector);
            if (keyword && quick) quick.value = keyword.value;
        }

        tagFields.forEach((category) => {
            const input = qsa(inner, 'input.awesomplete').find((el) => el.name === category);
            if (!input) return;
            const group = input.closest(`.${this.filterGroupClass}`);
            this._autocompletes.push(
                new Autocomplete(input, {
                    list: () => this.dataDictionary[category].Options,
                    minChars: this.tagMinChars,
                    maxItems: this.tagMaxItems,
                    autoFirst: true,
                    isExcluded: (value) => {
                        const key = htmlToText(value).toLowerCase();
                        return qsa(group, 'input.checkbox').some((cb) => cb.value === key);
                    },
                    onSelect: (value) => {
                        this.makeCheckboxSection(input, value);
                        this.runCurrentFilter();
                    },
                }),
            );
        });
        this.profileEnder('createFilterForm');
    }

    makeSectionHeaderForForm(type, category) {
        const excluding = this._isExcluding(category);
        const cls = `${this.filterGroupClass} ${type}${this.sectionFilterClassAppendix}${excluding ? ` ${this.excludingClass}` : ''}`;
        let html = `<div class="${cls}" field-type="${escapeHtml(type)}" data-to-filter="${escapeHtml(category)}">`;
        if (type === 'checkbox') {
            html += `<span class="${this.inverseSelectionFilterClass}" role="button" tabindex="0" title="${escapeHtml(this.inverseSelectionTitle)}">${this.inverseSelectionHTML}</span>`;
        }
        if (type === 'checkbox' || type === 'tag') {
            html += `<span class="${this.excludeSelectionFilterClass}" role="button" tabindex="0" aria-pressed="${excluding}" title="${escapeHtml(this.excludeSelectionTitle)}">${this.excludeSelectionHTML}</span>`;
        }
        html += `<label class="${this.groupLabelClass}">${this.getCategoryLabel(category)}</label><ul>`;
        return html;
    }

    // eslint-disable-next-line no-unused-vars
    makeSectionFooterForForm(type) {
        return '</ul></div>';
    }

    _fieldId(category, value) {
        const base = `${this.idPrefix}${String(category).replace(/\W/g, '')}_${value}`.replace(/[^a-zA-Z0-9]+/g, '_');
        let id = base;
        let n = 1;
        while (this._usedIds.has(id) || (this.myFilterFormInner.isConnected && document.getElementById(id))) {
            n += 1;
            id = `${base}_${n}`;
        }
        this._usedIds.add(id);
        return id;
    }

    /** true when the selected values of a category are excluded rather than required */
    _isExcluding(category) {
        return own(this.cfx, category) && this.cfx[category] === true && category !== 'Keyword' && category !== 'Favourites';
    }

    _currentFilterValues(category) {
        return (Array.isArray(this.cfi[category]) ? this.cfi[category] : []).map((o) =>
            htmlToText(o && o.vtm !== undefined ? o.vtm : '').toLowerCase(),
        );
    }

    /**
     * HTML for one filter field.
     * @param {'checkbox'|'tag'|'keyword'|'favourites'|'number'|'date'} type
     * @param {string} category
     * @param {number} tabIndex
     * @param {*} valueIndex  the option value (checkbox) - ignored for other types
     * @returns {string}
     */
    makeFieldForForm(type, category, tabIndex, valueIndex) {
        if (valueIndex === null || valueIndex === undefined) return '';
        const start = `<li class="${type}Field">`;
        const end = '</li>';
        const name = escapeHtml(category);
        switch (type) {
            case 'favourites': {
                const id = this._fieldId(category, 'on');
                const checked = this.cfi[category] !== undefined ? ' checked="checked"' : '';
                return (
                    `${start}<input class="favourites" type="checkbox" name="${name}" id="${id}" tabindex="${tabIndex}"${checked} />` +
                    `<label for="${id}">${this.favouritesFilterLabel}</label>${end}`
                );
            }
            case 'keyword': {
                const id = this._fieldId(category, 'keyword');
                const value = (Array.isArray(this.cfi[category]) ? this.cfi[category] : [])
                    .map((o) => (o && o.ivl !== undefined ? o.ivl : o && o.vtm))
                    .filter((v) => v !== undefined && v !== '')
                    .join(', ');
                return (
                    `${start}<input class="text keyword" type="text" name="${name}" id="${id}" tabindex="${tabIndex}" ` +
                    `value="${escapeHtml(value)}" placeholder="${escapeHtml(this.keywordPlaceholder)}" />${end}`
                );
            }
            case 'tag': {
                const id = this._fieldId(category, 'tag');
                let html =
                    `${start}<input class="text awesomplete" type="text" name="${name}" id="${id}" tabindex="${tabIndex}" ` +
                    `value="" placeholder="" aria-label="${escapeHtml(htmlToText(this.getCategoryLabel(category)))}" />${end}`;
                const options = this.dataDictionary[category] ? this.dataDictionary[category].Options : [];
                this._currentFilterValues(category).forEach((key) => {
                    const option = options.find((o) => htmlToText(o).toLowerCase() === key);
                    html += this.makeFieldForForm('checkbox', category, tabIndex, option !== undefined ? option : key);
                });
                return html;
            }
            case 'checkbox': {
                const label = htmlToText(valueIndex);
                const cleanValue = label.toLowerCase();
                const id = this._fieldId(category, cleanValue);
                const checked = this._currentFilterValues(category).includes(cleanValue) ? ' checked="checked"' : '';
                return (
                    `${start}<input class="checkbox" type="checkbox" name="${id}" id="${id}" value="${escapeHtml(cleanValue)}"${checked} tabindex="${tabIndex}" />` +
                    `<label for="${id}">${escapeHtml(label)}</label>${end}`
                );
            }
            case 'number':
            case 'date': {
                const current = (Array.isArray(this.cfi[category]) && this.cfi[category][0]) || {};
                const inputType = type === 'date' ? 'date' : 'number';
                const step = type === 'date' ? '' : ' step="any"';
                const id = this._fieldId(category, 'range');
                const field = (dir, label) =>
                    `<span class="${dir}"> <label for="${id}_${dir}">${label}</label> ` +
                    `<input data-dir="${dir}" data-label="${escapeHtml(label)}" class="${type}" type="${inputType}"${step} ` +
                    `name="${escapeHtml(String(category).replace(/\W/g, ''))}[]" id="${id}_${dir}" tabindex="${tabIndex}" ` +
                    `value="${escapeHtml(current[dir] !== undefined ? current[dir] : '')}" /> </span>`;
                return start + field('gt', this.greaterThanLabel) + field('lt', this.lowerThanLabel) + end;
            }
            default:
                return '';
        }
    }

    /** add a (checked) checkbox for a tag value under a tag input */
    makeCheckboxSection(input, valueIndex) {
        if (!input) return;
        const list = input.closest('ul');
        if (!list) return;
        const key = htmlToText(valueIndex).toLowerCase();
        const existing = qsa(list, 'input.checkbox').find((cb) => cb.value === key);
        if (existing) {
            existing.checked = true;
            return;
        }
        const html = this.makeFieldForForm('checkbox', input.name, input.getAttribute('tabindex'), valueIndex);
        if (html.length > 5) {
            list.insertAdjacentHTML('beforeend', html);
            const added = list.lastElementChild && qs(list.lastElementChild, 'input');
            if (added) added.checked = true;
        }
    }

    _keywordInput() {
        return qs(this.myFilterFormInner, 'input[name="Keyword"]');
    }

    // =====================================================================
    // MANIPULATIONS
    // =====================================================================

    /** clear the filter */
    resetAll() {
        this.cfi = {};
        this.cfx = {};
        this.myRowsMatching = [];
        this.createFilterForm();
        this._scheduleFilter();
        return this;
    }

    _scheduleFilter(delay = this.millisecondsBetweenActionsShort) {
        this.windowTimeoutStoreSetter('runCurrentFilter', () => this.runCurrentFilter(), delay);
    }

    /**
     * Render once, right after the current task: several calls in a row
     * (filter + sort + gotoPage) still produce a single render, without
     * adding a timer delay on top of the input debounce.
     */
    _scheduleRender() {
        if (this._renderPending) return;
        this._renderPending = true;
        queueMicrotask(() => {
            if (this._renderPending) this.endRowManipulation();
        });
    }

    /** sort by `this.csr` ({ sct: category, sdi: 'asc'|'desc' }) */
    runCurrentSort() {
        this.profileStarter('runCurrentSort');
        this.sfr = 0;
        this.pge = 0;
        const category = this.csr.sct;
        qsa(this.myTableHead, this.sortLinkSelector).forEach((link) =>
            link.classList.remove(this.sortAscClass, this.sortDescClass),
        );
        const links = byAttr(this.myTableHead, 'data-sort-field', category).filter((el) =>
            el.matches(this.sortLinkSelector),
        );
        if (links.length > 0) {
            this.startRowManipulation();
            const dd = this.dataDictionaryBuildCategory(category);
            const compare = comparatorFor(dd.DataType);
            const keyed = this.myRowsSorted.map((rowID, index) => {
                const values = dd.Values[rowID];
                return { rowID, index, value: this.validateValue(category, Array.isArray(values) ? values[0] : values) };
            });
            const desc = this.csr.sdi === 'desc';
            keyed.sort((a, b) => (desc ? compare(b.value, a.value) : compare(a.value, b.value)) || a.index - b.index);
            this.myRowsSorted = keyed.map((k) => k.rowID);

            links.forEach((link) => {
                link.setAttribute('data-sort-direction', desc ? 'asc' : 'desc');
                link.classList.add(desc ? this.sortDescClass : this.sortAscClass);
                const th = link.closest('th');
                if (th) th.setAttribute('aria-sort', desc ? 'descending' : 'ascending');
            });

            if (!this.useJSON) {
                const fragment = document.createDocumentFragment();
                this.myRowsSorted.forEach((rowID) => {
                    const row = this._rowElements.get(rowID);
                    if (row) fragment.append(row);
                });
                this.myTableBody.append(fragment);
            }
            this._emit('sort', { csr: { ...this.csr } });
            this._scheduleRender();
        }
        this.profileEnder('runCurrentSort');
        return this;
    }

    /** read the filter form and work out the matching rows */
    runCurrentFilter() {
        this.profileStarter('runCurrentFilter');
        this.windowTimeoutStoreSetter('runCurrentFilter');
        this.sfr = 0;
        this.pge = 0;
        this.workOutCurrentFilter();
        this.startRowManipulation();

        if (this.hasFilter()) {
            const tests = this._buildTests();
            this.myRowsMatching = this.myRowsSorted.filter((rowID) => tests.every((test) => test(rowID)));
        } else {
            this.myRowsMatching = this.myRowsSorted.slice();
        }
        this._rankKeywordResults();

        if (!this.useJSON) {
            const matches = new Set(this.myRowsMatching);
            this._rowElements.forEach((row, rowID) => {
                const isMatch = matches.has(rowID);
                if (this._matched.get(rowID) !== isMatch) {
                    this._matched.set(rowID, isMatch);
                    row.classList.toggle(this.matchClass, isMatch);
                    row.classList.toggle(this.notMatchClass, !isMatch);
                }
            });
        }
        this._emit('filter', { cfi: this.cfi, matchCount: this.myRowsMatching.length });
        this._scheduleRender();
        this.profileEnder('runCurrentFilter');
        return this;
    }

    /**
     * one test function per filtered category: groups are AND, values within a group are OR.
     * Categories in `cfx` are inverted: a row must have NONE of the selected values.
     */
    _buildTests() {
        return Object.keys(this.cfi).map((category) => {
            const searches = Array.isArray(this.cfi[category]) ? this.cfi[category] : [];
            if (category === 'Favourites') {
                const favourites = new Set(this.mfv);
                return (rowID) => favourites.has(rowID);
            }
            const dd = this.dataDictionary[category];
            if (!dd) return () => false;

            let matchers;
            if (category === 'Keyword') {
                // a phrase matches when every word in it is found
                matchers = searches.map((search) => {
                    const words = String(search.vtm ?? '')
                        .split(' ')
                        .map((w) => htmlToText(w).toLowerCase())
                        .filter(Boolean);
                    return (key) => words.every((word) => key.indexOf(word) !== -1);
                });
            } else if (dd.DataType === 'number' || dd.DataType === 'date') {
                const isDate = dd.DataType === 'date';
                const toComparable = (v) => (isDate ? parseDate(v) : toNumber(v));
                matchers = searches.map((search) => {
                    if (search.vtm !== undefined) {
                        const target = isDate ? parseDate(String(search.vtm)) : toNumber(search.vtm);
                        return (key) => key === target;
                    }
                    const hasLt = search.lt !== undefined && search.lt !== '' && search.lt !== 0;
                    const hasGt = search.gt !== undefined && search.gt !== '' && search.gt !== 0;
                    const lt = hasLt ? toComparable(search.lt) : null;
                    const gt = hasGt ? toComparable(search.gt) : null;
                    return (key) =>
                        key !== null && (lt === null || key <= lt) && (gt === null || key >= gt);
                });
            } else {
                const wanted = new Set(searches.map((s) => htmlToText(s.vtm).toLowerCase()));
                matchers = [(key) => wanted.has(key)];
            }
            const matchesAny = (rowID) => {
                const keys = this._keys(category, rowID);
                for (let i = 0; i < keys.length; i++) {
                    for (let j = 0; j < matchers.length; j++) {
                        if (matchers[j](keys[i])) return true;
                    }
                }
                return false;
            };
            // excluding: rows with ANY of the selected values are left out
            return this._isExcluding(category) ? (rowID) => !matchesAny(rowID) : matchesAny;
        });
    }

    /** normalised, cached match keys for a row's values in a category */
    _keys(category, rowID) {
        let cache = this._keyCache[category];
        if (!cache) {
            cache = new Map();
            this._keyCache[category] = cache;
        }
        let keys = cache.get(rowID);
        if (keys === undefined) {
            const dd = this.dataDictionary[category];
            const raw = dd ? dd.Values[rowID] : undefined;
            const values = Array.isArray(raw) ? raw : raw === undefined ? [] : [raw];
            keys = values.map((v) => {
                const value = this.validateValue(category, v);
                if (category === 'Keyword') return String(value).toLowerCase();
                if (dd.DataType === 'number') return toNumber(value);
                if (dd.DataType === 'date') return parseDate(value);
                return htmlToText(value).toLowerCase();
            });
            cache.set(rowID, keys);
        }
        return keys;
    }

    _invalidateKeys(category, rowID) {
        if (this._keyCache[category]) this._keyCache[category].delete(rowID);
        this._rankTextCache.delete(rowID);
    }

    // =====================================================================
    // KEYWORD RANKING (keywordRanking option)
    // =====================================================================

    /** the keyword search phrases, normalised for ranking ([] = no keyword search) */
    _rankingPhrases() {
        const searches = Array.isArray(this.cfi.Keyword) ? this.cfi.Keyword : [];
        if (this._isExcluding('Keyword')) return [];
        return searches
            .map((search) => normaliseForRanking(htmlToText(String(search.vtm ?? ''))))
            .filter(Boolean);
    }

    /** identifies the current keyword search */
    _rankingKey() {
        return this._rankingPhrases().join('|');
    }

    /** normalised texts per category for a row (cached) */
    _rankingTexts(rowID) {
        let texts = this._rankTextCache.get(rowID);
        if (!texts) {
            texts = {};
            const rowData = this.rowRawData[rowID] || {};
            const ignored = Array.isArray(this.keywordIgnoreCategories) ? this.keywordIgnoreCategories : [];
            Object.keys(rowData).forEach((category) => {
                if (ignored.includes(category)) return;
                const values = Array.isArray(rowData[category]) ? rowData[category] : [rowData[category]];
                texts[category] = values
                    .filter((value) => value !== false && value !== null && value !== undefined)
                    .map((value) => normaliseForRanking(htmlToText(joinRecursively(value, ' '))))
                    .filter(Boolean);
            });
            this._rankTextCache.set(rowID, texts);
        }
        return texts;
    }

    /**
     * With keywordRanking on and a keyword search active, put the matching rows in order of
     * score (best first). Rows with the same score keep the current sort order.
     */
    _rankKeywordResults() {
        const phrases = this.keywordRanking ? this._rankingPhrases() : [];
        const key = phrases.join('|');
        if (key !== this._rankingDismissedFor) this._rankingDismissedFor = null;
        // a keyword search the visitor re-sorted: the "best match first" button can bring ranking back
        this._showRankReset(phrases.length > 0 && this._rankingDismissedFor !== null);
        if (phrases.length === 0 || this._rankingDismissedFor !== null) {
            this._setRankedRows(null);
            return;
        }
        const weights = this.keywordRankingWeights || {};
        const otherWeight = Number(this.keywordRankingOtherWeight) || 0;
        const scored = this.myRowsMatching.map((rowID, index) => ({
            rowID,
            index,
            score: rowScore(this._rankingTexts(rowID), phrases, weights, otherWeight),
        }));
        scored.sort((a, b) => b.score - a.score || a.index - b.index);
        this.myRowScores = new Map(scored.map((s) => [s.rowID, s.score]));
        this.myRowsMatching = scored.map((s) => s.rowID);
        this._setRankedRows(this.myRowsMatching);
    }

    /**
     * Back to ranked order (best match first) for the current keyword search,
     * e.g. after the visitor sorted the results by a column.
     */
    rankByBestMatch() {
        this._rankingDismissedFor = null;
        this.runCurrentFilter();
        return this;
    }

    /** shows the "best match first" button(s) only while a keyword search is sorted by a column */
    _showRankReset(show) {
        if (show) this._addRankResetButtons();
        this.myTableHolder.classList.toggle(this.rankDismissedClass, show);
        qsa(this.myTableHolder, this.rankResetSelector).forEach((el) => {
            el.hidden = !show;
        });
    }

    /**
     * A "best match first" button next to each keyword field (the quick one in the header and the one in
     * the filter form, as only one of them may be visible), unless the page has its own.
     */
    _addRankResetButtons() {
        const cls = this.rankResetSelector.replace(/^\./, '');
        if (qsa(this.myTableHolder, this.rankResetSelector).some((el) => !el.classList.contains(`${cls}-auto`))) return;
        const inputs = qsa(this.myTableHolder, `${this.quickKeywordFilterSelector}, input[name="Keyword"]`);
        inputs.forEach((input) => {
            const next = input.nextElementSibling;
            if (next && next.matches(this.rankResetSelector)) return;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `${cls} ${cls}-auto`;
            button.textContent = this.rankResetLabel;
            button.title = this.rankResetTitle;
            button.hidden = true;
            // input and button side by side, so the button takes no extra line
            const wrap = document.createElement('span');
            wrap.className = `${cls}-wrap`;
            input.insertAdjacentElement('beforebegin', wrap);
            wrap.append(input, button);
        });
    }

    /** switch ranked order on (an array of row ids) or off (null), keeping table rows in step */
    _setRankedRows(rows) {
        const wasRanked = this._rankedRows !== null;
        this._rankedRows = rows;
        if (rows === null) this.myRowScores = null;
        this.myTableHolder.classList.toggle(this.rankedClass, rows !== null);
        if (!this.useJSON && (rows !== null || wasRanked)) {
            const fragment = document.createDocumentFragment();
            const placed = new Set();
            (rows || []).forEach((rowID) => {
                const row = this._rowElements.get(rowID);
                if (row) {
                    fragment.append(row);
                    placed.add(rowID);
                }
            });
            this.myRowsSorted.forEach((rowID) => {
                if (placed.has(rowID)) return;
                const row = this._rowElements.get(rowID);
                if (row) fragment.append(row);
            });
            this.myTableBody.append(fragment);
        }
        if (rows === null && wasRanked) this._emit('rank', { ranked: false });
        if (rows !== null) this._emit('rank', { ranked: true, matchCount: rows.length });
    }

    /** go to a page (0 based) */
    gotoPage(page, force = false) {
        this.profileStarter('gotoPage');
        const pageNumber = Math.max(0, parseInt(page, 10) || 0);
        const newSFR = pageNumber * this.visibleRowCount;
        this.pge = pageNumber;
        if (newSFR !== this.sfr || force) {
                this.sfr = newSFR;
            this.startRowManipulation();
            this._scheduleRender();
        }
        this.profileEnder('gotoPage');
        return this;
    }

    reloadCurrentPage() {
        this.startRowManipulation();
        this._scheduleRender();
        return this;
    }

    reloadCurrentSelection() {
        return this.gotoPage(0, true);
    }

    // =====================================================================
    // SCROLLING
    // =====================================================================

    scrollToTopOfHolder() {
        if (!(this.canPushState && this.scrollToTopAtPageOpening)) return;
        const top = Math.max(0, documentTop(this.myTableHolder) - (Number(this.sizeOfFixedHeader) || 0));
        if (Math.abs(window.scrollY - top) < 2) return;
        try {
            const smooth =
                typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
        } catch {
            /* old browsers / test environments */
        }
    }

    // =====================================================================
    // ROW MANIPULATION: START + END
    // =====================================================================

    startRowManipulation() {
        this._call('startRowFX1');
        this.myTableHolder.classList.add(this.busyClass);
        this.myTable.setAttribute('aria-busy', 'true');
        this._call('startRowFX2');
    }

    /** render the current page */
    endRowManipulation() {
        this.profileStarter('endRowManipulation');
        this._renderPending = false;
        this._call('endRowFX1');

        const minRow = this.sfr;
        const hasFilter = this.hasFilter();
        if (!hasFilter && this.myRowsMatching.length !== this.myRowsTotalCount) {
            this.myRowsMatching = this.myRowsSorted.slice();
        }
        const matches = hasFilter ? new Set(this.myRowsMatching) : null;
        const visible = [];
        let matchCount = 0;
        const order = this._rankedRows || this.myRowsSorted;
        for (let i = 0; i < order.length; i++) {
            const rowID = order[i];
            if (!matches || matches.has(rowID)) {
                matchCount += 1;
                if (matchCount > minRow && visible.length < this.visibleRowCount) {
                    visible.push(rowID);
                }
            }
        }
        this.myRowsVisible = visible;

        if (this.useJSON) {
            this.buildRows();
        } else {
            const visibleSet = new Set(visible);
            this._rowElements.forEach((row, rowID) => {
                const isVisible = visibleSet.has(rowID);
                if (this._shown.get(rowID) !== isVisible) {
                    this._shown.set(rowID, isVisible);
                    row.classList.toggle(this.showClass, isVisible);
                    row.classList.toggle(this.hideClass, !isVisible);
                }
            });
            this.paintFavourites();
        }
        this.highlightFilteredRows();

        this.myTableHolder.classList.remove(this.busyClass);
        this.myTable.removeAttribute('aria-busy');

        if (!this.myTableHolder.classList.contains(this.filterIsOpenClass)) {
            this.windowTimeoutStoreSetter(
                'scrollToTopOfHolder',
                () => this.scrollToTopOfHolder(),
                this.millisecondsBetweenActionsLong,
            );
        }
        this.createPagination(minRow, matchCount, visible.length);
        this.pushState();
        this._call('endRowFX2');
        this._emit('render', {
            matchCount,
            visible: visible.slice(),
            page: this.pge,
            pageCount: Math.ceil(matchCount / this.visibleRowCount),
        });
        this.profileEnder('endRowManipulation');
        this.debugger();
        this._markReady();
    }

    buildTemplateRow() {
        this.templateRow = this.myTableBody.innerHTML;
        this.templateRowCompiled = this.templateCompiler(this.templateRow);
        this.myTableBody.textContent = '';
    }

    /** JSON mode: render the visible rows */
    buildRows() {
        this.profileStarter('buildRows');
        const dd = this.dataDictionary;
        const categories = Object.keys(dd);
        let html = '';
        this.myRowsVisible.forEach((rowID) => {
            const rowData = { RowID: rowID };
            categories.forEach((category) => {
                const values = dd[category].Values[rowID];
                if (values !== undefined) rowData[category] = values;
            });
            html += this.templateRowCompiled(rowData);
        });
        this.myTableBody.innerHTML = html;

        const attr = this.inputValueDataAttribute;
        qsa(this.myTableBody, `input[${attr}], select[${attr}], textarea[${attr}]`).forEach((el) => {
            el.value = htmlToText(el.getAttribute(attr));
        });
        this.paintFavourites();
        this.profileEnder('buildRows');
    }

    /** add the favourite class to favourite rows (and remove it from others) */
    paintFavourites() {
        const favourites = new Set(this.mfv);
        const rows = this.useJSON ? Array.from(this.myTableBody.rows) : this._rowElements.values();
        for (const row of rows) {
            const isFav = favourites.has(row.id);
            if (row.classList.contains(this.favouriteClass) !== isFav) {
                row.classList.toggle(this.favouriteClass, isFav);
            }
        }
    }

    /** mark values in the rows that are part of the current filter */
    highlightFilteredRows() {
        this.profileStarter('highlightFilteredRows');
        const attr = this.filterItemAttribute;
        const wanted = {};
        Object.keys(this.cfi).forEach((category) => {
            if (!this._isExcluding(category)) wanted[category] = new Set(this._currentFilterValues(category));
        });
        const scope = this.useJSON
            ? [this.myTableBody]
            : this.myRowsVisible.map((id) => this._rowElements.get(id)).filter(Boolean);
        qsa(this.myTableBody, `.${this.selectedFilterItem}`).forEach((el) =>
            el.classList.remove(this.selectedFilterItem),
        );
        scope.forEach((root) => {
            qsa(root, `[${attr}]`).forEach((el) => {
                const set = wanted[el.getAttribute(attr)];
                if (set && set.has(htmlToText(el.textContent).toLowerCase())) {
                    el.classList.add(this.selectedFilterItem);
                }
            });
        });
        this.profileEnder('highlightFilteredRows');
    }

    createPagination(minRow, matchCount, actualVisibleRowCount) {
        const holder = this.myTableHolder;
        qsa(holder, `.${this.noMatchMessageClass}`).forEach((el) => toggle(el, matchCount === 0));

        const maxRow = minRow + actualVisibleRowCount;
        const pageCount = Math.ceil(matchCount / this.visibleRowCount);
        const currentPage = Math.floor(this.sfr / this.visibleRowCount);
        let pageHTML = '';
        if (pageCount > 1) {
            let dotCount = 0;
            for (let i = 0; i < pageCount; i++) {
                if (i === currentPage) {
                    dotCount = 0;
                    pageHTML += `<span aria-current="page">[${i + 1}]</span>`;
                } else if ((i > currentPage - 2 && i < currentPage + 2) || i >= pageCount - 1 || i < 1) {
                    dotCount = 0;
                    const classes = [];
                    if (i === 0) classes.push('first');
                    if (i === pageCount - 1) classes.push('last');
                    if (i === currentPage - 1) classes.push('prev');
                    if (i === currentPage + 1) classes.push('next');
                    pageHTML += `<a href="#" class="${classes.join(' ')}" data-page="${i}" aria-label="page ${i + 1}">${i + 1}</a> `;
                } else if (dotCount < 3) {
                    dotCount += 1;
                    pageHTML += ' . ';
                }
                pageHTML += ' ';
            }
            qsa(holder, this.moreRowEntriesSelector).forEach(unhide);
        }
        // (unhide / hide only touch inline styles: no forced style recalculation per render)
        const filtered = this.myRowsTotalCount !== matchCount;
        qsa(holder, this.filteredCountHolder).forEach((el) => (filtered ? unhide(el) : hide(el)));
        qsa(holder, this.unfilteredCountHolder).forEach((el) => (filtered ? hide(el) : unhide(el)));
        this._setText(this.minRowSelector, matchCount === 0 ? 0 : minRow + 1);
        this._setText(this.maxRowSelector, maxRow);
        this._setText(this.matchRowCountSelector, matchCount);
        this._setText(this.totalRowCountSelector, this.myRowsTotalCount);
        qsa(holder, this.visibleRowCountSelector).forEach((input) => {
            if (document.activeElement !== input) input.value = this.visibleRowCount;
        });
        qsa(holder, this.paginationSelector).forEach((el) => {
            el.innerHTML = pageHTML;
            if (!el.hasAttribute('role')) {
                el.setAttribute('role', 'navigation');
                el.setAttribute('aria-label', this.paginationLabel);
            }
        });
    }

    // =====================================================================
    // CALCULATIONS
    // =====================================================================

    hasFilter() {
        return Object.keys(this.cfi).length > 0;
    }

    /** read the filter form into `this.cfi` and write the "current filter" summary */
    workOutCurrentFilter() {
        this.profileStarter('workOutCurrentFilter');
        const cfi = {};
        const push = (category, entry) => {
            if (!cfi[category]) cfi[category] = [];
            cfi[category].push(entry);
        };
        const cfx = {};
        let summary = '';
        let favouritesOn = false;
        const excludedGroups = qsa(this.myFilterFormHolder, `.${this.filterGroupClass}.${this.excludingClass}`);
        const excludedCategories = new Set(excludedGroups.map((group) => group.getAttribute('data-to-filter')));

        qsa(this.myFilterFormHolder, `.${this.filterGroupClass}`).forEach((group) => {
            const category = group.getAttribute('data-to-filter');
            const fieldType = (group.getAttribute('field-type') || '').toLowerCase();
            if (category === null) return;
            const shown = [];
            qsa(group, 'input').forEach((input) => {
                const ivl = htmlToText(input.value);
                const vtm = ivl.toLowerCase();
                switch (fieldType) {
                    case 'keyword': {
                        if (vtm.length <= 1) break;
                        htmlToText(input.value.replace(/ OR /g, ','))
                            .split(',')
                            .map((s) => s.trim())
                            .filter((s) => s.length > 1)
                            .forEach((phrase) => {
                                let remaining = phrase;
                                if (phrase.length > 2) {
                                    this.keywordToFilterFieldArray.forEach((mapped) => {
                                        const dd = this.dataDictionary[mapped];
                                        // an excluding group would turn the keyword into a "not"
                                        if (!remaining || !dd || excludedCategories.has(mapped)) return;
                                        const option = dd.Options.find(
                                            (o) => htmlToText(o).toLowerCase() === phrase.toLowerCase(),
                                        );
                                        if (option !== undefined) {
                                            push(mapped, { vtm: htmlToText(option).toLowerCase(), ivl: String(option) });
                                            remaining = '';
                                        }
                                    });
                                }
                                if (remaining.length > 1) {
                                    push(category, { vtm: remaining.toLowerCase(), ivl: remaining });
                                }
                                shown.push(phrase);
                            });
                        break;
                    }
                    case 'tag':
                    case 'checkbox':
                        if (input.type === 'checkbox' && input.checked) {
                            const label = input.id ? qs(group, `label[for="${input.id}"]`) : null;
                            const display = label ? label.textContent.trim() : ivl;
                            push(category, { vtm, ivl: display });
                            shown.push(display);
                        }
                        break;
                    case 'favourites':
                        if (input.checked) {
                            push(category, { vtm, ivl });
                            shown.push(htmlToText(this.favouritesFilterLabel));
                            favouritesOn = true;
                        }
                        break;
                    case 'number':
                    case 'date': {
                        const dir = input.getAttribute('data-dir');
                        const value = fieldType === 'number' ? this.validateValue(category, input.value, 'number') : input.value;
                        if (dir && value !== 0 && value !== '' && (fieldType === 'number' || parseDate(value) !== null)) {
                            if (!cfi[category]) cfi[category] = [{}];
                            cfi[category][0][dir] = value;
                            shown.push(`${htmlToText(input.getAttribute('data-label') || '')} ${value}`);
                        }
                        break;
                    }
                    default:
                }
            });
            const excluding = group.classList.contains(this.excludingClass) && cfi[category] !== undefined;
            if (excluding) cfx[category] = true;
            if (shown.length > 0) {
                const not = excluding ? `<em class="not">${escapeHtml(htmlToText(this.excludedSummaryLabel))}</em> ` : '';
                summary +=
                    `<li class="category${excluding ? ' excluded' : ''}"><strong>${this.getCategoryLabel(category)}:</strong> ${not}` +
                    `<span>${shown.map(escapeHtml).join('</span><span>')}</span></li>`;
            }
        });
        this.cfi = cfi;
        this.cfx = cfx;

        const holder = this.myTableHolder;
        holder.classList.toggle(this.hasFavouritesInFilterClass, favouritesOn);
        const hasFilter = this.hasFilter();
        holder.classList.toggle(this.hasFilterClass, hasFilter);
        holder.classList.toggle(this.doesNotHaveFilterClass, !hasFilter);
        qsa(holder, `.${this.currentSearchFilterClass}`).forEach((target) => {
            if (hasFilter) {
                const title = target.getAttribute('data-title');
                target.innerHTML = `${title ? `<h3>${escapeHtml(title)}</h3>` : ''}<ul>${summary}</ul>`;
            } else {
                target.textContent = target.getAttribute('data-no-filter-text') || '';
            }
        });
        this.profileEnder('workOutCurrentFilter');
    }

    // =====================================================================
    // URL, SERVER AND LOCAL STORAGE
    // =====================================================================

    pushState() {
        if (this.canPushState === true) {
            const url = this.currentURL();
            if (url !== window.location.href) {
                window.history.replaceState(window.history.state, '', url);
            }
        }
    }

    currentURL() {
        const state = {};
        this.filterAndSortVariables.forEach((name) => {
            const value = this[name];
            const type = typeof value;
            if (
                (type === 'number' && value !== 0) ||
                (type === 'string' && value.length > 0) ||
                type === 'boolean' ||
                (type === 'object' && value !== null && Object.keys(value).length > 0)
            ) {
                state[name] = value;
            }
        });
        return `${this.baseURL}#${jsurlStringify(state)}`;
    }

    /** read favourites and rows-per-page from localStorage */
    retrieveLocalCookie() {
        let favourites = readJSON(this._favouritesStorageKey(), null);
        if (typeof favourites === 'string') favourites = favourites.split(',');
        if (Array.isArray(favourites)) {
            this.mfv = favourites.map(String).filter(Boolean);
            this.serverDataToApply.mfv = true;
        }
        const count = this.visibleRowCountValidator(readJSON(`${this.storageKeyPrefix}visibleRowCount`, null));
        if (count !== false) this.visibleRowCount = count;
    }

    /** apply state from the #fragment (JSURL) */
    retrieveDataFromFragment() {
        const hash = window.location.hash ? window.location.hash.slice(1) : '';
        if (!hash) return;
        let data = null;
        if (hash.indexOf('tfs=') === 0) {
            try {
                data = JSON.parse(decodeURIComponent(hash.slice(4)));
            } catch {
                data = null;
            }
        } else {
            data = jsurlTryParse(hash, null);
        }
        if (data && typeof data === 'object' && !Array.isArray(data)) {
            this.applyState(data, this.filterAndSortVariables);
        }
    }

    /** ?load=CODE in the URL loads a saved filter from the server */
    retrieveDataFromGetVar() {
        const code = new URLSearchParams(window.location.search).get('load');
        if (code) this.urlToLoad = code;
    }

    /**
     * Load state saved on the server (if `?load=` was set), and apply
     * whatever state is pending. Returns a promise for the server call.
     */
    retrieveDataFromServer(forceFavs = false) {
        let pending = Promise.resolve();
        if (this.urlToLoad !== '') {
            const url = `${this.serverConnectionURL}load/${encodeURIComponent(this.urlToLoad)}/`;
            this.urlToLoad = '';
            pending = getJSON(url)
                .then((response) => {
                    let data = response && response.Data;
                    if (typeof data === 'string') data = JSON.parse(data);
                    if (data && typeof data === 'object') {
                        const applied = this.applyState(data, [
                            ...this.filterAndSortVariables,
                            ...this.favouritesVariables,
                        ]);
                        this.processRetrievedData(applied.includes('mfv'));
                    }
                })
                .catch((error) => this._error(this.loadErrorMessage, error));
        }
        this.processRetrievedData(forceFavs);
        return pending;
    }

    /**
     * Copy whitelisted, sanitised state onto the instance.
     * @returns {string[]} the keys that were applied
     */
    applyState(data, allowed) {
        const applied = [];
        allowed.forEach((key) => {
            if (!own(data, key)) return;
            const value = sanitiseState(key, data[key]);
            if (value === undefined) return;
            this[key] = value;
            this.serverDataToApply[key] = true;
            applied.push(key);
        });
        return applied;
    }

    processRetrievedData(forceFavs = false) {
        this.profileStarter('processRetrievedData');
        const apply = this.serverDataToApply;
        const page = this.pge;
        if (apply.mfv === true) {
            this.checkAndSaveFavourites();
            this.paintFavourites();
            this.myTableHolder.classList.toggle(this.hasFavouritesClass, this.mfv.length > 0);
            if (forceFavs === true && this.hasFavourites) {
                this.cfi = { Favourites: FAVOURITE_FILTER() };
                this.cfx = {};
                apply.cfi = true;
            }
            delete apply.mfv;
        }
        this.createFilterForm();
        if (apply.cfi === true) {
            this.runCurrentFilter();
            delete apply.cfi;
        }
        if (apply.csr === true) {
            byAttr(this.myTableHead, 'data-sort-field', this.csr.sct).forEach((link) =>
                link.setAttribute('data-sort-direction', this.csr.sdi),
            );
            this.runCurrentSort();
            delete apply.csr;
        }
        if (apply.pge === true) {
            this.gotoPage(page);
            delete apply.pge;
        }
        this.profileEnder('processRetrievedData');
    }

    // =====================================================================
    // HELPERS
    // =====================================================================

    getSortComparator(type) {
        const compare = comparatorFor(type);
        return (a, b) => compare(a[0], b[0]);
    }

    /** text value of an element in a row (inputs: their value, cached in data-tfsvalue) */
    findValueOfObject(el) {
        if (!el) return '';
        const tag = (el.nodeName || 'SPAN').toUpperCase();
        let val;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
            val = el.getAttribute(this.inputValueDataAttribute);
            if (val === null) {
                val = this.findCurrentValueOfInputObject(el, tag);
                el.setAttribute(this.inputValueDataAttribute, val);
            }
        } else {
            val = el.textContent.trim();
        }
        return htmlToText(val);
    }

    findCurrentValueOfInputObject(el, elementType) {
        const type = (elementType || el.nodeName).toUpperCase();
        switch (type) {
            case 'INPUT':
                if (el.type === 'checkbox') return el.checked ? 'YES' : 'NO';
                return el.value;
            case 'SELECT': {
                const option = el.options[el.selectedIndex];
                return option ? option.text : '';
            }
            case 'TEXTAREA':
                return el.value;
            default:
                return '';
        }
    }

    visibleRowCountValidator(value) {
        const val = parseInt(value, 10);
        return Number.isInteger(val) && val > 0 && val < 10000 ? val : false;
    }

    /** setTimeout store: set (debounced by name), or clear when fx is omitted */
    windowTimeoutStoreSetter(name, fx, delay = this.millisecondsBetweenActionsShort) {
        if (this.windowTimeoutStore[name] !== undefined) {
            window.clearTimeout(this.windowTimeoutStore[name]);
            delete this.windowTimeoutStore[name];
        }
        if (typeof fx === 'function') {
            this.windowTimeoutStore[name] = window.setTimeout(() => {
                delete this.windowTimeoutStore[name];
                fx();
            }, delay);
        }
    }

    _setText(selector, text) {
        qsa(this.myTableHolder, selector).forEach((el) => {
            el.textContent = String(text);
        });
    }

    _call(name) {
        if (typeof this[name] === 'function') this[name](this);
    }

    _emit(name, detail = {}) {
        this.myTableHolder.dispatchEvent(
            new CustomEvent(`tfs:${name}`, { bubbles: true, detail: { instance: this, ...detail } }),
        );
    }

    _error(message, error) {
        if (typeof this.onError === 'function') {
            this.onError(message, error);
            return;
        }
        console.error(message, error);
        if (typeof window.alert === 'function') window.alert(message);
    }

    _markReady() {
        if (this._readyResolved) return;
        this._readyResolved = true;
        this._emit('ready');
        this._resolveReady(this);
    }

    _templateFragment() {
        if (!this._templateFragmentCache || this._templateFragmentSource !== this.templateRow) {
            this._templateFragmentSource = this.templateRow;
            this._templateFragmentCache = fragmentFromHTML(this.templateRow || '');
        }
        return this._templateFragmentCache;
    }

    _firstRow() {
        if (this.useJSON) {
            const fragment = this._templateFragment();
            return qs(fragment, 'tr') || fragment.firstElementChild;
        }
        return this.myRows[0] || null;
    }

    profileStarter(name) {
        if (this.debug === true) {
            console.time(`tfs:${name}`);
            if (this.profile === true && console.profile) console.profile(name);
        }
    }

    profileEnder(name) {
        if (this.debug === true) {
            if (this.profile === true && console.profileEnd) console.profileEnd(name);
            console.timeEnd(`tfs:${name}`);
        }
    }

    debugger() {
        if (this.debug !== true) return;
        console.groupCollapsed('TableFilterSort state');
        console.log('sorted', this.myRowsSorted);
        console.log('has filter', this.hasFilter(), this.cfi);
        console.log('matching', this.myRowsMatching);
        console.log('visible', this.myRowsVisible);
        console.log('dictionary', this.dataDictionary);
        console.groupEnd();
    }

    // =====================================================================
    // PUBLIC API (v1 compatible)
    // =====================================================================

    getVar(variableName) {
        return variableName in this ? this[variableName] : undefined;
    }

    setVar(variableName, value) {
        this[variableName] = value;
        return this;
    }

    updateDataDictionaryForCategoryRow(category, rowID, newValue) {
        return this.replaceRowValue(category, rowID, newValue);
    }

    /** remove all listeners, timers and observers */
    destroy() {
        this._offs.forEach((off) => off());
        this._offs = [];
        Object.keys(this.windowTimeoutStore).forEach((name) => this.windowTimeoutStoreSetter(name));
        this._renderPending = false;
        if (this._resizeObserver) this._resizeObserver.disconnect();
        this._autocompletes.forEach((ac) => ac.destroy());
        this._autocompletes = [];
        this.myTableHolder.classList.remove('tfs-sticky', this.fixedHeaderClass);
        delete this.myTableHolder.tableFilterSort;
    }
}

/** clean up state that came from a URL or the server */
function sanitiseState(key, value) {
    const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    const scalar = (v) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
    switch (key) {
        case 'pge': {
            const n = parseInt(value, 10);
            return Number.isInteger(n) && n >= 0 ? n : 0;
        }
        case 'csr':
            if (!isPlainObject(value)) return undefined;
            return {
                sct: scalar(value.sct) ? String(value.sct) : '',
                sdi: value.sdi === 'desc' ? 'desc' : 'asc',
            };
        case 'cfi': {
            if (!isPlainObject(value)) return undefined;
            const clean = {};
            Object.keys(value).forEach((category) => {
                const entries = Array.isArray(value[category]) ? value[category] : [value[category]];
                const list = entries.filter(isPlainObject).map((entry) => {
                    const out = {};
                    ['vtm', 'ivl', 'gt', 'lt'].forEach((k) => {
                        if (scalar(entry[k])) out[k] = entry[k];
                    });
                    return out;
                });
                if (list.length) clean[category] = list;
            });
            return clean;
        }
        case 'mfv':
            return Array.isArray(value) ? value.filter(scalar).map(String) : undefined;
        case 'cfc':
            return Array.isArray(value) ? value.filter(scalar).map(String) : undefined;
        case 'cfx': {
            if (!isPlainObject(value)) return undefined;
            // (form encoding turns `true` into "true" / "1")
            const clean = {};
            Object.keys(value).forEach((category) => {
                if ([true, 'true', 1, '1'].includes(value[category])) clean[category] = true;
            });
            return clean;
        }
        default:
            return value;
    }
}

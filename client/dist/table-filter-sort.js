/*! table-filter-sort v2.0.0 | ISC | no dependencies */
(() => {
  // src/lib/template.js
  var settings = {
    evaluate: /\{\{([\s\S]+?(\}?)+)\}\}/g,
    interpolate: /\{\{=([\s\S]+?)\}\}/g,
    encode: /\{\{!([\s\S]+?)\}\}/g,
    use: /\{\{#([\s\S]+?)\}\}/g,
    useParams: /(^|[^\w$])def(?:\.|\[['"])([\w$.]+)(?:['"]\])?\s*:\s*([\w$.]+|"[^"]+"|'[^']+'|\{[^}]+\})/g,
    define: /\{\{##\s*([\w.$]+)\s*(:|=)([\s\S]+?)#\}\}/g,
    defineParams: /^\s*([\w$]+):([\s\S]+)/,
    conditional: /\{\{\?(\?)?\s*([\s\S]*?)\s*\}\}/g,
    iterate: /\{\{~\s*(?:\}\}|([\s\S]+?)\s*:\s*([\w$]+)\s*(?::\s*([\w$]+))?\s*\}\})/g,
    varname: "it"
  };
  var ENCODE_RULES = { "&": "&#38;", "<": "&#60;", ">": "&#62;", '"': "&#34;", "'": "&#39;", "/": "&#47;" };
  var MATCH_HTML = /&(?!#?\w+;)|<|>|"|'|\//g;
  var encodeHTML = (code) => code ? code.toString().replace(MATCH_HTML, (m) => ENCODE_RULES[m] || m) : "";
  var unescape = (code) => code.replace(/\\('|\\)/g, "$1").replace(/[\r\t\n]/g, " ");
  function resolveDefs(block, def) {
    return String(block).replace(settings.define, (m, code, assign, value) => {
      let name = code;
      if (name.indexOf("def.") === 0) name = name.substring(4);
      if (!(name in def)) {
        if (assign === ":") {
          value.replace(settings.defineParams, (mm, param, v) => {
            def[name] = { arg: param, text: v };
          });
          if (!(name in def)) def[name] = value;
        } else {
          new Function("def", `def['${name}']=${value}`)(def);
        }
      }
      return "";
    }).replace(settings.use, (m, code) => {
      const expanded = code.replace(settings.useParams, (mm, s, d, param) => {
        if (def[d] && def[d].arg && param) {
          const rw = `${d}:${param}`.replace(/'|\\/g, "_");
          def.__exp = def.__exp || {};
          def.__exp[rw] = def[d].text.replace(
            new RegExp(`(^|[^\\w$])${def[d].arg}([^\\w$])`, "g"),
            `$1${param}$2`
          );
          return `${s}def.__exp['${rw}']`;
        }
        return mm;
      });
      const v = new Function("def", `return ${expanded}`)(def);
      return v ? resolveDefs(v, def) : v;
    });
  }
  function compileTemplate(template, def) {
    let sid = 0;
    const str = resolveDefs(template, def || {});
    const body = `var out='${str.replace(/(^|\r|\n)\t* +| +\t*(\r|\n|$)/g, " ").replace(/\r|\n|\t|\/\*[\s\S]*?\*\//g, "").replace(/'|\\/g, "\\$&").replace(settings.interpolate, (m, code) => `'+(${unescape(code)})+'`).replace(settings.encode, (m, code) => `'+encodeHTML(${unescape(code)})+'`).replace(settings.conditional, (m, elsecase, code) => {
      if (elsecase) return code ? `';}else if(${unescape(code)}){out+='` : "';}else{out+='";
      return code ? `';if(${unescape(code)}){out+='` : "';}out+='";
    }).replace(settings.iterate, (m, iterate, vname, iname) => {
      if (!iterate) return "';} } out+='";
      sid += 1;
      const indv = iname || `i${sid}`;
      return `';var arr${sid}=${unescape(iterate)};if(arr${sid}){var ${vname},${indv}=-1,l${sid}=arr${sid}.length-1;while(${indv}<l${sid}){${vname}=arr${sid}[${indv}+=1];out+='`;
    }).replace(settings.evaluate, (m, code) => `';${unescape(code)}out+='`)}';return out;`.replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/\r/g, "\\r").replace(/(\s|;|\}|^|\{)out\+='';/g, "$1").replace(/\+''/g, "");
    const fn = new Function(settings.varname, "encodeHTML", body);
    return (it) => fn(it, encodeHTML);
  }

  // src/defaults.js
  function createDefaults() {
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
      maximumRowsForHideIdentical: 5e3,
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
      validDataTypes: ["date", "number", "boolean", "string"],
      /** prefix for localStorage keys */
      storageKeyPrefix: "TFS_",
      // ------------------------------------------------------------------
      // DATA (JSON mode)
      // ------------------------------------------------------------------
      /** rows as { rowID: { Category: value|[values] } } - providing this switches on JSON mode */
      rowRawData: null,
      /** map of short keys used in rowRawData to their real category names, e.g. { c: 'Colour' } */
      rawDataFieldKey: null,
      /** doT template for one row (JSON mode). Empty = read from the page (see templateRowSelector / the single tbody row) */
      templateRow: "",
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
      placeholderValue: "N/A",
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
      serverConnectionURL: "/tfs/",
      /** code shared by all pages that share the same saved filters ('' = no filter saving) */
      filtersParentPageID: "",
      /** code shared by all pages that share the same favourites ('' = no favourites saving) */
      favouritesParentPageID: "",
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
      greaterThanLabel: "&gt; ",
      lowerThanLabel: "&lt; ",
      keywordPlaceholder: "separate phrases by comma",
      favouritesFilterLabel: "\u2764 \u2764 \u2764",
      inverseSelectionHTML: '<i class="material-icons">flip</i>',
      inverseSelectionTitle: "invert selection",
      excludeSelectionHTML: '<i class="material-icons">block</i>',
      excludeSelectionTitle: "exclude the selection (instead of must have)",
      /** shown in the "current filter" summary in front of excluded values */
      excludedSummaryLabel: "not",
      modalCloseLabel: "close",
      errorMessage: "ERROR!",
      loadErrorMessage: "Error - trying it again ...",
      paginationLabel: "Pagination",
      /** heading of the common content box when it has no data-title attribute */
      commonContentLabel: "Common info",
      // ------------------------------------------------------------------
      // SELECTORS - where things are in your HTML
      // ------------------------------------------------------------------
      tableSelector: "table.tfs-table",
      rowSelector: "tbody > tr.tfstr",
      filterFormHolderSelector: ".tfs-filter-form-holder",
      filterFormInnerSelector: ".tfs-filter-form-inner",
      matchRowCountSelector: ".match-row-number",
      minRowSelector: ".min-row-number",
      maxRowSelector: ".max-row-number",
      totalRowCountSelector: ".total-row-number",
      visibleRowCountSelector: ".total-showing-row-number select, .total-showing-row-number input",
      paginationSelector: ".pagination",
      filteredCountHolder: ".tfs-match-count-holder",
      unfilteredCountHolder: ".tfs-no-match-count-holder",
      moreRowEntriesSelector: ".tfs-more-entries",
      quickKeywordFilterSelector: 'input[name="QuickKeyword"]',
      sortLinkSelector: "a.sortable",
      showMoreDetailsSelector: ".more",
      moreDetailsSelector: ".hidden",
      favouriteLinkSelector: "a.adf",
      showFavouritesSelector: ".filter-for-favourites a",
      /** attribute marking filterable / sortable values in a row */
      filterItemAttribute: "data-filter",
      /** attribute caching the value of an input in a row */
      inputValueDataAttribute: "data-tfsvalue",
      // ------------------------------------------------------------------
      // CLASSES - added / read by the script
      // ------------------------------------------------------------------
      loadingClass: "loading",
      busyClass: "tfs-busy",
      fixedHeaderClass: "fixed-header",
      filterInUseClass: "tfs-filter-in-use",
      filterNotInUseClass: "tfs-filter-not-in-use",
      filterIsOpenClass: "filter-is-open",
      hasFilterClass: "tfs-has-filter",
      doesNotHaveFilterClass: "tfs-does-not-have-filter",
      hasFavouritesClass: "tfs-has-favourites",
      hasFavouritesInFilterClass: "tfs-has-favourites-in-filter",
      commonContentHolderClass: "tfs-common-content-holder",
      noMatchMessageClass: "no-matches-message",
      showClass: "show",
      hideClass: "hide",
      matchClass: "match",
      notMatchClass: "no-match",
      openedClass: "opened",
      directLinkClass: "dl",
      selectedFilterItem: "dl-on",
      favouriteClass: "fav",
      currentSearchFilterClass: "tfs-current-search-holder",
      openAndCloseFilterFormClass: "tfs-open-filter-form",
      saveAndLoadClass: "tfs-save-and-load",
      clearFilterClass: "tfs-clear",
      sectionFilterClassAppendix: "Filter",
      filterOptionsHolderClass: "tfs-filter-form-options",
      filterGroupClass: "tfs-filter-column",
      groupLabelClass: "tfs-group-label",
      inverseSelectionFilterClass: "inverse-selection",
      excludeSelectionFilterClass: "exclude-selection",
      excludingClass: "excluding",
      sortAscClass: "sort-asc",
      sortDescClass: "sort-desc",
      /** on the holder while keyword results are in ranked order (keywordRanking) */
      rankedClass: "tfs-ranked",
      /** on the holder while a keyword search is sorted by a column instead of ranked (keywordRanking) */
      rankDismissedClass: "tfs-rank-dismissed",
      /** keywordRanking: clicking an element matching this puts ranked order back (a button is added next to the keyword field when the page has none) */
      rankResetSelector: ".tfs-rank-reset",
      rankResetLabel: "Best match first",
      rankResetTitle: "Order the results by how well they match your search",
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
      filterAndSortVariables: ["cfi", "cfc", "cfx", "csr", "pge"],
      /** state saved with favourites */
      favouritesVariables: ["mfv"]
    };
  }

  // src/lib/dom.js
  var qsa = (root, selector) => root ? Array.from(root.querySelectorAll(selector)) : [];
  var qs = (root, selector) => root ? root.querySelector(selector) : null;
  function byAttr(root, attr, value) {
    return qsa(root, `[${attr}]`).filter((el) => el.getAttribute(attr) === String(value));
  }
  function on(root, types, selector, handler, options) {
    const listener = (event) => {
      if (!selector) {
        handler(event, root);
        return;
      }
      const target = event.target instanceof Element ? event.target.closest(selector) : null;
      if (target && root.contains(target)) {
        handler(event, target);
      }
    };
    const names = types.split(/\s+/).filter(Boolean);
    names.forEach((name) => root.addEventListener(name, listener, options));
    return () => names.forEach((name) => root.removeEventListener(name, listener, options));
  }
  var HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
  }
  var inertParser = null;
  function htmlToText(value) {
    const s = String(value ?? "");
    if (s.indexOf("<") === -1 && s.indexOf("&") === -1) {
      return s.trim();
    }
    if (!inertParser) {
      inertParser = document.createElement("template");
    }
    inertParser.innerHTML = s;
    return (inertParser.content.textContent || "").trim();
  }
  function fragmentFromHTML(html) {
    const t = document.createElement("template");
    t.innerHTML = html;
    return t.content;
  }
  var DEFAULT_DISPLAY = {
    TR: "table-row",
    TD: "table-cell",
    TH: "table-cell",
    LI: "list-item",
    SPAN: "inline",
    A: "inline",
    STRONG: "inline",
    EM: "inline",
    TBODY: "table-row-group",
    TABLE: "table"
  };
  var isShown = (el) => !!el && el.isConnected && getComputedStyle(el).display !== "none";
  function show(el) {
    if (!el) return;
    el.hidden = false;
    el.style.display = "";
    if (el.isConnected && getComputedStyle(el).display === "none") {
      el.style.display = DEFAULT_DISPLAY[el.nodeName] || "block";
    }
  }
  function hide(el) {
    if (el) el.style.display = "none";
  }
  function toggle(el, visible) {
    (visible ? show : hide)(el);
  }
  var prefersReducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function slide(el, open, duration = 200) {
    return new Promise((resolve) => {
      if (!el) {
        resolve();
        return;
      }
      if (typeof el.getAnimations === "function") {
        el.getAnimations().forEach((a) => a.cancel());
      }
      if (open) show(el);
      const canAnimate = duration > 0 && typeof el.animate === "function" && !prefersReducedMotion() && el.isConnected;
      if (!canAnimate) {
        if (!open) hide(el);
        resolve();
        return;
      }
      const height = `${el.scrollHeight}px`;
      const animation = el.animate(
        [
          { height: open ? "0px" : height, overflow: "hidden" },
          { height: open ? height : "0px", overflow: "hidden" }
        ],
        { duration, easing: "ease" }
      );
      animation.onfinish = () => {
        if (!open) hide(el);
        resolve();
      };
      animation.oncancel = () => resolve();
    });
  }
  var documentTop = (el) => el.getBoundingClientRect().top + window.scrollY;
  function isOnScreen(el) {
    const rect = el.getBoundingClientRect();
    return rect.bottom >= 0 && rect.top <= window.innerHeight;
  }

  // src/lib/values.js
  function isEmptyValue(value) {
    if (value === void 0 || value === null || value === "" || value === false || value === 0 || value === "0") {
      return true;
    }
    if (Array.isArray(value)) {
      return value.length === 0;
    }
    if (typeof value === "object") {
      return Object.keys(value).length === 0;
    }
    return false;
  }
  function findDataTypeOfValue(value) {
    if (isEmptyValue(value)) return "";
    if (Array.isArray(value)) return "array";
    if (typeof value === "object") return "object";
    if (value === true) return "boolean";
    return isNaN(value) ? "string" : "number";
  }
  function parseDate(value) {
    if (typeof value !== "string") return null;
    const s = value.trim();
    let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (m) {
      const d = new Date(+m[3], +m[2] - 1, +m[1]);
      return d.getMonth() + 1 === +m[2] ? d.getTime() : null;
    }
    m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (m) {
      const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
      return d.getMonth() + 1 === +m[2] ? d.getTime() : null;
    }
    return null;
  }
  var isDate = (value) => parseDate(value) !== null;
  function toNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    if (typeof value === "boolean") return value ? 1 : 0;
    const s = String(value).trim();
    if (s !== "" && !Number.isNaN(Number(s))) return Number(s);
    const n = parseFloat(s.replace(/[^0-9.-]/g, ""));
    return Number.isNaN(n) ? 0 : n;
  }
  var EMPTY_FOR_TYPE = { date: "", number: 0, boolean: false, object: null, string: "", "": "" };
  function validateValue(value, dataType = "") {
    if (isEmptyValue(value)) {
      return Object.prototype.hasOwnProperty.call(EMPTY_FOR_TYPE, dataType) ? EMPTY_FOR_TYPE[dataType] : "";
    }
    if (Array.isArray(value)) {
      return value.map((v) => validateValue(v, dataType));
    }
    if (typeof value === "object") {
      return value;
    }
    switch (dataType) {
      case "date":
        return isDate(value) ? value : "";
      case "number":
        return toNumber(value);
      case "boolean":
        return value === true;
      default:
        return String(value).trim();
    }
  }
  function joinRecursively(value, glue = " ") {
    const out = [];
    const walk = (v) => {
      if (v === null || v === void 0) return;
      if (typeof v === "string" || typeof v === "number") {
        out.push(v);
      } else if (Array.isArray(v)) {
        v.forEach(walk);
      } else if (typeof v === "object") {
        Object.keys(v).forEach((k) => walk(v[k]));
      }
    };
    walk(value);
    return out.join(glue);
  }
  var collator = typeof Intl !== "undefined" ? new Intl.Collator(void 0, { numeric: true, sensitivity: "base" }) : null;
  var compareStrings = (a, b) => {
    const x = String(a);
    const y = String(b);
    if (collator) return collator.compare(x, y);
    const lx = x.toLowerCase();
    const ly = y.toLowerCase();
    if (lx === ly) return 0;
    return lx > ly ? 1 : -1;
  };
  var compareNumbers = (a, b) => toNumber(a) - toNumber(b);
  var compareDates = (a, b) => {
    const x = parseDate(a);
    const y = parseDate(b);
    if (x === y) return 0;
    if (x === null) return -1;
    if (y === null) return 1;
    return x - y;
  };
  function comparatorFor(dataType) {
    if (dataType === "number") return compareNumbers;
    if (dataType === "date") return compareDates;
    return compareStrings;
  }

  // src/lib/jsurl.js
  function encode(s) {
    return !/[^\w\-.]/.test(s) ? s : s.replace(/[^\w\-.]/g, (ch) => {
      if (ch === "$") return "!";
      const code = ch.charCodeAt(0);
      return code < 256 ? `*${`00${code.toString(16)}`.slice(-2)}` : `**${`0000${code.toString(16)}`.slice(-4)}`;
    });
  }
  function stringify(v) {
    switch (typeof v) {
      case "number":
        return Number.isFinite(v) ? `~${v}` : "~null";
      case "boolean":
        return `~${v}`;
      case "string":
        return `~'${encode(v)}`;
      case "object": {
        if (!v) return "~null";
        const parts = [];
        if (Array.isArray(v)) {
          for (let i = 0; i < v.length; i++) {
            parts[i] = stringify(v[i]) || "~null";
          }
          return `~(${parts.join("") || "~"})`;
        }
        Object.keys(v).forEach((key) => {
          const val = stringify(v[key]);
          if (val) parts.push(encode(key) + val);
        });
        return `~(${parts.join("~")})`;
      }
      default:
        return void 0;
    }
  }
  var RESERVED = { true: true, false: false, null: null };
  function parse(input) {
    if (!input) return input;
    const s = input.replace(/%(25)*27/g, "'");
    const len = s.length;
    let i = 0;
    const eat = (expected) => {
      if (s.charAt(i) !== expected) {
        throw new Error(`bad JSURL syntax: expected ${expected}, got ${s.charAt(i)}`);
      }
      i++;
    };
    const decode = () => {
      let beg = i;
      let r = "";
      let ch;
      while (i < len && (ch = s.charAt(i)) !== "~" && ch !== ")") {
        if (ch === "*") {
          if (beg < i) r += s.substring(beg, i);
          if (s.charAt(i + 1) === "*") {
            r += String.fromCharCode(parseInt(s.substring(i + 2, i + 6), 16));
            beg = i += 6;
          } else {
            r += String.fromCharCode(parseInt(s.substring(i + 1, i + 3), 16));
            beg = i += 3;
          }
        } else if (ch === "!") {
          if (beg < i) r += s.substring(beg, i);
          r += "$";
          beg = ++i;
        } else {
          i++;
        }
      }
      return r + s.substring(beg, i);
    };
    const parseOne = () => {
      let result;
      eat("~");
      const ch = s.charAt(i);
      if (ch === "(") {
        i++;
        if (s.charAt(i) === "~") {
          result = [];
          if (s.charAt(i + 1) === ")") {
            i++;
          } else {
            do {
              result.push(parseOne());
            } while (s.charAt(i) === "~");
          }
        } else {
          result = {};
          if (s.charAt(i) !== ")") {
            do {
              const key = decode();
              const value = parseOne();
              if (key !== "__proto__" && key !== "constructor" && key !== "prototype") {
                result[key] = value;
              }
            } while (s.charAt(i) === "~" && ++i);
          }
        }
        eat(")");
      } else if (ch === "'") {
        i++;
        result = decode();
      } else {
        const beg = i++;
        while (i < len && /[^)~]/.test(s.charAt(i))) i++;
        const sub = s.substring(beg, i);
        if (/[\d-]/.test(ch)) {
          result = parseFloat(sub);
        } else {
          if (!Object.prototype.hasOwnProperty.call(RESERVED, sub)) {
            throw new Error(`bad value keyword: ${sub}`);
          }
          result = RESERVED[sub];
        }
      }
      return result;
    };
    return parseOne();
  }
  function tryParse(s, fallback) {
    try {
      return parse(s);
    } catch {
      return fallback;
    }
  }
  var jsurl_default = { stringify, parse, tryParse };

  // src/lib/http.js
  function toFormParams(data) {
    const pairs = [];
    const add = (key, raw) => {
      const value = typeof raw === "function" ? raw() : raw;
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value == null ? "" : value)}`);
    };
    const build = (prefix, value) => {
      if (Array.isArray(value)) {
        value.forEach((v, i) => {
          if (/\[\]$/.test(prefix)) {
            add(prefix, v);
          } else {
            build(`${prefix}[${typeof v === "object" && v != null ? i : ""}]`, v);
          }
        });
      } else if (value !== null && typeof value === "object") {
        Object.keys(value).forEach((name) => build(`${prefix}[${name}]`, value[name]));
      } else {
        add(prefix, value);
      }
    };
    Object.keys(data).forEach((key) => build(key, data[key]));
    return pairs.join("&");
  }
  var AJAX_HEADERS = { "X-Requested-With": "XMLHttpRequest" };
  async function request(url, init2) {
    const response = await fetch(url, { credentials: "same-origin", ...init2 });
    if (!response.ok) {
      throw new Error(`TableFilterSort: ${init2.method || "GET"} ${url} failed with HTTP ${response.status}`);
    }
    return response;
  }
  async function postForm(url, data) {
    const response = await request(url, {
      method: "POST",
      headers: {
        ...AJAX_HEADERS,
        Accept: "text/plain, text/html, */*; q=0.01",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8"
      },
      body: toFormParams(data)
    });
    return (await response.text()).trim();
  }
  async function getJSON(url) {
    const response = await request(url, {
      method: "GET",
      headers: { ...AJAX_HEADERS, Accept: "application/json, text/javascript, */*; q=0.01" }
    });
    return response.json();
  }

  // src/lib/modal.js
  function safeUrl(url) {
    try {
      const parsed = new URL(String(url).trim(), window.location.href);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : null;
    } catch {
      return null;
    }
  }
  function openIframeModal(url, { closeLabel = "close", className = "tfs-modal", onClose } = {}) {
    const src = safeUrl(url);
    if (!src) {
      throw new Error(`TableFilterSort: refusing to open unsafe modal URL "${url}"`);
    }
    const dialog = document.createElement("dialog");
    dialog.className = className;
    dialog.setAttribute("aria-label", closeLabel);
    const close = document.createElement("button");
    close.type = "button";
    close.className = `${className}-close`;
    close.textContent = closeLabel;
    const frame = document.createElement("iframe");
    frame.className = `${className}-frame`;
    frame.id = "tfs-pop-up-i-frame";
    frame.name = "tfs-pop-up-i-frame";
    frame.src = src;
    dialog.append(close, frame);
    document.body.append(dialog);
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (typeof onClose === "function") onClose();
    });
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }
    return dialog;
  }

  // src/lib/autocomplete.js
  var uid = 0;
  var escapeRegExp = (s) => s.replace(/[-\\^$*+?.()|[\]{}]/g, "\\$&");
  function highlight(text, term) {
    const t = term.trim();
    if (!t) return escapeHtml(text);
    return String(text).split(new RegExp(`(${escapeRegExp(t)})`, "gi")).map((part, i) => i % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)).join("");
  }
  var Autocomplete = class {
    /**
     * @param {HTMLInputElement} input
     * @param {object} options
     * @param {() => Array<string|number>} options.list
     * @param {(value: string) => void} options.onSelect
     * @param {(value: string) => boolean} [options.isExcluded]  hide already chosen values
     * @param {number} [options.minChars=2]
     * @param {number} [options.maxItems=10]
     * @param {boolean} [options.autoFirst=true]
     * @param {boolean} [options.restrictToList=true]  undo the last keystroke when it leaves no matches
     */
    constructor(input, options) {
      this.input = input;
      this.options = { minChars: 2, maxItems: 10, autoFirst: true, restrictToList: true, isExcluded: () => false, ...options };
      this.items = [];
      this.index = -1;
      this.isOpen = false;
      uid += 1;
      const id = `tfs-ac-${uid}`;
      this.container = document.createElement("div");
      this.container.className = "awesomplete";
      input.parentNode.insertBefore(this.container, input);
      this.container.append(input);
      this.ul = document.createElement("ul");
      this.ul.id = `${id}-list`;
      this.ul.hidden = true;
      this.ul.setAttribute("role", "listbox");
      this.status = document.createElement("span");
      this.status.className = "visually-hidden";
      this.status.setAttribute("role", "status");
      this.status.setAttribute("aria-live", "polite");
      this.container.append(this.ul, this.status);
      input.setAttribute("autocomplete", "off");
      input.setAttribute("role", "combobox");
      input.setAttribute("aria-autocomplete", "list");
      input.setAttribute("aria-expanded", "false");
      input.setAttribute("aria-controls", this.ul.id);
      this.handlers = {
        input: () => this.evaluate(),
        blur: () => this.close(),
        keydown: (e) => this.onKeydown(e),
        mousedown: (e) => {
          const li = e.target instanceof Element ? e.target.closest('li[role="option"]') : null;
          if (li && this.ul.contains(li)) {
            e.preventDefault();
            this.select(Number(li.dataset.index));
          }
        }
      };
      input.addEventListener("input", this.handlers.input);
      input.addEventListener("blur", this.handlers.blur);
      input.addEventListener("keydown", this.handlers.keydown);
      this.ul.addEventListener("mousedown", this.handlers.mousedown);
    }
    suggestions(term) {
      const needle = term.toLowerCase();
      const { list, isExcluded, maxItems } = this.options;
      return list().map(String).filter((v) => v.toLowerCase().includes(needle) && !isExcluded(v)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).slice(0, maxItems);
    }
    evaluate() {
      const value = this.input.value;
      const term = value.trim();
      if (term.length < this.options.minChars) {
        this.close();
        return;
      }
      const items = this.suggestions(term);
      if (items.length === 0) {
        const wasOpen = this.isOpen;
        this.close();
        if (wasOpen && this.options.restrictToList) {
          this.input.value = value.slice(0, -1);
          this.evaluate();
        }
        return;
      }
      this.items = items;
      this.ul.innerHTML = items.map(
        (item, i) => `<li role="option" id="${this.ul.id}-${i}" data-index="${i}" aria-selected="false">${highlight(item, term)}</li>`
      ).join("");
      this.status.textContent = `${items.length} results available`;
      this.open();
      this.goto(this.options.autoFirst ? 0 : -1);
    }
    open() {
      this.ul.hidden = false;
      this.isOpen = true;
      this.input.setAttribute("aria-expanded", "true");
    }
    close() {
      if (!this.isOpen) return;
      this.ul.hidden = true;
      this.isOpen = false;
      this.index = -1;
      this.input.setAttribute("aria-expanded", "false");
      this.input.removeAttribute("aria-activedescendant");
    }
    goto(index) {
      const lis = this.ul.children;
      if (this.index > -1 && lis[this.index]) lis[this.index].setAttribute("aria-selected", "false");
      this.index = index;
      if (index > -1 && lis[index]) {
        lis[index].setAttribute("aria-selected", "true");
        this.input.setAttribute("aria-activedescendant", lis[index].id);
        if (typeof lis[index].scrollIntoView === "function") lis[index].scrollIntoView({ block: "nearest" });
      } else {
        this.input.removeAttribute("aria-activedescendant");
      }
    }
    onKeydown(event) {
      if (!this.isOpen) return;
      const count = this.items.length;
      switch (event.key) {
        case "Enter":
          if (this.index > -1) {
            event.preventDefault();
            this.select(this.index);
          }
          break;
        case "Escape":
          event.preventDefault();
          this.close();
          break;
        case "ArrowDown":
          event.preventDefault();
          this.goto(this.index < count - 1 ? this.index + 1 : count ? 0 : -1);
          break;
        case "ArrowUp":
          event.preventDefault();
          this.goto(this.index > 0 ? this.index - 1 : count - 1);
          break;
        default:
      }
    }
    select(index) {
      const value = this.items[index];
      if (value === void 0) return;
      this.close();
      this.input.value = "";
      this.options.onSelect(value);
    }
    destroy() {
      this.input.removeEventListener("input", this.handlers.input);
      this.input.removeEventListener("blur", this.handlers.blur);
      this.input.removeEventListener("keydown", this.handlers.keydown);
      this.ul.removeEventListener("mousedown", this.handlers.mousedown);
    }
  };

  // src/lib/storage.js
  function store() {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }
  function readJSON(key, fallback) {
    const s = store();
    if (!s) return fallback;
    let raw;
    try {
      raw = s.getItem(key);
    } catch {
      return fallback;
    }
    if (raw === null || raw === "undefined" || raw === "") return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  function writeJSON(key, value) {
    const s = store();
    if (!s) return;
    try {
      s.setItem(key, JSON.stringify(value));
    } catch {
    }
  }

  // src/lib/ranking.js
  var RANK_POINTS = {
    exact: 8,
    wholeWord: 3,
    wordStart: 1.5,
    inside: 0.25,
    phrase: 1.5
  };
  var START_BONUS_LENGTH = 40;
  var NOT_A_WORD = /[^\p{L}\p{N}]+/gu;
  function normaliseForRanking(text) {
    return String(text ?? "").toLowerCase().replace(NOT_A_WORD, " ").trim();
  }
  function startBonus(position) {
    return 1 + 0.5 * Math.max(0, 1 - position / START_BONUS_LENGTH);
  }
  function wordPoints(text, word) {
    let best = 0;
    let from = 0;
    while (from <= text.length) {
      const at = text.indexOf(word, from);
      if (at === -1) break;
      const startsWord = at === 0 || text[at - 1] === " ";
      const end = at + word.length;
      const endsWord = end === text.length || text[end] === " ";
      let points = RANK_POINTS.inside;
      if (startsWord && endsWord) points = RANK_POINTS.wholeWord;
      else if (startsWord) points = RANK_POINTS.wordStart;
      points *= startBonus(at);
      if (points > best) best = points;
      from = at + 1;
    }
    return best;
  }
  function fieldPoints(text, phrase) {
    if (!text || !phrase) return 0;
    if (text === phrase) return RANK_POINTS.exact * startBonus(0);
    const words = phrase.split(" ");
    let points = 0;
    words.forEach((word) => {
      points += wordPoints(text, word);
    });
    points /= words.length;
    if (words.length > 1) {
      const at = ` ${text} `.indexOf(` ${phrase} `);
      if (at !== -1) points += RANK_POINTS.phrase * startBonus(at);
    }
    return points;
  }
  function rowScore(fieldTexts, phrases, weights, otherWeight) {
    let best = 0;
    phrases.forEach((phrase) => {
      let total = 0;
      Object.keys(fieldTexts).forEach((field) => {
        const weight = Object.prototype.hasOwnProperty.call(weights, field) ? weights[field] : otherWeight;
        if (!weight) return;
        let fieldBest = 0;
        fieldTexts[field].forEach((text) => {
          const points = fieldPoints(text, phrase);
          if (points > fieldBest) fieldBest = points;
        });
        total += weight * fieldBest;
      });
      if (total > best) best = total;
    });
    return best;
  }

  // src/TableFilterSort.js
  var own = (obj, key) => obj != null && Object.prototype.hasOwnProperty.call(obj, key);
  var unhide = (el) => {
    if (el.style.display === "none") el.style.display = "";
  };
  var FORM_ELEMENTS = "input, select, textarea";
  var FAVOURITE_FILTER = () => [{ vtm: "on", ivl: "on" }];
  var instanceCount = 0;
  var TableFilterSort = class _TableFilterSort {
    /**
     * @param {Element|string} holder  the `.tfs-holder` element (or a selector)
     * @param {object} [options]       see src/defaults.js
     */
    constructor(holder, options = {}) {
      const element = typeof holder === "string" ? document.querySelector(holder) : holder;
      if (!(element instanceof Element)) {
        throw new Error(`TableFilterSort: holder "${holder}" not found`);
      }
      if (element.tableFilterSort instanceof _TableFilterSort) {
        return element.tableFilterSort;
      }
      Object.assign(this, createDefaults());
      Object.keys(options).forEach((key) => {
        if (options[key] !== void 0 && key !== "myObject" && key !== "myObjects") {
          this[key] = options[key];
        }
      });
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
      this.idPrefix = instanceCount === 0 ? "TFS_" : `TFS${instanceCount}_`;
      instanceCount += 1;
      this.myTableHolder = element;
      element.tableFilterSort = this;
      this.canPushState = false;
      this.urlToLoad = "";
      this.baseURL = "";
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
      this._rankTextCache = /* @__PURE__ */ new Map();
      this._rankedRows = null;
      this.myRowScores = null;
      this._rankingDismissedFor = null;
      this._optionSets = {};
      this._dirtyOptions = /* @__PURE__ */ new Set();
      this._rowElements = /* @__PURE__ */ new Map();
      this._shown = /* @__PURE__ */ new Map();
      this._matched = /* @__PURE__ */ new Map();
      this._allRowIDs = /* @__PURE__ */ new Set();
      this._autocompletes = [];
      this._usedIds = /* @__PURE__ */ new Set();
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
      this._call("initFX1");
      this._setText(this.matchRowCountSelector, "...");
      this.windowTimeoutStoreSetter("init", () => this.initData(), this.millisecondsBetweenActionsShort);
      return this;
    }
    initData() {
      try {
        this.turnHTMLIntoJSON();
        this.dataSampling();
        this.filterItemCollector();
        this.dataDictionaryCollector();
        this.hideIdenticalCols();
        this.findDefaultSort();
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
      this._call("initFX2");
      this.canPushState = true;
      if (this.startWithOpenFilter) {
        this.windowTimeoutStoreSetter("openFilter", () => this.toggleFilterForm(true), 300);
      }
    }
    setHTMLAndTemplateRow() {
      this.profileStarter("setHTMLAndTemplateRow");
      const holder = this.myTableHolder;
      if (this.rowRawData !== null && typeof this.rowRawData === "object") {
        this.useJSON = true;
      }
      this.myFilterFormHolder = qs(holder, this.filterFormHolderSelector) || document.createElement("div");
      this.myFilterFormInner = qs(this.myFilterFormHolder, this.filterFormInnerSelector) || document.createElement("div");
      this.myTable = qs(holder, this.tableSelector);
      if (!this.myTable) {
        throw new Error(`TableFilterSort: no table matching "${this.tableSelector}"`);
      }
      this.myTableHead = this.myTable.tHead || document.createElement("thead");
      this.myTableBody = this.myTable.tBodies[0] || this.myTable.appendChild(document.createElement("tbody"));
      if (this.useJSON) {
        if (!this.templateRow && typeof this.templateRowCompiled !== "function") {
          const source = qs(holder, this.templateRowSelector);
          if (source) {
            this.templateRow = source.nodeName === "TEMPLATE" ? source.innerHTML : source.textContent;
          } else if (qsa(this.myTable, this.rowSelector).length === 1) {
            this.buildTemplateRow();
          }
        }
        if (this.templateRow && typeof this.templateRowCompiled !== "function") {
          this.templateRowCompiled = this.templateCompiler(this.templateRow);
        }
        if (typeof this.templateRowCompiled !== "function") {
          throw new Error("TableFilterSort: JSON mode (rowRawData) needs a row template");
        }
      }
      if (this.fixedTableLayout) {
        this.myTable.style.tableLayout = "fixed";
      }
      this.baseURL = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      this.profileEnder("setHTMLAndTemplateRow");
    }
    /** read the row IDs (and in HTML mode the row elements) */
    collectRows() {
      this.profileStarter("collectRows");
      this._rowElements.clear();
      if (this.useJSON) {
        this.myRowsSorted = Object.keys(this.rowRawData);
        this.myTableBody.textContent = "";
        this.myRows = [];
      } else {
        this.myRows = qsa(this.myTable, this.rowSelector);
        this.myRowsSorted = this.myRows.map((row, i) => {
          if (!row.id) row.id = `tfs-row-${i}`;
          this._rowElements.set(row.id, row);
          row.classList.add(this.hideClass);
          row.classList.remove(this.showClass);
          this._shown.set(row.id, false);
          return row.id;
        });
      }
      this._allRowIDs = new Set(this.myRowsSorted);
      this.myRowsTotalCount = this.myRowsSorted.length;
      this.profileEnder("collectRows");
    }
    whatIsIncluded() {
      const removeSaveAndLoad = (type) => qsa(this.myTableHolder, `.${this.saveAndLoadClass}.${type}`).forEach((el) => el.remove());
      this.hasFavouritesSaving = typeof this.favouritesParentPageID === "string" && this.favouritesParentPageID !== "";
      if (!this.hasFavouritesSaving) removeSaveAndLoad("favourites");
      this.hasFilterSaving = typeof this.filtersParentPageID === "string" && this.filtersParentPageID !== "";
      if (!this.hasFilterSaving) removeSaveAndLoad("filters");
      if (this.hasFavourites === null) {
        const scope = this.useJSON ? this._templateFragment() : this.myTableBody;
        this.hasFavourites = !!qs(scope, this.favouriteLinkSelector);
      }
      if (this.hasKeywordSearch) this.dataDictionaryBuildCategory("Keyword");
      if (this.hasFavourites) this.dataDictionaryBuildCategory("Favourites");
    }
    /** HTML mode: read every `[data-filter]` value into rowRawData */
    turnHTMLIntoJSON() {
      this.profileStarter("turnHTMLIntoJSON");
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
      this.profileEnder("turnHTMLIntoJSON");
    }
    /** work out data types (and short-key mapping) from the raw data */
    dataSampling() {
      this.profileStarter("dataSampling");
      const map = this.rawDataFieldKey;
      if (map && typeof map === "object") {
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
        first ? qsa(first, FORM_ELEMENTS).map((el) => el.getAttribute(this.filterItemAttribute)) : []
      );
      Object.values(this.rowRawData).forEach((row) => {
        Object.keys(row).forEach((category) => {
          this.dataDictionaryBuildCategory(category);
          const dd = this.dataDictionary[category];
          if (dd.IsEditable === null) {
            dd.IsEditable = editable.has(category);
          }
          if (dd.DataType === "") {
            let raw = row[category];
            while (Array.isArray(raw)) {
              raw = raw[0];
              dd.CanSort = false;
            }
            const type = findDataTypeOfValue(raw);
            if (type === "object") {
              dd.CanFilter = false;
              dd.CanSort = false;
              dd.IsEditable = false;
            }
            dd.DataType = type;
          }
        });
      });
      this.profileEnder("dataSampling");
    }
    // =====================================================================
    // COLLECTORS / DATA DICTIONARY
    // =====================================================================
    /** fill the data dictionary (Values + Options) and the keyword index */
    filterItemCollector() {
      this.profileStarter("filterItemCollector");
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
            if (searchable) keywords.push(joinRecursively(value, " "));
          });
        });
        this.addValueToRow("Keyword", rowID, htmlToText(keywords.join(" ")).replace(/\s+/g, " "));
      });
      this.profileEnder("filterItemCollector");
    }
    /** decide what can be sorted / filtered */
    dataDictionaryCollector() {
      this.profileStarter("dataDictionaryCollector");
      this._sortLinks = /* @__PURE__ */ new Map();
      qsa(this.myTable, this.sortLinkSelector).forEach((link) => {
        const field = link.getAttribute("data-sort-field");
        if (!this._sortLinks.has(field)) this._sortLinks.set(field, link);
      });
      Object.keys(this.dataDictionary).forEach((category) => {
        this.dataDictionaryBuildCategory(category);
        const dd = this.dataDictionary[category];
        const sortLink = this._sortLinks.get(category);
        if (dd.CanSort === void 0 || dd.CanSort === null) {
          dd.CanSort = !!sortLink;
        }
        this.dataDictionarySorter(category);
        if (dd.CanFilter === void 0 || dd.CanFilter === null) {
          if (category === "Keyword" || category === "ID") {
            dd.CanFilter = false;
          } else if (this.includeInFilter.length > 0 && !this.includeInFilter.includes(category)) {
            dd.CanFilter = false;
          } else if (this.excludeFromFilter.includes(category)) {
            dd.CanFilter = false;
          } else if (sortLink && sortLink.getAttribute("data-sort-only") === "true") {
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
      this.profileEnder("dataDictionaryCollector");
    }
    dataDictionaryBuildCategory(category) {
      let dd = this.dataDictionary[category];
      if (!dd) {
        dd = {};
        this.dataDictionary[category] = dd;
      }
      if (dd.Built === void 0) {
        if (dd.Label === void 0) dd.Label = String(category).split("-").join(" ");
        if (dd.CanFilter === void 0) dd.CanFilter = null;
        if (dd.CanSort === void 0) dd.CanSort = null;
        if (dd.DataType === void 0) dd.DataType = "";
        if (dd.Options === void 0) dd.Options = [];
        if (dd.Values === void 0) dd.Values = {};
        if (dd.IsEditable === void 0) dd.IsEditable = null;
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
        console.warn("TableFilterSort: can only remove primitive values from rows");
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
      if (category === "Keyword") return;
      const dd = this.dataDictionaryBuildCategory(category);
      const v = this.validateValue(category, value);
      if (isEmptyValue(v)) return;
      if (Array.isArray(v)) {
        v.forEach((item) => this.addOptionToCategory(category, item));
        return;
      }
      if (typeof v === "object") return;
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
      const type = forcedDataType !== void 0 ? forcedDataType : this.dataDictionary[category] ? this.dataDictionary[category].DataType : "";
      return validateValue(value, type);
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
      dd.Options.sort(dd.DataType === "number" ? (a, b) => toNumber(a) - toNumber(b) : compareStrings);
      this._dirtyOptions.delete(category);
    }
    /**
     * Columns with only one value in the whole table are removed from the
     * rows and shown once in the "common content" box instead.
     */
    hideIdenticalCols() {
      this.profileStarter("hideIdenticalCols");
      const commonHolder = qs(this.myTableHolder, `.${this.commonContentHolderClass}`);
      if (this.myRowsTotalCount > this.maximumRowsForHideIdentical) {
        if (commonHolder) commonHolder.remove();
        this.profileEnder("hideIdenticalCols");
        return;
      }
      const attr = this.filterItemAttribute;
      if (this.useJSON) {
        this.myTableBody.innerHTML = this.templateRow || "";
      }
      const byCategory = /* @__PURE__ */ new Map();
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
            if (value !== "" && !el.classList.contains("ignore-content")) {
              items.push(
                `<li class="${this.filterGroupClass}"><strong>${this.getCategoryLabel(category)}:</strong> <span>${value}</span></li>`
              );
              added = true;
            }
          }
          if (el.matches("input, select, textarea, button")) return;
          const parent = el.parentElement;
          el.remove();
          templateChanged = true;
          if (!parent) return;
          if (parent.nodeName === "LI") {
            hide(parent);
          } else if (parent.nodeName === "TD" && parent.children.length === 0) {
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
        this.myTableBody.textContent = "";
      }
      if (commonHolder) {
        if (items.length > 0) {
          const title = commonHolder.getAttribute("data-title") || this.commonContentLabel;
          const list = `<ul>${items.join("")}</ul>`;
          commonHolder.innerHTML = this.commonContentOpen === "always" ? `<div class="${this.commonContentHolderClass}-inner"><h3>${escapeHtml(title)}</h3>${list}</div>` : `<details class="${this.commonContentHolderClass}-inner"${this.commonContentOpen ? " open" : ""}><summary><h3>${escapeHtml(title)}</h3></summary>${list}</details>`;
        } else {
          commonHolder.remove();
        }
      }
      this.profileEnder("hideIdenticalCols");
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
      const link = qs(head, `.${this.sortDescClass}, .${this.sortAscClass}`) || qs(head, `${this.sortLinkSelector}[data-sort-default="true"]`) || qs(head, this.sortLinkSelector);
      if (link && !this.csr.sct) {
        this.csr = {
          sdi: link.getAttribute("data-sort-direction") || "asc",
          sct: link.getAttribute("data-sort-field")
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
      holder.classList.add("tfs-sticky");
      holder.style.setProperty("--tfs-offset-top", `${Number(this.sizeOfFixedHeader) || 0}px`);
      let frame = 0;
      const onScroll = () => {
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          this.fixTableHeader();
        });
      };
      this._listen(window, "scroll resize", null, onScroll, { passive: true });
      if (typeof ResizeObserver === "function") {
        const setHeight = () => holder.style.setProperty("--tfs-filter-height", `${this.myFilterFormHolder.offsetHeight || 0}px`);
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
        const offset = (Number(this.sizeOfFixedHeader) || 0) + (isOpen ? 0 : this.myFilterFormHolder.offsetHeight || 0);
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
      this._listen(formHolder, "click", `.${this.openAndCloseFilterFormClass}`, (event) => {
        event.preventDefault();
        this.toggleFilterForm();
      });
      this._listen(formHolder, "click", `.${this.clearFilterClass} a`, (event) => {
        event.preventDefault();
        this.resetAll();
      });
      this._listen(inner, "submit", null, (event) => event.preventDefault());
      this._listen(inner, "change", "input:not(.awesomplete)", () => this._scheduleFilter());
      this._listen(formHolder, "input change", this.quickKeywordFilterSelector, (event, input) => {
        const keyword = this._keywordInput();
        if (keyword) keyword.value = input.value;
        this._scheduleFilter(this.keywordSearchDelay);
      });
      this._listen(inner, "input change", 'input[name="Keyword"]', (event, input) => {
        const quick = qs(formHolder, this.quickKeywordFilterSelector);
        if (quick) quick.value = input.value;
        this._scheduleFilter(this.keywordSearchDelay);
      });
      this._listen(this.myTableHolder, "click", this.rankResetSelector, (event) => {
        event.preventDefault();
        this.rankByBestMatch();
      });
      this._listen(inner, "click", `.${this.inverseSelectionFilterClass}`, (event, button) => {
        button.classList.toggle("flipped");
        qsa(button.parentElement, 'input[type="checkbox"]').forEach((cb) => {
          cb.checked = !cb.checked;
        });
        this._scheduleFilter();
      });
      this._listen(inner, "click", `.${this.excludeSelectionFilterClass}`, (event, button) => {
        const group = button.closest(`.${this.filterGroupClass}`);
        if (!group) return;
        const excluding = group.classList.toggle(this.excludingClass);
        button.setAttribute("aria-pressed", String(excluding));
        this._scheduleFilter();
      });
      const keyboardButtons = `.${this.inverseSelectionFilterClass}, .${this.excludeSelectionFilterClass}`;
      this._listen(inner, "keydown", keyboardButtons, (event, button) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          button.click();
        }
      });
    }
    /** open / close the filter form (pass true / false to force) */
    async toggleFilterForm(force) {
      const inner = this.myFilterFormInner;
      const open = typeof force === "boolean" ? force : !isShown(inner);
      await slide(inner, open, this.slideDuration);
      this.myTableHolder.classList.toggle(this.filterIsOpenClass, open);
      qsa(this.myFilterFormHolder, `.${this.openAndCloseFilterFormClass} a`).forEach(
        (a) => a.setAttribute("aria-expanded", String(open))
      );
      if (open) this.scrollToTopOfHolder();
      return this;
    }
    setupSortListeners() {
      this._listen(this.myTableHolder, "click", this.sortLinkSelector, (event, link) => {
        event.preventDefault();
        this.csr = {
          sdi: link.getAttribute("data-sort-direction") || "asc",
          sct: link.getAttribute("data-sort-field")
        };
        if (this._rankedRows) {
          this._rankingDismissedFor = this._rankingKey();
          this._setRankedRows(null);
          this._showRankReset(true);
        }
        this.runCurrentSort();
      });
    }
    paginationListeners() {
      this._listen(this.myTableHolder, "click", `${this.paginationSelector} a`, (event, link) => {
        event.preventDefault();
        this.gotoPage(link.getAttribute("data-page"));
      });
      this._listen(this.myTableHolder, "input change", this.visibleRowCountSelector, (event, input) => {
        this.windowTimeoutStoreSetter(
          "visibleRowCount",
          () => {
            const val = this.visibleRowCountValidator(input.value);
            if (val !== false && val !== this.visibleRowCount) {
              this.visibleRowCount = val;
              writeJSON(`${this.storageKeyPrefix}visibleRowCount`, val);
              this.gotoPage(0, true);
            }
          },
          this.millisecondsBetweenActionsLong
        );
      });
    }
    setupMoreDetailsListener() {
      this._listen(this.myTableHolder, "click", this.showMoreDetailsSelector, (event, link) => {
        event.preventDefault();
        const isOpen = link.classList.toggle(this.openedClass);
        link.setAttribute("aria-expanded", String(isOpen));
        const row = link.closest("tr");
        if (row) {
          row.classList.toggle(this.openedClass, isOpen);
          qsa(row, this.moreDetailsSelector).forEach((el) => {
            const opening = !isShown(el);
            slide(el, opening, this.slideDuration);
            el.classList.toggle(this.openedClass, opening);
          });
        }
        this._call("moreDetailsFX");
      });
    }
    addURLChangeListener() {
      this._listen(window, "popstate", null, () => {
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
      this._listen(this.myTableBody, "click", `[${attr}].${this.directLinkClass}`, (event, el) => {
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
      const group = byAttr(this.myFilterFormInner, "data-to-filter", category).find(
        (el) => el.classList.contains(this.filterGroupClass)
      );
      if (!group) return this;
      const checkbox = qsa(group, "input.checkbox").find((input) => input.value === filterValue);
      if (checkbox) {
        checkbox.checked = alwaysTurnOn ? true : !checkbox.checked;
      } else if (group.getAttribute("field-type") === "tag") {
        const option = this.dataDictionary[category].Options.find(
          (o) => htmlToText(o).toLowerCase() === filterValue
        );
        this.makeCheckboxSection(qs(group, "input.awesomplete"), option !== void 0 ? option : filterValue);
      }
      return this;
    }
    /** editable inputs inside rows update the data dictionary */
    formElementsListener() {
      if (!this.hasFormElements) return;
      const attr = this.filterItemAttribute;
      const selector = FORM_ELEMENTS.split(", ").map((tag) => `${tag}[${attr}]`).join(", ");
      this._listen(this.myTableBody, "change", selector, (event, el) => {
        const category = el.getAttribute(attr);
        if (this.dataDictionary[category]) {
          const oldValue = el.getAttribute(this.inputValueDataAttribute);
          const newValue = this.findCurrentValueOfInputObject(el);
          const row = el.closest("tr");
          this.replaceOptionInCategory(category, oldValue, newValue);
          if (row) this.replaceRowValue(category, row.id, newValue);
        }
        el.removeAttribute(this.inputValueDataAttribute);
        this.findValueOfObject(el);
      });
    }
    favouriteLinkListener() {
      if (!this.hasFavourites) return;
      this._listen(this.myTableBody, "click", this.favouriteLinkSelector, (event, link) => {
        event.preventDefault();
        const row = link.closest("tr");
        if (!row) return;
        const isFav = row.classList.toggle(this.favouriteClass);
        link.setAttribute("aria-pressed", String(isFav));
        if (row.id) {
          this.toggleIdInFavourites(row.id);
          this.checkAndSaveFavourites();
        }
        this.myTableHolder.classList.toggle(this.hasFavouritesClass, this.mfv.length > 0);
      });
      this._listen(this.myTableHolder, "click", this.showFavouritesSelector, (event) => {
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
      this._listen(this.myTableHolder, "click", `.${this.saveAndLoadClass} a`, (event, link) => {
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
      if (trigger && trigger.classList.contains("favourites")) {
        parentPageID = this.favouritesParentPageID;
        variables = this.favouritesVariables;
      }
      const isSave = !!trigger && trigger.classList.contains("save");
      const url = `${this.serverConnectionURL}${isSave ? "start/" : "index/"}`;
      const data = {};
      if (isSave) variables.forEach((name) => data[name] = this[name]);
      data.ParentPageID = parentPageID;
      try {
        const returnedURL = await postForm(url, data);
        openIframeModal(returnedURL, {
          closeLabel: this.modalCloseLabel,
          onClose: () => {
            this.retrieveDataFromGetVar();
            this.retrieveDataFromServer();
          }
        });
      } catch (error) {
        this._error(this.errorMessage, error);
      }
    }
    // =====================================================================
    // FILTER FORM
    // =====================================================================
    createFilterForm() {
      this.profileStarter("createFilterForm");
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
        const isNumber = dd.DataType === "number";
        if (!isNumber && count <= this.maximumNumberOfFilterOptions || isNumber && count <= this.maximumNumberOfNumericFilterOptions) {
          html += this.makeSectionHeaderForForm("checkbox", category);
          dd.Options.forEach((option) => {
            html += this.makeFieldForForm("checkbox", category, tabIndex, option);
          });
          html += this.makeSectionFooterForForm("checkbox");
        } else {
          let type = dd.DataType;
          if (type === "string" || type === "") {
            type = "tag";
            tagFields.push(category);
          }
          if (type === "boolean" || type === "object") return;
          html += this.makeSectionHeaderForForm(type, category);
          html += this.makeFieldForForm(type, category, tabIndex, 0);
          html += this.makeSectionFooterForForm(type);
        }
      });
      if (this.hasFavourites) {
        html += this.makeSectionHeaderForForm("Favourites", "Favourites");
        html += this.makeFieldForForm("favourites", "Favourites", tabIndex, 0);
        html += this.makeSectionFooterForForm("favourites");
        tabIndex += 1;
      }
      if (this.hasKeywordSearch) {
        html += this.makeSectionHeaderForForm("Keyword", "Keyword");
        html += this.makeFieldForForm("keyword", "Keyword", tabIndex, 0);
        html += this.makeSectionFooterForForm("keyword");
      }
      html += "</form>";
      inner.innerHTML = html;
      if (this.hasKeywordSearch) {
        const keyword = this._keywordInput();
        const quick = qs(this.myFilterFormHolder, this.quickKeywordFilterSelector);
        if (keyword && quick) quick.value = keyword.value;
      }
      tagFields.forEach((category) => {
        const input = qsa(inner, "input.awesomplete").find((el) => el.name === category);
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
              return qsa(group, "input.checkbox").some((cb) => cb.value === key);
            },
            onSelect: (value) => {
              this.makeCheckboxSection(input, value);
              this.runCurrentFilter();
            }
          })
        );
      });
      this.profileEnder("createFilterForm");
    }
    makeSectionHeaderForForm(type, category) {
      const excluding = this._isExcluding(category);
      const cls = `${this.filterGroupClass} ${type}${this.sectionFilterClassAppendix}${excluding ? ` ${this.excludingClass}` : ""}`;
      let html = `<div class="${cls}" field-type="${escapeHtml(type)}" data-to-filter="${escapeHtml(category)}">`;
      if (type === "checkbox") {
        html += `<span class="${this.inverseSelectionFilterClass}" role="button" tabindex="0" title="${escapeHtml(this.inverseSelectionTitle)}">${this.inverseSelectionHTML}</span>`;
      }
      if (type === "checkbox" || type === "tag") {
        html += `<span class="${this.excludeSelectionFilterClass}" role="button" tabindex="0" aria-pressed="${excluding}" title="${escapeHtml(this.excludeSelectionTitle)}">${this.excludeSelectionHTML}</span>`;
      }
      html += `<label class="${this.groupLabelClass}">${this.getCategoryLabel(category)}</label><ul>`;
      return html;
    }
    // eslint-disable-next-line no-unused-vars
    makeSectionFooterForForm(type) {
      return "</ul></div>";
    }
    _fieldId(category, value) {
      const base = `${this.idPrefix}${String(category).replace(/\W/g, "")}_${value}`.replace(/[^a-zA-Z0-9]+/g, "_");
      let id = base;
      let n = 1;
      while (this._usedIds.has(id) || this.myFilterFormInner.isConnected && document.getElementById(id)) {
        n += 1;
        id = `${base}_${n}`;
      }
      this._usedIds.add(id);
      return id;
    }
    /** true when the selected values of a category are excluded rather than required */
    _isExcluding(category) {
      return own(this.cfx, category) && this.cfx[category] === true && category !== "Keyword" && category !== "Favourites";
    }
    _currentFilterValues(category) {
      return (Array.isArray(this.cfi[category]) ? this.cfi[category] : []).map(
        (o) => htmlToText(o && o.vtm !== void 0 ? o.vtm : "").toLowerCase()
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
      if (valueIndex === null || valueIndex === void 0) return "";
      const start = `<li class="${type}Field">`;
      const end = "</li>";
      const name = escapeHtml(category);
      switch (type) {
        case "favourites": {
          const id = this._fieldId(category, "on");
          const checked = this.cfi[category] !== void 0 ? ' checked="checked"' : "";
          return `${start}<input class="favourites" type="checkbox" name="${name}" id="${id}" tabindex="${tabIndex}"${checked} /><label for="${id}">${this.favouritesFilterLabel}</label>${end}`;
        }
        case "keyword": {
          const id = this._fieldId(category, "keyword");
          const value = (Array.isArray(this.cfi[category]) ? this.cfi[category] : []).map((o) => o && o.ivl !== void 0 ? o.ivl : o && o.vtm).filter((v) => v !== void 0 && v !== "").join(", ");
          return `${start}<input class="text keyword" type="text" name="${name}" id="${id}" tabindex="${tabIndex}" value="${escapeHtml(value)}" placeholder="${escapeHtml(this.keywordPlaceholder)}" />${end}`;
        }
        case "tag": {
          const id = this._fieldId(category, "tag");
          let html = `${start}<input class="text awesomplete" type="text" name="${name}" id="${id}" tabindex="${tabIndex}" value="" placeholder="" aria-label="${escapeHtml(htmlToText(this.getCategoryLabel(category)))}" />${end}`;
          const options = this.dataDictionary[category] ? this.dataDictionary[category].Options : [];
          this._currentFilterValues(category).forEach((key) => {
            const option = options.find((o) => htmlToText(o).toLowerCase() === key);
            html += this.makeFieldForForm("checkbox", category, tabIndex, option !== void 0 ? option : key);
          });
          return html;
        }
        case "checkbox": {
          const label = htmlToText(valueIndex);
          const cleanValue = label.toLowerCase();
          const id = this._fieldId(category, cleanValue);
          const checked = this._currentFilterValues(category).includes(cleanValue) ? ' checked="checked"' : "";
          return `${start}<input class="checkbox" type="checkbox" name="${id}" id="${id}" value="${escapeHtml(cleanValue)}"${checked} tabindex="${tabIndex}" /><label for="${id}">${escapeHtml(label)}</label>${end}`;
        }
        case "number":
        case "date": {
          const current = Array.isArray(this.cfi[category]) && this.cfi[category][0] || {};
          const inputType = type === "date" ? "date" : "number";
          const step = type === "date" ? "" : ' step="any"';
          const id = this._fieldId(category, "range");
          const field = (dir, label) => `<span class="${dir}"> <label for="${id}_${dir}">${label}</label> <input data-dir="${dir}" data-label="${escapeHtml(label)}" class="${type}" type="${inputType}"${step} name="${escapeHtml(String(category).replace(/\W/g, ""))}[]" id="${id}_${dir}" tabindex="${tabIndex}" value="${escapeHtml(current[dir] !== void 0 ? current[dir] : "")}" /> </span>`;
          return start + field("gt", this.greaterThanLabel) + field("lt", this.lowerThanLabel) + end;
        }
        default:
          return "";
      }
    }
    /** add a (checked) checkbox for a tag value under a tag input */
    makeCheckboxSection(input, valueIndex) {
      if (!input) return;
      const list = input.closest("ul");
      if (!list) return;
      const key = htmlToText(valueIndex).toLowerCase();
      const existing = qsa(list, "input.checkbox").find((cb) => cb.value === key);
      if (existing) {
        existing.checked = true;
        return;
      }
      const html = this.makeFieldForForm("checkbox", input.name, input.getAttribute("tabindex"), valueIndex);
      if (html.length > 5) {
        list.insertAdjacentHTML("beforeend", html);
        const added = list.lastElementChild && qs(list.lastElementChild, "input");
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
      this.windowTimeoutStoreSetter("runCurrentFilter", () => this.runCurrentFilter(), delay);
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
      this.profileStarter("runCurrentSort");
      this.sfr = 0;
      this.pge = 0;
      const category = this.csr.sct;
      qsa(this.myTableHead, this.sortLinkSelector).forEach(
        (link) => link.classList.remove(this.sortAscClass, this.sortDescClass)
      );
      const links = byAttr(this.myTableHead, "data-sort-field", category).filter(
        (el) => el.matches(this.sortLinkSelector)
      );
      if (links.length > 0) {
        this.startRowManipulation();
        const dd = this.dataDictionaryBuildCategory(category);
        const compare = comparatorFor(dd.DataType);
        const keyed = this.myRowsSorted.map((rowID, index) => {
          const values = dd.Values[rowID];
          return { rowID, index, value: this.validateValue(category, Array.isArray(values) ? values[0] : values) };
        });
        const desc = this.csr.sdi === "desc";
        keyed.sort((a, b) => (desc ? compare(b.value, a.value) : compare(a.value, b.value)) || a.index - b.index);
        this.myRowsSorted = keyed.map((k) => k.rowID);
        links.forEach((link) => {
          link.setAttribute("data-sort-direction", desc ? "asc" : "desc");
          link.classList.add(desc ? this.sortDescClass : this.sortAscClass);
          const th = link.closest("th");
          if (th) th.setAttribute("aria-sort", desc ? "descending" : "ascending");
        });
        if (!this.useJSON) {
          const fragment = document.createDocumentFragment();
          this.myRowsSorted.forEach((rowID) => {
            const row = this._rowElements.get(rowID);
            if (row) fragment.append(row);
          });
          this.myTableBody.append(fragment);
        }
        this._emit("sort", { csr: { ...this.csr } });
        this._scheduleRender();
      }
      this.profileEnder("runCurrentSort");
      return this;
    }
    /** read the filter form and work out the matching rows */
    runCurrentFilter() {
      this.profileStarter("runCurrentFilter");
      this.windowTimeoutStoreSetter("runCurrentFilter");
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
      this._emit("filter", { cfi: this.cfi, matchCount: this.myRowsMatching.length });
      this._scheduleRender();
      this.profileEnder("runCurrentFilter");
      return this;
    }
    /**
     * one test function per filtered category: groups are AND, values within a group are OR.
     * Categories in `cfx` are inverted: a row must have NONE of the selected values.
     */
    _buildTests() {
      return Object.keys(this.cfi).map((category) => {
        const searches = Array.isArray(this.cfi[category]) ? this.cfi[category] : [];
        if (category === "Favourites") {
          const favourites = new Set(this.mfv);
          return (rowID) => favourites.has(rowID);
        }
        const dd = this.dataDictionary[category];
        if (!dd) return () => false;
        let matchers;
        if (category === "Keyword") {
          matchers = searches.map((search) => {
            const words = String(search.vtm ?? "").split(" ").map((w) => htmlToText(w).toLowerCase()).filter(Boolean);
            return (key) => words.every((word) => key.indexOf(word) !== -1);
          });
        } else if (dd.DataType === "number" || dd.DataType === "date") {
          const isDate2 = dd.DataType === "date";
          const toComparable = (v) => isDate2 ? parseDate(v) : toNumber(v);
          matchers = searches.map((search) => {
            if (search.vtm !== void 0) {
              const target = isDate2 ? parseDate(String(search.vtm)) : toNumber(search.vtm);
              return (key) => key === target;
            }
            const hasLt = search.lt !== void 0 && search.lt !== "" && search.lt !== 0;
            const hasGt = search.gt !== void 0 && search.gt !== "" && search.gt !== 0;
            const lt = hasLt ? toComparable(search.lt) : null;
            const gt = hasGt ? toComparable(search.gt) : null;
            return (key) => key !== null && (lt === null || key <= lt) && (gt === null || key >= gt);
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
        return this._isExcluding(category) ? (rowID) => !matchesAny(rowID) : matchesAny;
      });
    }
    /** normalised, cached match keys for a row's values in a category */
    _keys(category, rowID) {
      let cache = this._keyCache[category];
      if (!cache) {
        cache = /* @__PURE__ */ new Map();
        this._keyCache[category] = cache;
      }
      let keys = cache.get(rowID);
      if (keys === void 0) {
        const dd = this.dataDictionary[category];
        const raw = dd ? dd.Values[rowID] : void 0;
        const values = Array.isArray(raw) ? raw : raw === void 0 ? [] : [raw];
        keys = values.map((v) => {
          const value = this.validateValue(category, v);
          if (category === "Keyword") return String(value).toLowerCase();
          if (dd.DataType === "number") return toNumber(value);
          if (dd.DataType === "date") return parseDate(value);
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
      if (this._isExcluding("Keyword")) return [];
      return searches.map((search) => normaliseForRanking(htmlToText(String(search.vtm ?? "")))).filter(Boolean);
    }
    /** identifies the current keyword search */
    _rankingKey() {
      return this._rankingPhrases().join("|");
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
          texts[category] = values.filter((value) => value !== false && value !== null && value !== void 0).map((value) => normaliseForRanking(htmlToText(joinRecursively(value, " ")))).filter(Boolean);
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
      const key = phrases.join("|");
      if (key !== this._rankingDismissedFor) this._rankingDismissedFor = null;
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
        score: rowScore(this._rankingTexts(rowID), phrases, weights, otherWeight)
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
    _showRankReset(show2) {
      if (show2) this._addRankResetButtons();
      this.myTableHolder.classList.toggle(this.rankDismissedClass, show2);
      qsa(this.myTableHolder, this.rankResetSelector).forEach((el) => {
        el.hidden = !show2;
      });
    }
    /**
     * A "best match first" button next to each keyword field (the quick one in the header and the one in
     * the filter form, as only one of them may be visible), unless the page has its own.
     */
    _addRankResetButtons() {
      const cls = this.rankResetSelector.replace(/^\./, "");
      if (qsa(this.myTableHolder, this.rankResetSelector).some((el) => !el.classList.contains(`${cls}-auto`))) return;
      const inputs = qsa(this.myTableHolder, `${this.quickKeywordFilterSelector}, input[name="Keyword"]`);
      inputs.forEach((input) => {
        const next = input.nextElementSibling;
        if (next && next.matches(this.rankResetSelector)) return;
        const button = document.createElement("button");
        button.type = "button";
        button.className = `${cls} ${cls}-auto`;
        button.textContent = this.rankResetLabel;
        button.title = this.rankResetTitle;
        button.hidden = true;
        const wrap = document.createElement("span");
        wrap.className = `${cls}-wrap`;
        input.insertAdjacentElement("beforebegin", wrap);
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
        const placed = /* @__PURE__ */ new Set();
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
      if (rows === null && wasRanked) this._emit("rank", { ranked: false });
      if (rows !== null) this._emit("rank", { ranked: true, matchCount: rows.length });
    }
    /** go to a page (0 based) */
    gotoPage(page, force = false) {
      this.profileStarter("gotoPage");
      const pageNumber = Math.max(0, parseInt(page, 10) || 0);
      const newSFR = pageNumber * this.visibleRowCount;
      this.pge = pageNumber;
      if (newSFR !== this.sfr || force) {
        this.sfr = newSFR;
        this.startRowManipulation();
        this._scheduleRender();
      }
      this.profileEnder("gotoPage");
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
        const smooth = typeof matchMedia !== "function" || !matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
      } catch {
      }
    }
    // =====================================================================
    // ROW MANIPULATION: START + END
    // =====================================================================
    startRowManipulation() {
      this._call("startRowFX1");
      this.myTableHolder.classList.add(this.busyClass);
      this.myTable.setAttribute("aria-busy", "true");
      this._call("startRowFX2");
    }
    /** render the current page */
    endRowManipulation() {
      this.profileStarter("endRowManipulation");
      this._renderPending = false;
      this._call("endRowFX1");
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
      this.myTable.removeAttribute("aria-busy");
      if (!this.myTableHolder.classList.contains(this.filterIsOpenClass)) {
        this.windowTimeoutStoreSetter(
          "scrollToTopOfHolder",
          () => this.scrollToTopOfHolder(),
          this.millisecondsBetweenActionsLong
        );
      }
      this.createPagination(minRow, matchCount, visible.length);
      this.pushState();
      this._call("endRowFX2");
      this._emit("render", {
        matchCount,
        visible: visible.slice(),
        page: this.pge,
        pageCount: Math.ceil(matchCount / this.visibleRowCount)
      });
      this.profileEnder("endRowManipulation");
      this.debugger();
      this._markReady();
    }
    buildTemplateRow() {
      this.templateRow = this.myTableBody.innerHTML;
      this.templateRowCompiled = this.templateCompiler(this.templateRow);
      this.myTableBody.textContent = "";
    }
    /** JSON mode: render the visible rows */
    buildRows() {
      this.profileStarter("buildRows");
      const dd = this.dataDictionary;
      const categories = Object.keys(dd);
      let html = "";
      this.myRowsVisible.forEach((rowID) => {
        const rowData = { RowID: rowID };
        categories.forEach((category) => {
          const values = dd[category].Values[rowID];
          if (values !== void 0) rowData[category] = values;
        });
        html += this.templateRowCompiled(rowData);
      });
      this.myTableBody.innerHTML = html;
      const attr = this.inputValueDataAttribute;
      qsa(this.myTableBody, `input[${attr}], select[${attr}], textarea[${attr}]`).forEach((el) => {
        el.value = htmlToText(el.getAttribute(attr));
      });
      this.paintFavourites();
      this.profileEnder("buildRows");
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
      this.profileStarter("highlightFilteredRows");
      const attr = this.filterItemAttribute;
      const wanted = {};
      Object.keys(this.cfi).forEach((category) => {
        if (!this._isExcluding(category)) wanted[category] = new Set(this._currentFilterValues(category));
      });
      const scope = this.useJSON ? [this.myTableBody] : this.myRowsVisible.map((id) => this._rowElements.get(id)).filter(Boolean);
      qsa(this.myTableBody, `.${this.selectedFilterItem}`).forEach(
        (el) => el.classList.remove(this.selectedFilterItem)
      );
      scope.forEach((root) => {
        qsa(root, `[${attr}]`).forEach((el) => {
          const set = wanted[el.getAttribute(attr)];
          if (set && set.has(htmlToText(el.textContent).toLowerCase())) {
            el.classList.add(this.selectedFilterItem);
          }
        });
      });
      this.profileEnder("highlightFilteredRows");
    }
    createPagination(minRow, matchCount, actualVisibleRowCount) {
      const holder = this.myTableHolder;
      qsa(holder, `.${this.noMatchMessageClass}`).forEach((el) => toggle(el, matchCount === 0));
      const maxRow = minRow + actualVisibleRowCount;
      const pageCount = Math.ceil(matchCount / this.visibleRowCount);
      const currentPage = Math.floor(this.sfr / this.visibleRowCount);
      let pageHTML = "";
      if (pageCount > 1) {
        let dotCount = 0;
        for (let i = 0; i < pageCount; i++) {
          if (i === currentPage) {
            dotCount = 0;
            pageHTML += `<span aria-current="page">[${i + 1}]</span>`;
          } else if (i > currentPage - 2 && i < currentPage + 2 || i >= pageCount - 1 || i < 1) {
            dotCount = 0;
            const classes = [];
            if (i === 0) classes.push("first");
            if (i === pageCount - 1) classes.push("last");
            if (i === currentPage - 1) classes.push("prev");
            if (i === currentPage + 1) classes.push("next");
            pageHTML += `<a href="#" class="${classes.join(" ")}" data-page="${i}" aria-label="page ${i + 1}">${i + 1}</a> `;
          } else if (dotCount < 3) {
            dotCount += 1;
            pageHTML += " . ";
          }
          pageHTML += " ";
        }
        qsa(holder, this.moreRowEntriesSelector).forEach(unhide);
      }
      const filtered = this.myRowsTotalCount !== matchCount;
      qsa(holder, this.filteredCountHolder).forEach((el) => filtered ? unhide(el) : hide(el));
      qsa(holder, this.unfilteredCountHolder).forEach((el) => filtered ? hide(el) : unhide(el));
      this._setText(this.minRowSelector, matchCount === 0 ? 0 : minRow + 1);
      this._setText(this.maxRowSelector, maxRow);
      this._setText(this.matchRowCountSelector, matchCount);
      this._setText(this.totalRowCountSelector, this.myRowsTotalCount);
      qsa(holder, this.visibleRowCountSelector).forEach((input) => {
        if (document.activeElement !== input) input.value = this.visibleRowCount;
      });
      qsa(holder, this.paginationSelector).forEach((el) => {
        el.innerHTML = pageHTML;
        if (!el.hasAttribute("role")) {
          el.setAttribute("role", "navigation");
          el.setAttribute("aria-label", this.paginationLabel);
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
      this.profileStarter("workOutCurrentFilter");
      const cfi = {};
      const push = (category, entry) => {
        if (!cfi[category]) cfi[category] = [];
        cfi[category].push(entry);
      };
      const cfx = {};
      let summary = "";
      let favouritesOn = false;
      const excludedGroups = qsa(this.myFilterFormHolder, `.${this.filterGroupClass}.${this.excludingClass}`);
      const excludedCategories = new Set(excludedGroups.map((group) => group.getAttribute("data-to-filter")));
      qsa(this.myFilterFormHolder, `.${this.filterGroupClass}`).forEach((group) => {
        const category = group.getAttribute("data-to-filter");
        const fieldType = (group.getAttribute("field-type") || "").toLowerCase();
        if (category === null) return;
        const shown = [];
        qsa(group, "input").forEach((input) => {
          const ivl = htmlToText(input.value);
          const vtm = ivl.toLowerCase();
          switch (fieldType) {
            case "keyword": {
              if (vtm.length <= 1) break;
              htmlToText(input.value.replace(/ OR /g, ",")).split(",").map((s) => s.trim()).filter((s) => s.length > 1).forEach((phrase) => {
                let remaining = phrase;
                if (phrase.length > 2) {
                  this.keywordToFilterFieldArray.forEach((mapped) => {
                    const dd = this.dataDictionary[mapped];
                    if (!remaining || !dd || excludedCategories.has(mapped)) return;
                    const option = dd.Options.find(
                      (o) => htmlToText(o).toLowerCase() === phrase.toLowerCase()
                    );
                    if (option !== void 0) {
                      push(mapped, { vtm: htmlToText(option).toLowerCase(), ivl: String(option) });
                      remaining = "";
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
            case "tag":
            case "checkbox":
              if (input.type === "checkbox" && input.checked) {
                const label = input.id ? qs(group, `label[for="${input.id}"]`) : null;
                const display = label ? label.textContent.trim() : ivl;
                push(category, { vtm, ivl: display });
                shown.push(display);
              }
              break;
            case "favourites":
              if (input.checked) {
                push(category, { vtm, ivl });
                shown.push(htmlToText(this.favouritesFilterLabel));
                favouritesOn = true;
              }
              break;
            case "number":
            case "date": {
              const dir = input.getAttribute("data-dir");
              const value = fieldType === "number" ? this.validateValue(category, input.value, "number") : input.value;
              if (dir && value !== 0 && value !== "" && (fieldType === "number" || parseDate(value) !== null)) {
                if (!cfi[category]) cfi[category] = [{}];
                cfi[category][0][dir] = value;
                shown.push(`${htmlToText(input.getAttribute("data-label") || "")} ${value}`);
              }
              break;
            }
            default:
          }
        });
        const excluding = group.classList.contains(this.excludingClass) && cfi[category] !== void 0;
        if (excluding) cfx[category] = true;
        if (shown.length > 0) {
          const not = excluding ? `<em class="not">${escapeHtml(htmlToText(this.excludedSummaryLabel))}</em> ` : "";
          summary += `<li class="category${excluding ? " excluded" : ""}"><strong>${this.getCategoryLabel(category)}:</strong> ${not}<span>${shown.map(escapeHtml).join("</span><span>")}</span></li>`;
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
          const title = target.getAttribute("data-title");
          target.innerHTML = `${title ? `<h3>${escapeHtml(title)}</h3>` : ""}<ul>${summary}</ul>`;
        } else {
          target.textContent = target.getAttribute("data-no-filter-text") || "";
        }
      });
      this.profileEnder("workOutCurrentFilter");
    }
    // =====================================================================
    // URL, SERVER AND LOCAL STORAGE
    // =====================================================================
    pushState() {
      if (this.canPushState === true) {
        const url = this.currentURL();
        if (url !== window.location.href) {
          window.history.replaceState(window.history.state, "", url);
        }
      }
    }
    currentURL() {
      const state = {};
      this.filterAndSortVariables.forEach((name) => {
        const value = this[name];
        const type = typeof value;
        if (type === "number" && value !== 0 || type === "string" && value.length > 0 || type === "boolean" || type === "object" && value !== null && Object.keys(value).length > 0) {
          state[name] = value;
        }
      });
      return `${this.baseURL}#${stringify(state)}`;
    }
    /** read favourites and rows-per-page from localStorage */
    retrieveLocalCookie() {
      let favourites = readJSON(this._favouritesStorageKey(), null);
      if (typeof favourites === "string") favourites = favourites.split(",");
      if (Array.isArray(favourites)) {
        this.mfv = favourites.map(String).filter(Boolean);
        this.serverDataToApply.mfv = true;
      }
      const count = this.visibleRowCountValidator(readJSON(`${this.storageKeyPrefix}visibleRowCount`, null));
      if (count !== false) this.visibleRowCount = count;
    }
    /** apply state from the #fragment (JSURL) */
    retrieveDataFromFragment() {
      const hash = window.location.hash ? window.location.hash.slice(1) : "";
      if (!hash) return;
      let data = null;
      if (hash.indexOf("tfs=") === 0) {
        try {
          data = JSON.parse(decodeURIComponent(hash.slice(4)));
        } catch {
          data = null;
        }
      } else {
        data = tryParse(hash, null);
      }
      if (data && typeof data === "object" && !Array.isArray(data)) {
        this.applyState(data, this.filterAndSortVariables);
      }
    }
    /** ?load=CODE in the URL loads a saved filter from the server */
    retrieveDataFromGetVar() {
      const code = new URLSearchParams(window.location.search).get("load");
      if (code) this.urlToLoad = code;
    }
    /**
     * Load state saved on the server (if `?load=` was set), and apply
     * whatever state is pending. Returns a promise for the server call.
     */
    retrieveDataFromServer(forceFavs = false) {
      let pending = Promise.resolve();
      if (this.urlToLoad !== "") {
        const url = `${this.serverConnectionURL}load/${encodeURIComponent(this.urlToLoad)}/`;
        this.urlToLoad = "";
        pending = getJSON(url).then((response) => {
          let data = response && response.Data;
          if (typeof data === "string") data = JSON.parse(data);
          if (data && typeof data === "object") {
            const applied = this.applyState(data, [
              ...this.filterAndSortVariables,
              ...this.favouritesVariables
            ]);
            this.processRetrievedData(applied.includes("mfv"));
          }
        }).catch((error) => this._error(this.loadErrorMessage, error));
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
        if (value === void 0) return;
        this[key] = value;
        this.serverDataToApply[key] = true;
        applied.push(key);
      });
      return applied;
    }
    processRetrievedData(forceFavs = false) {
      this.profileStarter("processRetrievedData");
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
        byAttr(this.myTableHead, "data-sort-field", this.csr.sct).forEach(
          (link) => link.setAttribute("data-sort-direction", this.csr.sdi)
        );
        this.runCurrentSort();
        delete apply.csr;
      }
      if (apply.pge === true) {
        this.gotoPage(page);
        delete apply.pge;
      }
      this.profileEnder("processRetrievedData");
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
      if (!el) return "";
      const tag = (el.nodeName || "SPAN").toUpperCase();
      let val;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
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
        case "INPUT":
          if (el.type === "checkbox") return el.checked ? "YES" : "NO";
          return el.value;
        case "SELECT": {
          const option = el.options[el.selectedIndex];
          return option ? option.text : "";
        }
        case "TEXTAREA":
          return el.value;
        default:
          return "";
      }
    }
    visibleRowCountValidator(value) {
      const val = parseInt(value, 10);
      return Number.isInteger(val) && val > 0 && val < 1e4 ? val : false;
    }
    /** setTimeout store: set (debounced by name), or clear when fx is omitted */
    windowTimeoutStoreSetter(name, fx, delay = this.millisecondsBetweenActionsShort) {
      if (this.windowTimeoutStore[name] !== void 0) {
        window.clearTimeout(this.windowTimeoutStore[name]);
        delete this.windowTimeoutStore[name];
      }
      if (typeof fx === "function") {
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
      if (typeof this[name] === "function") this[name](this);
    }
    _emit(name, detail = {}) {
      this.myTableHolder.dispatchEvent(
        new CustomEvent(`tfs:${name}`, { bubbles: true, detail: { instance: this, ...detail } })
      );
    }
    _error(message, error) {
      if (typeof this.onError === "function") {
        this.onError(message, error);
        return;
      }
      console.error(message, error);
      if (typeof window.alert === "function") window.alert(message);
    }
    _markReady() {
      if (this._readyResolved) return;
      this._readyResolved = true;
      this._emit("ready");
      this._resolveReady(this);
    }
    _templateFragment() {
      if (!this._templateFragmentCache || this._templateFragmentSource !== this.templateRow) {
        this._templateFragmentSource = this.templateRow;
        this._templateFragmentCache = fragmentFromHTML(this.templateRow || "");
      }
      return this._templateFragmentCache;
    }
    _firstRow() {
      if (this.useJSON) {
        const fragment = this._templateFragment();
        return qs(fragment, "tr") || fragment.firstElementChild;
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
      console.groupCollapsed("TableFilterSort state");
      console.log("sorted", this.myRowsSorted);
      console.log("has filter", this.hasFilter(), this.cfi);
      console.log("matching", this.myRowsMatching);
      console.log("visible", this.myRowsVisible);
      console.log("dictionary", this.dataDictionary);
      console.groupEnd();
    }
    // =====================================================================
    // PUBLIC API (v1 compatible)
    // =====================================================================
    getVar(variableName) {
      return variableName in this ? this[variableName] : void 0;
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
      this.myTableHolder.classList.remove("tfs-sticky", this.fixedHeaderClass);
      delete this.myTableHolder.tableFilterSort;
    }
  };
  function sanitiseState(key, value) {
    const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
    const scalar = (v) => typeof v === "string" || typeof v === "number" || typeof v === "boolean";
    switch (key) {
      case "pge": {
        const n = parseInt(value, 10);
        return Number.isInteger(n) && n >= 0 ? n : 0;
      }
      case "csr":
        if (!isPlainObject(value)) return void 0;
        return {
          sct: scalar(value.sct) ? String(value.sct) : "",
          sdi: value.sdi === "desc" ? "desc" : "asc"
        };
      case "cfi": {
        if (!isPlainObject(value)) return void 0;
        const clean = {};
        Object.keys(value).forEach((category) => {
          const entries = Array.isArray(value[category]) ? value[category] : [value[category]];
          const list = entries.filter(isPlainObject).map((entry) => {
            const out = {};
            ["vtm", "ivl", "gt", "lt"].forEach((k) => {
              if (scalar(entry[k])) out[k] = entry[k];
            });
            return out;
          });
          if (list.length) clean[category] = list;
        });
        return clean;
      }
      case "mfv":
        return Array.isArray(value) ? value.filter(scalar).map(String) : void 0;
      case "cfc":
        return Array.isArray(value) ? value.filter(scalar).map(String) : void 0;
      case "cfx": {
        if (!isPlainObject(value)) return void 0;
        const clean = {};
        Object.keys(value).forEach((category) => {
          if ([true, "true", 1, "1"].includes(value[category])) clean[category] = true;
        });
        return clean;
      }
      default:
        return value;
    }
  }

  // src/index.js
  var version = "2.0.0";
  function init(target, options = {}) {
    let elements;
    if (typeof target === "string") {
      elements = Array.from(document.querySelectorAll(target));
    } else if (target instanceof Element) {
      elements = [target];
    } else {
      elements = Array.from(target || []);
    }
    return elements.map((el) => new TableFilterSort(el, options));
  }
  function autoInit(globalName = "TableFilterSortVars") {
    if (typeof window === "undefined") return;
    const initEntry = (vars) => {
      if (!vars || typeof vars !== "object" || vars.myObject) return;
      try {
        const instances = init(vars.mySelector || ".tfs-holder", vars);
        vars.myObjects = instances;
        vars.myObject = instances[0];
      } catch (error) {
        console.error(error);
      }
    };
    const run = () => {
      let list = window[globalName];
      if (!Array.isArray(list)) {
        list = [];
        window[globalName] = list;
      }
      list.forEach(initEntry);
      if (!list.tfsPatched) {
        const originalPush = list.push;
        Object.defineProperty(list, "tfsPatched", { value: true });
        list.push = function push(...items) {
          const result = originalPush.apply(this, items);
          items.forEach(initEntry);
          return result;
        };
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", run, { once: true });
    } else {
      run();
    }
  }
  TableFilterSort.init = init;
  TableFilterSort.autoInit = autoInit;
  TableFilterSort.createDefaults = createDefaults;
  TableFilterSort.compileTemplate = compileTemplate;
  TableFilterSort.version = version;
  var index_default = TableFilterSort;

  // src/auto.js
  if (typeof window !== "undefined") {
    window.TableFilterSort = index_default;
    autoInit();
  }
  var auto_default = index_default;
})();

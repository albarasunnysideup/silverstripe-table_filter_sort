/**
 * Pure value helpers: emptiness, type sniffing, coercion and comparison.
 * No DOM access in here, so all of it is trivially unit-testable.
 */

/**
 * Is this an "empty" value? (same rules as v1: '', 0, '0', false, null,
 * undefined, [] and {} are all empty)
 */
export function isEmptyValue(value) {
    if (value === undefined || value === null || value === '' || value === false || value === 0 || value === '0') {
        return true;
    }
    if (Array.isArray(value)) {
        return value.length === 0;
    }
    if (typeof value === 'object') {
        return Object.keys(value).length === 0;
    }
    return false;
}

/**
 * @returns {'array'|'object'|'boolean'|'number'|'string'|''}  '' = could not tell (empty)
 */
export function findDataTypeOfValue(value) {
    if (isEmptyValue(value)) return '';
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object') return 'object';
    if (value === true) return 'boolean';
    // eslint-disable-next-line no-restricted-globals
    return isNaN(value) ? 'string' : 'number';
}

/**
 * Accepts dd/mm/yyyy (as v1 did) and ISO yyyy-mm-dd[Thh:mm[:ss]].
 * @returns {number|null} timestamp or null when not a date
 */
export function parseDate(value) {
    if (typeof value !== 'string') return null;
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

export const isDate = (value) => parseDate(value) !== null;

/** "$1,234.50" -> 1234.5, "-3" -> -3, "abc" -> 0 */
export function toNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    if (typeof value === 'boolean') return value ? 1 : 0;
    const s = String(value).trim();
    if (s !== '' && !Number.isNaN(Number(s))) return Number(s);
    const n = parseFloat(s.replace(/[^0-9.-]/g, ''));
    return Number.isNaN(n) ? 0 : n;
}

const EMPTY_FOR_TYPE = { date: '', number: 0, boolean: false, object: null, string: '', '': '' };

/**
 * Coerce a value so it fits a data type. Arrays are validated item by item
 * (a new array is returned - the input is never mutated).
 *
 * @param {*} value
 * @param {string} dataType  date | number | boolean | string | object | ''
 */
export function validateValue(value, dataType = '') {
    if (isEmptyValue(value)) {
        return Object.prototype.hasOwnProperty.call(EMPTY_FOR_TYPE, dataType) ? EMPTY_FOR_TYPE[dataType] : '';
    }
    if (Array.isArray(value)) {
        return value.map((v) => validateValue(v, dataType));
    }
    if (typeof value === 'object') {
        return value;
    }
    switch (dataType) {
        case 'date':
            return isDate(value) ? value : '';
        case 'number':
            return toNumber(value);
        case 'boolean':
            return value === true;
        default:
            // v1 turned non-strings into '' for string columns, silently
            // dropping numbers that appeared in a text column. We keep them.
            return String(value).trim();
    }
}

/**
 * Flatten anything (arrays / objects / scalars) into one glued string.
 * Used to build the per-row keyword index.
 */
export function joinRecursively(value, glue = ' ') {
    const out = [];
    const walk = (v) => {
        if (v === null || v === undefined) return;
        if (typeof v === 'string' || typeof v === 'number') {
            out.push(v);
        } else if (Array.isArray(v)) {
            v.forEach(walk);
        } else if (typeof v === 'object') {
            Object.keys(v).forEach((k) => walk(v[k]));
        }
    };
    walk(value);
    return out.join(glue);
}

const collator =
    typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;

export const compareStrings = (a, b) => {
    const x = String(a);
    const y = String(b);
    if (collator) return collator.compare(x, y);
    const lx = x.toLowerCase();
    const ly = y.toLowerCase();
    if (lx === ly) return 0;
    return lx > ly ? 1 : -1;
};

export const compareNumbers = (a, b) => toNumber(a) - toNumber(b);

export const compareDates = (a, b) => {
    const x = parseDate(a);
    const y = parseDate(b);
    if (x === y) return 0;
    if (x === null) return -1;
    if (y === null) return 1;
    return x - y;
};

/** Comparator for a data dictionary DataType. */
export function comparatorFor(dataType) {
    if (dataType === 'number') return compareNumbers;
    if (dataType === 'date') return compareDates;
    return compareStrings;
}

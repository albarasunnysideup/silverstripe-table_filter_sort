/**
 * localStorage that never throws (private mode, disabled storage, quota...).
 */
function store() {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

export function readJSON(key, fallback) {
    const s = store();
    if (!s) return fallback;
    let raw;
    try {
        raw = s.getItem(key);
    } catch {
        return fallback;
    }
    if (raw === null || raw === 'undefined' || raw === '') return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        // v1 stored arrays with Array#toString -> "a,b,c"
        return raw;
    }
}

export function writeJSON(key, value) {
    const s = store();
    if (!s) return;
    try {
        s.setItem(key, JSON.stringify(value));
    } catch {
        /* storage full or disabled - favourites just won't persist */
    }
}

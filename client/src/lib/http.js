/**
 * fetch() based replacements for jQuery.post / jQuery.getJSON that keep the
 * exact same wire format, so the Silverstripe controller needs no changes:
 *  - bodies are encoded like jQuery.param (PHP style `a[b][0][c]=x`)
 *  - `X-Requested-With: XMLHttpRequest` is sent (Director::is_ajax())
 */

/**
 * Serialise nested data exactly like jQuery.param (non-traditional mode).
 * @param {Record<string, any>} data
 * @returns {string}
 */
export function toFormParams(data) {
    const pairs = [];
    const add = (key, raw) => {
        const value = typeof raw === 'function' ? raw() : raw;
        pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value == null ? '' : value)}`);
    };
    const build = (prefix, value) => {
        if (Array.isArray(value)) {
            value.forEach((v, i) => {
                if (/\[\]$/.test(prefix)) {
                    add(prefix, v);
                } else {
                    build(`${prefix}[${typeof v === 'object' && v != null ? i : ''}]`, v);
                }
            });
        } else if (value !== null && typeof value === 'object') {
            Object.keys(value).forEach((name) => build(`${prefix}[${name}]`, value[name]));
        } else {
            add(prefix, value);
        }
    };
    Object.keys(data).forEach((key) => build(key, data[key]));
    return pairs.join('&');
}

const AJAX_HEADERS = { 'X-Requested-With': 'XMLHttpRequest' };

async function request(url, init) {
    const response = await fetch(url, { credentials: 'same-origin', ...init });
    if (!response.ok) {
        throw new Error(`TableFilterSort: ${init.method || 'GET'} ${url} failed with HTTP ${response.status}`);
    }
    return response;
}

/** POST form-encoded data, resolve with the response text. */
export async function postForm(url, data) {
    const response = await request(url, {
        method: 'POST',
        headers: {
            ...AJAX_HEADERS,
            Accept: 'text/plain, text/html, */*; q=0.01',
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        },
        body: toFormParams(data),
    });
    return (await response.text()).trim();
}

/** GET and parse JSON. */
export async function getJSON(url) {
    const response = await request(url, {
        method: 'GET',
        headers: { ...AJAX_HEADERS, Accept: 'application/json, text/javascript, */*; q=0.01' },
    });
    return response.json();
}

/**
 * Tiny DOM helpers - the only "framework" this package needs.
 */

/** @returns {Element[]} */
export const qsa = (root, selector) => (root ? Array.from(root.querySelectorAll(selector)) : []);

/** @returns {Element|null} */
export const qs = (root, selector) => (root ? root.querySelector(selector) : null);

/**
 * Elements below `root` whose attribute equals `value` exactly.
 * Avoids building selectors from user/data strings (no escaping bugs).
 */
export function byAttr(root, attr, value) {
    return qsa(root, `[${attr}]`).filter((el) => el.getAttribute(attr) === String(value));
}

/**
 * Delegated event listener. Returns an "off" function.
 * `types` may contain several space separated event names.
 *
 * @param {EventTarget} root
 * @param {string} types
 * @param {string|null} selector   null = no delegation
 * @param {(event: Event, matched: Element) => void} handler
 * @param {AddEventListenerOptions} [options]
 */
export function on(root, types, selector, handler, options) {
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

const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape a value for use in HTML text or a quoted attribute. */
export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

let inertParser = null;

/**
 * Turn a string that may contain HTML / entities into plain, trimmed text.
 * Replacement for the old String.prototype.raw2safe.
 *
 * Uses an inert <template> so nothing in the string can execute or load
 * (the old version used a detached <div>, which DOES fire `onerror` handlers).
 * Strings without `<` or `&` (the vast majority) skip the parser entirely.
 */
export function htmlToText(value) {
    const s = String(value ?? '');
    if (s.indexOf('<') === -1 && s.indexOf('&') === -1) {
        return s.trim();
    }
    if (!inertParser) {
        inertParser = document.createElement('template');
    }
    inertParser.innerHTML = s;
    return (inertParser.content.textContent || '').trim();
}

/** Parse an HTML string into a DocumentFragment without executing anything. */
export function fragmentFromHTML(html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    return t.content;
}

const DEFAULT_DISPLAY = {
    TR: 'table-row',
    TD: 'table-cell',
    TH: 'table-cell',
    LI: 'list-item',
    SPAN: 'inline',
    A: 'inline',
    STRONG: 'inline',
    EM: 'inline',
    TBODY: 'table-row-group',
    TABLE: 'table',
};

export const isShown = (el) => !!el && el.isConnected && getComputedStyle(el).display !== 'none';

export function show(el) {
    if (!el) return;
    el.hidden = false;
    el.style.display = '';
    if (el.isConnected && getComputedStyle(el).display === 'none') {
        el.style.display = DEFAULT_DISPLAY[el.nodeName] || 'block';
    }
}

export function hide(el) {
    if (el) el.style.display = 'none';
}

export function toggle(el, visible) {
    (visible ? show : hide)(el);
}

const prefersReducedMotion = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * jQuery.slideUp / slideDown replacement using the Web Animations API.
 * Falls back to an instant toggle when animations are unavailable,
 * the duration is 0, or the user prefers reduced motion.
 *
 * @param {HTMLElement} el
 * @param {boolean} open
 * @param {number} [duration]
 * @returns {Promise<void>}
 */
export function slide(el, open, duration = 200) {
    return new Promise((resolve) => {
        if (!el) {
            resolve();
            return;
        }
        if (typeof el.getAnimations === 'function') {
            el.getAnimations().forEach((a) => a.cancel());
        }
        if (open) show(el);
        const canAnimate = duration > 0 && typeof el.animate === 'function' && !prefersReducedMotion() && el.isConnected;
        if (!canAnimate) {
            if (!open) hide(el);
            resolve();
            return;
        }
        const height = `${el.scrollHeight}px`;
        const animation = el.animate(
            [
                { height: open ? '0px' : height, overflow: 'hidden' },
                { height: open ? height : '0px', overflow: 'hidden' },
            ],
            { duration, easing: 'ease' },
        );
        animation.onfinish = () => {
            if (!open) hide(el);
            resolve();
        };
        animation.oncancel = () => resolve();
    });
}

/** Absolute top position of an element in the document. */
export const documentTop = (el) => el.getBoundingClientRect().top + window.scrollY;

/** Is any part of the element inside the viewport? (old jQuery.fn.isOnScreen) */
export function isOnScreen(el) {
    const rect = el.getBoundingClientRect();
    return rect.bottom >= 0 && rect.top <= window.innerHeight;
}

/**
 * Small, accessible (ARIA 1.2 combobox) autocomplete used for "tag" filters.
 * Replaces Awesomplete; generates the same `.awesomplete` markup so existing
 * themes keep working.
 */
import { escapeHtml } from './dom.js';

let uid = 0;

const escapeRegExp = (s) => s.replace(/[-\\^$*+?.()|[\]{}]/g, '\\$&');

/** Wrap case-insensitive matches of `term` in <mark>, escaping everything. */
export function highlight(text, term) {
    const t = term.trim();
    if (!t) return escapeHtml(text);
    return String(text)
        .split(new RegExp(`(${escapeRegExp(t)})`, 'gi'))
        .map((part, i) => (i % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part)))
        .join('');
}

export class Autocomplete {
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

        this.container = document.createElement('div');
        this.container.className = 'awesomplete';
        input.parentNode.insertBefore(this.container, input);
        this.container.append(input);

        this.ul = document.createElement('ul');
        this.ul.id = `${id}-list`;
        this.ul.hidden = true;
        this.ul.setAttribute('role', 'listbox');

        this.status = document.createElement('span');
        this.status.className = 'visually-hidden';
        this.status.setAttribute('role', 'status');
        this.status.setAttribute('aria-live', 'polite');

        this.container.append(this.ul, this.status);

        input.setAttribute('autocomplete', 'off');
        input.setAttribute('role', 'combobox');
        input.setAttribute('aria-autocomplete', 'list');
        input.setAttribute('aria-expanded', 'false');
        input.setAttribute('aria-controls', this.ul.id);

        this.handlers = {
            input: () => this.evaluate(),
            blur: () => this.close(),
            keydown: (e) => this.onKeydown(e),
            mousedown: (e) => {
                const li = e.target instanceof Element ? e.target.closest('li[role="option"]') : null;
                if (li && this.ul.contains(li)) {
                    e.preventDefault(); // keep focus in the input
                    this.select(Number(li.dataset.index));
                }
            },
        };
        input.addEventListener('input', this.handlers.input);
        input.addEventListener('blur', this.handlers.blur);
        input.addEventListener('keydown', this.handlers.keydown);
        this.ul.addEventListener('mousedown', this.handlers.mousedown);
    }

    suggestions(term) {
        const needle = term.toLowerCase();
        const { list, isExcluded, maxItems } = this.options;
        return list()
            .map(String)
            .filter((v) => v.toLowerCase().includes(needle) && !isExcluded(v))
            .sort((a, b) => a.length - b.length || (a < b ? -1 : 1))
            .slice(0, maxItems);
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
                // same as v1: typing something that matches nothing is undone
                this.input.value = value.slice(0, -1);
                this.evaluate();
            }
            return;
        }
        this.items = items;
        this.ul.innerHTML = items
            .map(
                (item, i) =>
                    `<li role="option" id="${this.ul.id}-${i}" data-index="${i}" aria-selected="false">${highlight(item, term)}</li>`,
            )
            .join('');
        this.status.textContent = `${items.length} results available`;
        this.open();
        this.goto(this.options.autoFirst ? 0 : -1);
    }

    open() {
        this.ul.hidden = false;
        this.isOpen = true;
        this.input.setAttribute('aria-expanded', 'true');
    }

    close() {
        if (!this.isOpen) return;
        this.ul.hidden = true;
        this.isOpen = false;
        this.index = -1;
        this.input.setAttribute('aria-expanded', 'false');
        this.input.removeAttribute('aria-activedescendant');
    }

    goto(index) {
        const lis = this.ul.children;
        if (this.index > -1 && lis[this.index]) lis[this.index].setAttribute('aria-selected', 'false');
        this.index = index;
        if (index > -1 && lis[index]) {
            lis[index].setAttribute('aria-selected', 'true');
            this.input.setAttribute('aria-activedescendant', lis[index].id);
            if (typeof lis[index].scrollIntoView === 'function') lis[index].scrollIntoView({ block: 'nearest' });
        } else {
            this.input.removeAttribute('aria-activedescendant');
        }
    }

    onKeydown(event) {
        if (!this.isOpen) return;
        const count = this.items.length;
        switch (event.key) {
            case 'Enter':
                if (this.index > -1) {
                    event.preventDefault();
                    this.select(this.index);
                }
                break;
            case 'Escape':
                event.preventDefault();
                this.close();
                break;
            case 'ArrowDown':
                event.preventDefault();
                this.goto(this.index < count - 1 ? this.index + 1 : count ? 0 : -1);
                break;
            case 'ArrowUp':
                event.preventDefault();
                this.goto(this.index > 0 ? this.index - 1 : count - 1);
                break;
            default:
        }
    }

    select(index) {
        const value = this.items[index];
        if (value === undefined) return;
        this.close();
        this.input.value = '';
        this.options.onSelect(value);
    }

    destroy() {
        this.input.removeEventListener('input', this.handlers.input);
        this.input.removeEventListener('blur', this.handlers.blur);
        this.input.removeEventListener('keydown', this.handlers.keydown);
        this.ul.removeEventListener('mousedown', this.handlers.mousedown);
    }
}

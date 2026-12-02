import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import { TableFilterSort } from '../src/index.js';

export const exampleHolderHTML = readFileSync(`${process.cwd()}/test/fixtures/example-holder.html`, 'utf8');
export const exampleData = JSON.parse(readFileSync(`${process.cwd()}/test/fixtures/example-data.json`, 'utf8'));

/** options that make everything synchronous-ish and quiet for tests */
export const fastOptions = {
    millisecondsBetweenActionsShort: 0,
    millisecondsBetweenActionsLong: 0,
    keywordSearchDelay: 0,
    slideDuration: 0,
};

export const flush = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms));

export function resetPage(url = '/test/page') {
    document.body.innerHTML = '';
    window.history.replaceState(null, '', url);
    window.localStorage.clear();
    window.scrollTo = vi.fn();
}

export async function mountJSON(options = {}, { url, storage = {} } = {}) {
    resetPage(url);
    Object.entries(storage).forEach(([key, value]) => window.localStorage.setItem(key, value));
    document.body.innerHTML = exampleHolderHTML;
    const holder = document.querySelector('.tfs-holder');
    const tfs = new TableFilterSort(holder, {
        ...fastOptions,
        rowRawData: structuredClone(exampleData),
        dataDictionary: { OriginalProducer: { Label: 'Original Producer' } },
        onError: vi.fn(),
        ...options,
    });
    await tfs.ready;
    await flush();
    return tfs;
}

export const people = [
    { name: 'Alice', age: 34, country: 'NZ', tags: ['a', 'b', 'c'] },
    { name: 'Bob', age: 25, country: 'AU', tags: ['b'] },
    { name: 'Carol', age: 41, country: 'NZ', tags: ['c'] },
    { name: 'Dave', age: '', country: 'UK', tags: [] },
    { name: 'Eve', age: 29, country: 'AU', tags: ['a'] },
];

export function htmlTable(rows = people) {
    const body = rows
        .map(
            (p) => `
        <tr class="tfstr">
            <td><a href="#" class="adf">♥</a></td>
            <td><span data-filter="Name">${p.name}</span></td>
            <td><span data-filter="Age">${p.age}</span></td>
            <td><span data-filter="Country" class="dl">${p.country}</span></td>
            <td>${p.tags.map((t) => `<span data-filter="Tag" class="dl">${t}</span>`).join(' ')}</td>
            <td><span data-filter="Kind">Person</span></td>
        </tr>`,
        )
        .join('');
    return `
    <div class="tfs-holder">
        <div class="tfs-filter-form-holder header-block">
            <ul>
                <li class="tfs-open-filter-form"><a href="#">Create Filter</a></li>
                <li class="quick-keyword"><input name="QuickKeyword" /></li>
                <li class="tfs-current-search-holder" data-no-filter-text="No filter selected"></li>
                <li class="tfs-match-count-holder"><span class="match-row-number"></span> / <span class="total-row-number"></span></li>
            </ul>
            <div class="tfs-filter-form-inner"></div>
            <ul><li class="tfs-clear"><a href="#">Clear</a></li></ul>
        </div>
        <div class="tfs-common-content-holder" data-title="Common Info"></div>
        <table class="tfs-table">
            <thead><tr>
                <th>Fav</th>
                <th><a href="#" class="sortable" data-sort-field="Name" data-sort-direction="asc">Name</a></th>
                <th><a href="#" class="sortable" data-sort-field="Age" data-sort-direction="asc" data-sort-default="true">Age</a></th>
                <th>Country</th>
                <th>Tags</th>
                <th>Kind</th>
            </tr></thead>
            <tbody>${body}</tbody>
        </table>
        <p class="no-matches-message">No entries match your filter</p>
        <div class="tfs-more-entries"><span class="pagination"></span></div>
        <span class="min-row-number"></span>-<span class="max-row-number"></span>
    </div>`;
}

export async function mountHTML(options = {}, rows = people) {
    resetPage();
    document.body.innerHTML = htmlTable(rows);
    const tfs = new TableFilterSort(document.querySelector('.tfs-holder'), {
        ...fastOptions,
        onError: vi.fn(),
        ...options,
    });
    await tfs.ready;
    await flush();
    return tfs;
}

export const visibleRows = () =>
    Array.from(document.querySelectorAll('tbody tr')).filter(
        (tr) => !tr.classList.contains('hide') && !tr.classList.contains('no-match'),
    );

export const text = (selector) => document.querySelector(selector)?.textContent.trim();

export function click(el) {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

export function change(el) {
    el.dispatchEvent(new Event('change', { bubbles: true }));
}

export function type(el, value) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

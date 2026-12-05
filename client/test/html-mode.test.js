import { describe, it, expect, afterEach } from 'vitest';
import { mountHTML, people, flush, click, change, type, visibleRows, text } from './helpers.js';

const names = () => visibleRows().map((tr) => tr.querySelector('[data-filter="Name"]').textContent);
const group = (category) => document.querySelector(`.tfs-filter-column[data-to-filter="${category}"]`);

afterEach(() => {
    document.querySelectorAll('.tfs-holder').forEach((h) => h.tableFilterSort?.destroy());
});

describe('HTML mode', () => {
    it('reads rows, gives them IDs and sorts by the default column', async () => {
        const tfs = await mountHTML();
        expect(tfs.useJSON).toBe(false);
        expect(tfs.myRowsTotalCount).toBe(5);
        document.querySelectorAll('tbody tr').forEach((tr) => expect(tr.id).toMatch(/^tfs-row-\d+$/));
        // Age asc - Dave has no age and must NOT disappear (v1 dropped rows without a value)
        expect(names()).toEqual(['Dave', 'Bob', 'Eve', 'Alice', 'Carol']);
        expect(document.querySelectorAll('tbody tr')).toHaveLength(5);
    });

    it('moves identical values to the common content box and removes the column', async () => {
        await mountHTML();
        expect(document.querySelector('.tfs-common-content-holder').textContent).toContain('Kind: Person');
        const headers = Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent.trim());
        expect(headers).toEqual(['Fav', 'Name', 'Age', 'Country', 'Tags']);
        document.querySelectorAll('tbody tr').forEach((tr) => expect(tr.cells).toHaveLength(5));
    });

    it('keeps 3+ values of the same category (v1 dropped the third)', async () => {
        const tfs = await mountHTML();
        const alice = Array.from(document.querySelectorAll('tbody tr')).find((tr) => tr.textContent.includes('Alice'));
        expect(tfs.rowRawData[alice.id].Tag).toEqual(['a', 'b', 'c']);
        group('Tag').querySelector('input[value="c"]').checked = true;
        change(group('Tag').querySelector('input'));
        await flush();
        expect(names().sort()).toEqual(['Alice', 'Carol']);
    });

    it('filters via direct links and marks rows', async () => {
        await mountHTML();
        const nz = Array.from(document.querySelectorAll('[data-filter="Country"]')).find((s) => s.textContent === 'NZ');
        click(nz);
        await flush();
        expect(names().sort()).toEqual(['Alice', 'Carol']);
        const bob = Array.from(document.querySelectorAll('tbody tr')).find((tr) => tr.textContent.includes('Bob'));
        expect(bob.classList.contains('no-match')).toBe(true);
        expect(nz.classList.contains('dl-on')).toBe(true);
        expect(text('.tfs-current-search-holder')).toContain('NZ');
    });

    it('pages with show / hide classes', async () => {
        const tfs = await mountHTML({ visibleRowCount: 2 });
        expect(names()).toEqual(['Dave', 'Bob']);
        tfs.gotoPage(2);
        await flush();
        expect(names()).toEqual(['Carol']);
        expect(document.querySelectorAll('.pagination a')).toHaveLength(2);
    });

    it('sorts the DOM rows and toggles direction', async () => {
        await mountHTML();
        const link = document.querySelector('a[data-sort-field="Name"]');
        click(link);
        await flush();
        expect(names()).toEqual(['Alice', 'Bob', 'Carol', 'Dave', 'Eve']);
        click(link);
        await flush();
        expect(names()).toEqual(['Eve', 'Dave', 'Carol', 'Bob', 'Alice']);
    });

    it('keyword search covers every value of a row', async () => {
        await mountHTML();
        type(document.querySelector('input[name="QuickKeyword"]'), 'au 25');
        await flush();
        expect(names()).toEqual(['Bob']);
        type(document.querySelector('input[name="QuickKeyword"]'), 'carol, uk');
        await flush();
        expect(names().sort()).toEqual(['Carol', 'Dave']);
    });

    it('favourites are painted on load in HTML mode too', async () => {
        document.body.innerHTML = '';
        const first = await mountHTML();
        const row = document.querySelector('tbody tr');
        click(row.querySelector('a.adf'));
        const saved = localStorage.getItem('TFS_mfv_/test/page');
        first.destroy();
        // re-mount with the same storage
        const { TableFilterSort } = await import('../src/index.js');
        const { htmlTable, fastOptions } = await import('./helpers.js');
        document.body.innerHTML = htmlTable(people);
        localStorage.setItem('TFS_mfv_/test/page', saved);
        const tfs = new TableFilterSort(document.querySelector('.tfs-holder'), fastOptions);
        await tfs.ready;
        expect(document.getElementById(row.id).classList.contains('fav')).toBe(true);
    });

    it('opens and closes the filter form', async () => {
        const tfs = await mountHTML();
        const holder = document.querySelector('.tfs-holder');
        const inner = document.querySelector('.tfs-filter-form-inner');
        expect(inner.style.display).toBe('none');
        await tfs.toggleFilterForm();
        expect(holder.classList.contains('filter-is-open')).toBe(true);
        expect(inner.style.display).not.toBe('none');
        click(document.querySelector('.tfs-open-filter-form a'));
        await flush();
        expect(holder.classList.contains('filter-is-open')).toBe(false);
    });

    it('inverts a checkbox group', async () => {
        await mountHTML();
        click(group('Country').querySelector('.inverse-selection'));
        await flush();
        expect(names().sort()).toEqual(['Alice', 'Bob', 'Carol', 'Dave', 'Eve']);
        group('Country').querySelector('input[value="nz"]').checked = false;
        change(group('Country').querySelector('input[value="nz"]'));
        await flush();
        expect(names().sort()).toEqual(['Bob', 'Dave', 'Eve']);
    });

    it('excludes the selection instead of requiring it', async () => {
        const tfs = await mountHTML();
        const country = group('Country');
        country.querySelector('input[value="nz"]').checked = true;
        click(country.querySelector('.exclude-selection'));
        await flush();
        expect(country.classList.contains('excluding')).toBe(true);
        expect(tfs.cfx).toEqual({ Country: true });
        expect(names().sort()).toEqual(['Bob', 'Dave', 'Eve']);
        expect(text('.tfs-current-search-holder')).toContain('not');

        // switching it off again requires the selection
        click(country.querySelector('.exclude-selection'));
        await flush();
        expect(tfs.cfx).toEqual({});
        expect(names().sort()).toEqual(['Alice', 'Carol']);
    });

    it('excludes rows that have ANY of the excluded values (multi value) and survives a form rebuild', async () => {
        const tfs = await mountHTML();
        const tag = group('Tag');
        tag.querySelector('input[value="a"]').checked = true;
        click(tag.querySelector('.exclude-selection'));
        await flush();
        expect(names().sort()).toEqual(['Bob', 'Carol', 'Dave']);

        tfs.createFilterForm();
        expect(group('Tag').classList.contains('excluding')).toBe(true);
        expect(group('Tag').querySelector('input[value="a"]').checked).toBe(true);
        expect(group('Tag').querySelector('.exclude-selection').getAttribute('aria-pressed')).toBe('true');
    });

    it('applies cfx from the URL and clears it on reset', async () => {
        const tfs = await mountHTML();
        tfs.applyState({ cfi: { Country: [{ vtm: 'au', ivl: 'AU' }] }, cfx: { Country: 'true', Bogus: 'no' } }, ['cfi', 'cfx']);
        tfs.createFilterForm();
        tfs.runCurrentFilter();
        await flush();
        expect(tfs.cfx).toEqual({ Country: true });
        expect(names().sort()).toEqual(['Alice', 'Carol', 'Dave']);
        tfs.resetAll();
        await flush();
        expect(tfs.cfx).toEqual({});
        expect(names()).toHaveLength(5);
    });
});

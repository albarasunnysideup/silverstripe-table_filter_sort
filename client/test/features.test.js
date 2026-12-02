import { describe, it, expect, vi, afterEach } from 'vitest';
import { TableFilterSort } from '../src/index.js';
import { stringify } from '../src/lib/jsurl.js';
import { resetPage, fastOptions, flush, change, type, mountJSON, exampleData } from './helpers.js';

const group = (category) => document.querySelector(`.tfs-filter-column[data-to-filter="${category}"]`);

afterEach(() => {
    document.querySelectorAll('.tfs-holder').forEach((h) => h.tableFilterSort?.destroy());
});

function mount(bodyRows, options = {}, head = '') {
    resetPage();
    document.body.innerHTML = `
        <div class="tfs-holder">
            <div class="tfs-filter-form-holder"><div class="tfs-filter-form-inner"></div></div>
            <table class="tfs-table"><thead><tr>${head}</tr></thead><tbody>${bodyRows}</tbody></table>
        </div>`;
    const tfs = new TableFilterSort(document.querySelector('.tfs-holder'), { ...fastOptions, onError: vi.fn(), ...options });
    return tfs.ready.then(async () => {
        await flush();
        return tfs;
    });
}

const shownIds = () =>
    Array.from(document.querySelectorAll('tbody tr'))
        .filter((tr) => tr.classList.contains('show'))
        .map((tr) => tr.id);

describe('editable cells', () => {
    it('changing a select updates the data and the filter options', async () => {
        const row = (id, status) => `
            <tr class="tfstr" id="${id}">
                <td><span data-filter="Name">${id}</span></td>
                <td><select data-filter="Status"><option ${status === 'open' ? 'selected' : ''}>open</option><option ${status === 'closed' ? 'selected' : ''}>closed</option></select></td>
            </tr>`;
        const tfs = await mount(row('a', 'open') + row('b', 'open') + row('c', 'closed'));
        expect(tfs.hasFormElements).toBe(true);
        expect(tfs.dataDictionary.Status.IsEditable).toBe(true);
        const select = document.querySelector('#b select');
        select.value = 'closed';
        change(select);
        expect(tfs.dataDictionary.Status.Values.b).toEqual(['closed']);
        tfs.createFilterForm();
        group('Status').querySelector('input[value="closed"]').checked = true;
        change(group('Status').querySelector('input'));
        await flush();
        expect(shownIds().sort()).toEqual(['b', 'c']);
    });
});

describe('date filters', () => {
    it('filters a date category by range (dd/mm/yyyy data)', async () => {
        const rows = ['01/01/2020', '15/06/2021', '31/12/2022', '05/05/2023', '01/02/2024', '09/09/2019', '10/10/2025']
            .map((d, i) => `<tr class="tfstr" id="r${i}"><td><span data-filter="When">${d}</span></td></tr>`)
            .join('');
        const tfs = await mount(rows, {
            dataDictionary: { When: { DataType: 'date', CanFilter: true } },
            maximumNumberOfFilterOptions: 3,
        });
        const gt = group('When').querySelector('input[data-dir="gt"]');
        const lt = group('When').querySelector('input[data-dir="lt"]');
        expect(gt.type).toBe('date');
        gt.value = '2021-01-01';
        lt.value = '2023-12-31';
        change(lt);
        await flush();
        expect(tfs.myRowsMatching.sort()).toEqual(['r1', 'r2', 'r3']);
    });

    it('sorts dates chronologically', async () => {
        const rows = ['01/02/2024', '09/09/2019', '15/06/2021']
            .map((d, i) => `<tr class="tfstr" id="r${i}"><td><span data-filter="When">${d}</span></td></tr>`)
            .join('');
        const tfs = await mount(
            rows,
            { dataDictionary: { When: { DataType: 'date' } } },
            '<th><a href="#" class="sortable" data-sort-field="When" data-sort-direction="asc">When</a></th>',
        );
        expect(tfs.myRowsSorted).toEqual(['r1', 'r2', 'r0']);
    });
});

describe('keyword helpers', () => {
    it('keywordToFilterFieldArray turns a matching keyword into a category filter', async () => {
        const tfs = await mountJSON({ keywordToFilterFieldArray: ['Colour'] });
        type(document.querySelector('input[name="QuickKeyword"]'), 'Crazy Dots');
        await flush();
        expect(tfs.cfi.Colour).toEqual([{ vtm: 'crazy dots', ivl: 'Crazy Dots' }]);
        expect(tfs.cfi.Keyword).toBeUndefined();
        expect(tfs.myRowsMatching).toHaveLength(
            Object.values(exampleData).filter((r) => r.Colour === 'Crazy Dots').length,
        );
    });

    it('" OR " splits phrases', async () => {
        const tfs = await mountJSON();
        type(document.querySelector('input[name="QuickKeyword"]'), 'dill OR turnip');
        await flush();
        expect(tfs.cfi.Keyword.map((k) => k.vtm)).toEqual(['dill', 'turnip']);
    });
});

describe('data options', () => {
    it('rawDataFieldKey maps short keys to category names', async () => {
        const data = {};
        Object.entries(exampleData).forEach(([id, r]) => {
            data[id] = { c: r.Colour, p: r.Price, SKU: r.SKU, Tags: r.Tags, Size: r.Size };
        });
        const tfs = await mountJSON({ rowRawData: data, rawDataFieldKey: { c: 'Colour', p: 'Price' } });
        expect(Object.keys(tfs.dataDictionary)).toEqual(expect.arrayContaining(['Colour', 'Price']));
        expect(tfs.dataDictionary.c).toBeUndefined();
        expect(document.querySelector('tbody [data-filter="Colour"]').textContent).not.toBe('');
    });

    it('includeInFilter controls which filters show and in which order', async () => {
        await mountJSON({ includeInFilter: ['Size', 'Colour'] });
        const order = Array.from(document.querySelectorAll('.tfs-filter-column[data-to-filter]')).map((g) =>
            g.getAttribute('data-to-filter'),
        );
        expect(order).toEqual(['Size', 'Colour', 'Favourites', 'Keyword']);
    });
});

describe('history', () => {
    it('re-applies state on popstate (back / forward)', async () => {
        const tfs = await mountJSON();
        window.history.replaceState(null, '', `#${stringify({ cfi: { Size: [{ vtm: 'small', ivl: 'Small' }] } })}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
        await flush();
        expect(group('Size').querySelector('input[value="small"]').checked).toBe(true);
        expect(tfs.myRowsMatching).toHaveLength(Object.values(exampleData).filter((r) => r.Size === 'Small').length);
    });
});

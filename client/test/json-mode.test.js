import { describe, it, expect, vi, afterEach } from 'vitest';
import { stringify } from '../src/lib/jsurl.js';
import { mountJSON, exampleData, flush, click, change, type, text } from './helpers.js';

const rows = Object.entries(exampleData);
const bodyRows = () => Array.from(document.querySelectorAll('table.tfs-table > tbody > tr'));
const cellText = (tr, category) => tr.querySelector(`[data-filter="${category}"]`)?.textContent.trim();
const group = (category) => document.querySelector(`.tfs-filter-column[data-to-filter="${category}"]`);

afterEach(() => {
    document.querySelectorAll('.tfs-holder').forEach((h) => h.tableFilterSort?.destroy());
    vi.unstubAllGlobals();
});

describe('JSON mode - startup', () => {
    it('renders one page of rows from the template', async () => {
        const tfs = await mountJSON();
        expect(bodyRows()).toHaveLength(10);
        expect(document.querySelector('.tfs-holder').classList.contains('loading')).toBe(false);
        expect(text('.tfs-no-match-count-holder .total-row-number')).toBe(String(rows.length));
        expect(tfs.myRowsVisible).toHaveLength(10);
    });

    it('applies the default sort (Price, desc)', async () => {
        await mountJSON();
        const prices = bodyRows().map((tr) => Number(cellText(tr, 'Price')));
        const expected = rows
            .map(([, r]) => r.Price)
            .sort((a, b) => b - a)
            .slice(0, 10);
        expect(prices).toEqual(expected);
        const link = document.querySelector('a[data-sort-field="Price"]');
        expect(link.classList.contains('sort-desc')).toBe(true);
        expect(link.getAttribute('data-sort-direction')).toBe('asc');
        expect(link.closest('th').getAttribute('aria-sort')).toBe('descending');
    });

    it('moves identical columns into the common content box and drops their columns', async () => {
        await mountJSON();
        const common = document.querySelector('.tfs-common-content-holder');
        expect(common.textContent).toContain('Type: Test Product');
        expect(common.textContent).toContain('Original Producer: Sunny Side Up');
        expect(common.querySelector('h3').textContent).toBe('Common Info');
        // collapsed by default, opens on click
        const details = common.querySelector('details');
        expect(details.open).toBe(false);
        expect(details.querySelector('summary h3')).not.toBeNull();
        const headers = Array.from(document.querySelectorAll('thead th')).map((th) => th.textContent.trim());
        expect(headers).not.toContain('Type');
        expect(headers).not.toContain('Producer');
        expect(headers).toContain('SKU');
        expect(bodyRows()[0].children).toHaveLength(headers.length);
    });

    it('builds the right kind of filter for each column', async () => {
        await mountJSON();
        expect(group('Colour').getAttribute('field-type')).toBe('checkbox');
        expect(group('Size').getAttribute('field-type')).toBe('checkbox');
        expect(group('Rating').getAttribute('field-type')).toBe('checkbox');
        expect(group('Price').getAttribute('field-type')).toBe('number');
        expect(group('Weight').getAttribute('field-type')).toBe('number');
        expect(group('Tags').getAttribute('field-type')).toBe('tag');
        expect(group('Favourites')).not.toBeNull();
        expect(group('Keyword')).not.toBeNull();
        expect(group('Type')).toBeNull();
        expect(group('InputValue')).toBeNull();
        // labels are escaped text, values lower case
        const labels = Array.from(group('Colour').querySelectorAll('label:not(.tfs-group-label)')).map((l) => l.textContent);
        expect(labels).toContain('Crazy Dots');
        expect(group('Colour').querySelector('input[value="crazy dots"]')).not.toBeNull();
    });

    it('sets select / input values from data-tfsvalue', async () => {
        await mountJSON();
        const select = bodyRows()[0].querySelector('select');
        expect(select.value).toBe('yes');
    });
});

describe('JSON mode - filtering', () => {
    it('filters with checkboxes (OR inside a group)', async () => {
        const tfs = await mountJSON();
        const red = group('Colour').querySelector('input[value="red"]');
        const blue = group('Colour').querySelector('input[value="blue"]');
        red.checked = true;
        blue.checked = true;
        change(red);
        await flush();
        const expected = rows.filter(([, r]) => r.Colour === 'red' || r.Colour === 'blue').length;
        expect(tfs.myRowsMatching).toHaveLength(expected);
        bodyRows().forEach((tr) => expect(['red', 'blue']).toContain(cellText(tr, 'Colour')));
        expect(text('.tfs-match-count-holder .match-row-number')).toBe(String(expected));
        expect(document.querySelector('.tfs-holder').classList.contains('tfs-has-filter')).toBe(true);
        expect(text('.tfs-current-search-holder')).toContain('Colour');
        // the URL holds the state
        expect(window.location.hash).toContain('cfi');
        expect(window.location.hash).toContain('red');
    });

    it('combines groups with AND', async () => {
        const tfs = await mountJSON();
        group('Colour').querySelector('input[value="red"]').checked = true;
        group('Size').querySelector('input[value="large"]').checked = true;
        change(group('Size').querySelector('input'));
        await flush();
        const expected = rows.filter(([, r]) => r.Colour === 'red' && r.Size === 'Large').length;
        expect(tfs.myRowsMatching).toHaveLength(expected);
    });

    it('filters numeric ranges (inclusive)', async () => {
        const tfs = await mountJSON();
        const gt = group('Price').querySelector('input[data-dir="gt"]');
        const lt = group('Price').querySelector('input[data-dir="lt"]');
        gt.value = '200';
        lt.value = '600';
        change(lt);
        await flush();
        const expected = rows.filter(([, r]) => r.Price >= 200 && r.Price <= 600).length;
        expect(tfs.myRowsMatching).toHaveLength(expected);
        bodyRows().forEach((tr) => {
            const price = Number(cellText(tr, 'Price'));
            expect(price).toBeGreaterThanOrEqual(200);
            expect(price).toBeLessThanOrEqual(600);
        });
    });

    it('searches keywords from the quick search box (words AND, comma phrases OR)', async () => {
        const tfs = await mountJSON();
        const quick = document.querySelector('input[name="QuickKeyword"]');
        type(quick, 'dill');
        await flush();
        const hasWord = (r, w) => JSON.stringify(r).toLowerCase().includes(w);
        expect(tfs.myRowsMatching).toHaveLength(rows.filter(([, r]) => hasWord(r, 'dill')).length);
        expect(document.querySelector('input[name="Keyword"]').value).toBe('dill');

        type(quick, 'dill, turnip');
        await flush();
        expect(tfs.myRowsMatching).toHaveLength(rows.filter(([, r]) => hasWord(r, 'dill') || hasWord(r, 'turnip')).length);
    });

    it('filters by clicking a value in a row (direct link) and highlights it', async () => {
        const tfs = await mountJSON();
        const span = bodyRows()[0].querySelector('[data-filter="Colour"].dl');
        const colour = span.textContent.trim();
        click(span);
        await flush();
        expect(tfs.myRowsMatching).toHaveLength(rows.filter(([, r]) => r.Colour === colour).length);
        expect(bodyRows()[0].querySelector('[data-filter="Colour"]').classList.contains('dl-on')).toBe(true);
        // clicking again removes it
        click(bodyRows()[0].querySelector('[data-filter="Colour"].dl'));
        await flush();
        expect(tfs.hasFilter()).toBe(false);
    });

    it('adds a tag through a direct link even when the tag filter is an autocomplete', async () => {
        const tfs = await mountJSON();
        const tag = bodyRows()[0].querySelector('[data-filter="Tags"].dl');
        click(tag);
        await flush();
        const checkbox = group('Tags').querySelector('input.checkbox');
        expect(checkbox.checked).toBe(true);
        expect(group('Tags').querySelector('label[for]').textContent).toBe(tag.textContent.trim());
        expect(tfs.myRowsMatching.length).toBeGreaterThan(0);
        expect(tfs.myRowsMatching.every((id) => exampleData[id].Tags.includes(tag.textContent.trim()))).toBe(true);
    });

    it('tag autocomplete suggests, selects with Enter and filters', async () => {
        const tfs = await mountJSON();
        const input = group('Tags').querySelector('input.awesomplete');
        type(input, 'arti');
        const items = Array.from(group('Tags').querySelectorAll('.awesomplete li[role="option"]'));
        expect(items.length).toBeGreaterThan(0);
        expect(items[0].querySelector('mark').textContent.toLowerCase()).toBe('arti');
        expect(input.getAttribute('aria-expanded')).toBe('true');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        await flush();
        expect(input.value).toBe('');
        expect(group('Tags').querySelectorAll('input.checkbox:checked')).toHaveLength(1);
        expect(tfs.cfi.Tags).toHaveLength(1);
        // the chosen value is no longer suggested
        type(input, items[0].textContent);
        expect(Array.from(group('Tags').querySelectorAll('li[role="option"]')).map((li) => li.textContent)).not.toContain(
            items[0].textContent,
        );
    });

    it('clear filter resets everything', async () => {
        const tfs = await mountJSON();
        type(document.querySelector('input[name="QuickKeyword"]'), 'dill');
        await flush();
        expect(tfs.hasFilter()).toBe(true);
        click(document.querySelector('.tfs-clear a'));
        await flush();
        expect(tfs.hasFilter()).toBe(false);
        expect(document.querySelector('input[name="QuickKeyword"]').value).toBe('');
        expect(text('.tfs-current-search-holder')).toBe('No filter selected');
    });

    it('enter in a filter text field does not submit / reload', async () => {
        await mountJSON();
        const form = document.querySelector('.tfs-filter-form-options');
        const event = new Event('submit', { bubbles: true, cancelable: true });
        form.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
    });
});

describe('JSON mode - sorting and paging', () => {
    it('sorts by clicking a header and toggles direction', async () => {
        const tfs = await mountJSON();
        const link = document.querySelector('a[data-sort-field="Weight"]');
        click(link);
        await flush();
        const weights = bodyRows().map((tr) => Number(cellText(tr, 'Weight')));
        expect(weights).toEqual([...weights].sort((a, b) => a - b));
        expect(tfs.csr).toEqual({ sdi: 'asc', sct: 'Weight' });
        click(link);
        await flush();
        const desc = bodyRows().map((tr) => Number(cellText(tr, 'Weight')));
        expect(desc).toEqual([...desc].sort((a, b) => b - a));
    });

    it('keeps the sort order after clearing a filter (v1 lost it)', async () => {
        await mountJSON();
        click(document.querySelector('a[data-sort-field="SKU"]'));
        await flush();
        group('Colour').querySelector('input[value="red"]').checked = true;
        change(group('Colour').querySelector('input'));
        await flush();
        click(document.querySelector('.tfs-clear a'));
        await flush();
        expect(bodyRows().map((tr) => Number(cellText(tr, 'SKU')))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    it('pages through results', async () => {
        const tfs = await mountJSON();
        const pagination = document.querySelector('.pagination');
        expect(pagination.querySelector('[aria-current="page"]').textContent).toBe('[1]');
        click(pagination.querySelector('a[data-page="1"]'));
        await flush();
        expect(tfs.pge).toBe(1);
        expect(tfs.myRowsVisible).toEqual(tfs.myRowsSorted.slice(10, 20));
        expect(text('.min-row-number')).toBe('11');
        expect(text('.max-row-number')).toBe('20');
        expect(window.location.hash).toContain('pge~1');
    });

    it('changes rows per page and remembers it', async () => {
        const tfs = await mountJSON();
        const input = document.querySelector('.total-showing-row-number input');
        type(input, '25');
        await flush(20);
        expect(tfs.visibleRowCount).toBe(25);
        expect(bodyRows()).toHaveLength(25);
        expect(JSON.parse(localStorage.getItem('TFS_visibleRowCount'))).toBe(25);
    });
});

describe('JSON mode - favourites', () => {
    it('toggles favourites, stores them and filters by them', async () => {
        const tfs = await mountJSON();
        const first = bodyRows()[0];
        click(first.querySelector('a.adf'));
        expect(tfs.mfv).toEqual([first.id]);
        expect(first.classList.contains('fav')).toBe(true);
        expect(document.querySelector('.tfs-holder').classList.contains('tfs-has-favourites')).toBe(true);
        expect(JSON.parse(localStorage.getItem('TFS_mfv_/test/page'))).toEqual([first.id]);

        click(document.querySelector('.filter-for-favourites a'));
        await flush();
        expect(tfs.myRowsMatching).toEqual([first.id]);
        expect(document.querySelector('.tfs-holder').classList.contains('tfs-has-favourites-in-filter')).toBe(true);
        click(document.querySelector('.filter-for-favourites a'));
        await flush();
        expect(tfs.hasFilter()).toBe(false);
    });

    it('restores favourites from localStorage (v1 never managed to)', async () => {
        const id = rows[3][0];
        const tfs = await mountJSON(
            {},
            { storage: { 'TFS_mfv_/test/page': JSON.stringify([id, 'no-such-row']), TFS_visibleRowCount: '3' } },
        );
        expect(tfs.mfv).toEqual([id]);
        expect(tfs.visibleRowCount).toBe(3);
        expect(document.querySelector('.tfs-holder').classList.contains('tfs-has-favourites')).toBe(true);
        expect(JSON.parse(localStorage.getItem('TFS_mfv_/test/page'))).toEqual([id]);
    });
});

describe('JSON mode - URL state', () => {
    it('restores filter, sort and page from the #fragment', async () => {
        const state = {
            cfi: { Colour: [{ vtm: 'red', ivl: 'red' }] },
            csr: { sdi: 'asc', sct: 'SKU' },
            pge: 0,
        };
        const tfs = await mountJSON({}, { url: `/test/page#${stringify(state)}` });
        expect(group('Colour').querySelector('input[value="red"]').checked).toBe(true);
        expect(tfs.myRowsMatching).toHaveLength(rows.filter(([, r]) => r.Colour === 'red').length);
        const skus = bodyRows().map((tr) => Number(cellText(tr, 'SKU')));
        expect(skus).toEqual([...skus].sort((a, b) => a - b));
    });

    it('ignores unknown / dangerous keys in the fragment', async () => {
        const state = { serverConnectionURL: 'https://evil.example/', debug: true, cfi: 'nonsense' };
        const tfs = await mountJSON({}, { url: `/test/page#${stringify(state)}` });
        expect(tfs.serverConnectionURL).toBe('/tfs/');
        expect(tfs.debug).toBe(false);
        expect(tfs.hasFilter()).toBe(false);
    });

    it('escapes filter values that come from the URL', async () => {
        const evil = '<img src=x onerror="window.__pwned=1">';
        const state = { cfi: { Keyword: [{ vtm: evil, ivl: evil }] } };
        await mountJSON({}, { url: `/test/page#${stringify(state)}` });
        await flush(20);
        expect(window.__pwned).toBeUndefined();
        expect(document.querySelector('.tfs-current-search-holder img')).toBeNull();
    });
});

describe('server interaction', () => {
    it('loads a saved filter with ?load=CODE (same request format as v1)', async () => {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({ Data: JSON.stringify({ cfi: { Size: [{ vtm: 'small', ivl: 'Small' }] } }) }),
        }));
        vi.stubGlobal('fetch', fetchMock);
        const tfs = await mountJSON({}, { url: '/test/page?load=abc123' });
        await flush(20);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('/tfs/load/abc123/');
        expect(init.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(tfs.cfi.Size).toEqual([{ vtm: 'small', ivl: 'Small' }]);
        expect(tfs.myRowsMatching).toHaveLength(rows.filter(([, r]) => r.Size === 'Small').length);
    });

    it('posts the filter to start/ and opens the returned page in a <dialog>', async () => {
        const fetchMock = vi.fn(async () => ({ ok: true, text: async () => ' /tfs/save/xyz ' }));
        vi.stubGlobal('fetch', fetchMock);
        const tfs = await mountJSON({ filtersParentPageID: 'Test Filter' });
        group('Colour').querySelector('input[value="red"]').checked = true;
        change(group('Colour').querySelector('input'));
        await flush();
        click(document.querySelector('.tfs-save-and-load.save.filters a'));
        await flush();
        const [url, init] = fetchMock.mock.calls[0];
        expect(url).toBe('/tfs/start/');
        expect(init.method).toBe('POST');
        expect(init.headers['Content-Type']).toContain('application/x-www-form-urlencoded');
        expect(decodeURIComponent(init.body)).toContain('cfi[Colour][0][vtm]=red');
        expect(decodeURIComponent(init.body)).toContain('ParentPageID=Test Filter');
        const dialog = document.querySelector('dialog.tfs-modal');
        expect(dialog).not.toBeNull();
        expect(dialog.querySelector('iframe').src).toBe(`${window.location.origin}/tfs/save/xyz`);
        expect(tfs.onError).not.toHaveBeenCalled();
    });

    it('refuses javascript: URLs from the server', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, text: async () => 'javascript:alert(1)' })));
        const tfs = await mountJSON({ filtersParentPageID: 'x' });
        click(document.querySelector('.tfs-save-and-load.load.filters a'));
        await flush();
        expect(document.querySelector('dialog')).toBeNull();
        expect(tfs.onError).toHaveBeenCalled();
    });

    it('removes save / load links when no parent page IDs are set', async () => {
        await mountJSON();
        expect(document.querySelector('.tfs-save-and-load')).toBeNull();
    });
});

describe('API', () => {
    it('keeps the v1 public API', async () => {
        const tfs = await mountJSON();
        expect(tfs.getVar('visibleRowCount')).toBe(10);
        expect(tfs.setVar('visibleRowCount', 5)).toBe(tfs);
        tfs.reloadCurrentSelection();
        await flush();
        expect(bodyRows()).toHaveLength(5);
        tfs.gotoPage(2);
        await flush();
        expect(tfs.myRowsVisible).toEqual(tfs.myRowsSorted.slice(10, 15));
        const id = tfs.myRowsVisible[0];
        tfs.updateDataDictionaryForCategoryRow('Colour', id, 'Ultraviolet');
        expect(tfs.dataDictionary.Colour.Values[id]).toEqual(['Ultraviolet']);
        expect(tfs.dataDictionary.Colour.Options).toContain('Ultraviolet');
        expect(typeof tfs.resetAll).toBe('function');
    });

    it('fires DOM events and lets you override methods via options', async () => {
        const rendered = vi.fn();
        document.addEventListener('tfs:render', rendered);
        const tfs = await mountJSON({ getCategoryLabel: (c) => `#${c}` });
        expect(rendered).toHaveBeenCalled();
        expect(rendered.mock.calls.at(-1)[0].detail.matchCount).toBe(rows.length);
        expect(group('Colour').querySelector('.tfs-group-label').textContent).toBe('#Colour');
        document.removeEventListener('tfs:render', rendered);
        tfs.destroy();
    });

    it('calls the v1 callbacks with the instance', async () => {
        const calls = [];
        const fx = (name) => (instance) => calls.push([name, instance]);
        const tfs = await mountJSON({
            initFX1: fx('initFX1'),
            initFX2: fx('initFX2'),
            startRowFX1: fx('startRowFX1'),
            endRowFX2: fx('endRowFX2'),
        });
        const names = calls.map(([n]) => n);
        expect(names).toContain('initFX1');
        expect(names).toContain('initFX2');
        expect(names).toContain('startRowFX1');
        expect(names).toContain('endRowFX2');
        expect(calls.every(([, i]) => i === tfs)).toBe(true);
    });
});

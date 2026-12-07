import { describe, it, expect, afterEach } from 'vitest';
import { mountJSON, flush, type } from './helpers.js';

afterEach(() => {
    document.querySelectorAll('.tfs-holder').forEach((h) => h.tableFilterSort?.destroy());
});

const rows = () => ({
    r1: { Name: 'ai connector', Branches: ['dev-main', 'dev-upgrade/ss6'], URL: 'https://example.com/upgrade' },
    r2: { Name: 'upgrade helper', Branches: ['dev-main'], URL: 'https://example.com/helper' },
    r3: { Name: 'menus', Branches: ['dev-main'], URL: 'https://example.com/menus' },
});

async function search(options, text) {
    const tfs = await mountJSON({ rowRawData: rows(), ...options });
    type(document.querySelector('input[name="QuickKeyword"]'), text);
    await flush(20);
    return tfs;
}

describe('keywordIgnoreCategories', () => {
    it('is empty by default: every category is searched', async () => {
        const tfs = await search({}, 'upgrade');
        expect(tfs.myRowsMatching.sort()).toEqual(['r1', 'r2']);
    });

    it('leaves the listed categories out of the keyword search', async () => {
        const tfs = await search({ keywordIgnoreCategories: ['Branches', 'URL'] }, 'upgrade');
        expect(tfs.myRowsMatching).toEqual(['r2']);
    });

    it('keeps the values of ignored categories in the data', async () => {
        const tfs = await search({ keywordIgnoreCategories: ['Branches'] }, 'menus');
        expect(tfs.myRowsMatching).toEqual(['r3']);
        expect(tfs.dataDictionary.Branches.Values.r1).toContain('dev-upgrade/ss6');
    });

    it('works together with keywordRanking', async () => {
        const tfs = await search(
            { keywordIgnoreCategories: ['Branches', 'URL'], keywordRanking: true, keywordRankingWeights: { Name: 10 } },
            'upgrade',
        );
        expect(tfs.myRowsVisible).toEqual(['r2']);
    });
});

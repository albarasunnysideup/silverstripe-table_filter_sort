import { describe, it, expect, afterEach } from 'vitest';
import { mountJSON, mountHTML, flush, type, click, visibleRows } from './helpers.js';
import { fieldPoints, normaliseForRanking, rowScore } from '../src/lib/ranking.js';

afterEach(() => {
    document.querySelectorAll('.tfs-holder').forEach((h) => h.tableFilterSort?.destroy());
});

/** a small module list, in "newest first" order */
function modules() {
    return {
        r1: { Name: 'main', Tags: ['menu'], Notes: 'Main menu helpers' },
        r2: { Name: 'email-templates', Tags: ['email'], Notes: 'Nicer emails' },
        r3: { Name: 'chatbot', Tags: ['ai', 'chat'], Notes: 'A chat window for your site' },
        r4: { Name: 'content-tools', Tags: ['cms'], Notes: 'Write content with AI from the CMS' },
        r5: { Name: 'ai', Tags: ['openai'], Notes: 'Connect Silverstripe to large language models' },
        r6: { Name: 'sitemaps', Tags: ['seo', 'google'], Notes: 'Google sitemaps for your site' },
        r7: { Name: 'google-maps', Tags: ['maps'], Notes: 'Embed a Google map in a page' },
    };
}

const weights = { Name: 10, Tags: 6, Notes: 2 };

async function search(options, text) {
    const tfs = await mountJSON({
        rowRawData: modules(),
        keywordRanking: true,
        keywordRankingWeights: weights,
        ...options,
    });
    type(document.querySelector('input[name="QuickKeyword"]'), text);
    await flush(20);
    return tfs;
}

describe('ranking helpers', () => {
    it('normalises punctuation and case', () => {
        expect(normaliseForRanking('Google-Maps/API ')).toBe('google maps api');
    });

    it('gives most points to a whole field match, then whole words, then word starts, then inside words', () => {
        const exact = fieldPoints('ai', 'ai');
        const whole = fieldPoints('silverstripe ai tools', 'ai');
        const start = fieldPoints('airtable sync', 'ai');
        const inside = fieldPoints('main', 'ai');
        expect(exact).toBeGreaterThan(whole);
        expect(whole).toBeGreaterThan(start);
        expect(start).toBeGreaterThan(inside);
        expect(inside).toBeGreaterThan(0);
        expect(fieldPoints('menu', 'ai')).toBe(0);
    });

    it('gives more points to a match near the start', () => {
        expect(fieldPoints('ai tools for the cms', 'ai')).toBeGreaterThan(
            fieldPoints('tools for the cms with lots of words before ai', 'ai'),
        );
    });

    it('gives a bonus when the words of a phrase are next to each other', () => {
        expect(fieldPoints('embed google maps', 'google maps')).toBeGreaterThan(
            fieldPoints('google sitemaps and maps', 'google maps'),
        );
    });

    it('scores the best of several phrases and ignores fields with weight 0', () => {
        const texts = { Name: ['chatbot'], Secret: ['ai'] };
        expect(rowScore(texts, ['ai'], { Name: 10, Secret: 0 }, 1)).toBe(0);
        expect(rowScore(texts, ['ai', 'chatbot'], { Name: 10, Secret: 0 }, 1)).toBeGreaterThan(0);
    });
});

describe('keywordRanking', () => {
    it('is off by default: results keep the current sort order', async () => {
        const tfs = await search({ keywordRanking: false }, 'ai');
        expect(tfs.myRowsVisible).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    });

    it('puts the module called "ai" first and "main" / "email" last, without removing any', async () => {
        const tfs = await search({}, 'ai');
        expect(tfs.myRowsVisible[0]).toBe('r5');
        expect(tfs.myRowsVisible.slice(1, 3).sort()).toEqual(['r3', 'r4']);
        expect(tfs.myRowsVisible.slice(3).sort()).toEqual(['r1', 'r2']);
        expect(tfs.myTableHolder.classList.contains('tfs-ranked')).toBe(true);
    });

    it('ranks a tag match above a description match', async () => {
        const tfs = await search({}, 'ai');
        expect(tfs.myRowsVisible.indexOf('r3')).toBeLessThan(tfs.myRowsVisible.indexOf('r4'));
    });

    it('ranks "google maps" above "google sitemaps"', async () => {
        const tfs = await search({}, 'google maps');
        expect(tfs.myRowsVisible).toEqual(['r7', 'r6']);
    });

    it('ranks OR searches by their best phrase', async () => {
        const tfs = await search({}, 'chat, ai');
        expect(tfs.myRowsVisible.slice(0, 2).sort()).toEqual(['r3', 'r5']);
    });

    it('once dismissed, the same search stays unranked; a new search ranks again', async () => {
        const tfs = await search({}, 'ai');
        // what a click on a sort link does (the click itself is tested in HTML mode below)
        tfs._rankingDismissedFor = tfs._rankingKey();
        tfs._setRankedRows(null);
        tfs.runCurrentFilter();
        await flush(20);
        expect(tfs.myTableHolder.classList.contains('tfs-ranked')).toBe(false);
        expect(tfs.myRowsVisible).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);

        type(document.querySelector('input[name="QuickKeyword"]'), 'google maps');
        await flush(20);
        expect(tfs.myRowsVisible[0]).toBe('r7');
        expect(tfs.myTableHolder.classList.contains('tfs-ranked')).toBe(true);
    });

    it('stops ranking when the search is cleared', async () => {
        const tfs = await search({}, 'ai');
        type(document.querySelector('input[name="QuickKeyword"]'), '');
        await flush(20);
        expect(tfs.myTableHolder.classList.contains('tfs-ranked')).toBe(false);
        expect(tfs.myRowsVisible).toEqual(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7']);
    });
});

describe('keywordRanking in HTML mode', () => {
    const rows = [
        { name: 'Main', age: 20, country: 'NZ', tags: [] },
        { name: 'Blair', age: 25, country: 'NZ', tags: [] },
        { name: 'Aimee', age: 30, country: 'NZ', tags: [] },
        { name: 'Ai', age: 40, country: 'NZ', tags: [] },
    ];
    const names = () => visibleRows().map((tr) => tr.querySelector('[data-filter="Name"]').textContent);

    it('moves the table rows into ranked order, and back when the search is cleared', async () => {
        await mountHTML({ keywordRanking: true, keywordRankingWeights: { Name: 10 } }, rows);
        expect(names()).toEqual(['Main', 'Blair', 'Aimee', 'Ai']);
        type(document.querySelector('input[name="QuickKeyword"]'), 'ai');
        await flush(20);
        expect(names()).toEqual(['Ai', 'Aimee', 'Main', 'Blair']);
        type(document.querySelector('input[name="QuickKeyword"]'), '');
        await flush(20);
        expect(names()).toEqual(['Main', 'Blair', 'Aimee', 'Ai']);
    });

    it('a click on a sort link sorts the search results instead of ranking them', async () => {
        const tfs = await mountHTML({ keywordRanking: true, keywordRankingWeights: { Name: 10 } }, rows);
        type(document.querySelector('input[name="QuickKeyword"]'), 'ai');
        await flush(20);
        click(document.querySelector('[data-sort-field="Name"]'));
        await flush(20);
        expect(tfs.myTableHolder.classList.contains('tfs-ranked')).toBe(false);
        expect(names()).toEqual(['Ai', 'Aimee', 'Blair', 'Main']);
        click(document.querySelector('[data-sort-field="Name"]'));
        await flush(20);
        expect(names()).toEqual(['Main', 'Blair', 'Aimee', 'Ai']);
    });

    it('a "best match first"" button puts the ranked order back after sorting by a column', async () => {
        const tfs = await mountHTML({ keywordRanking: true, keywordRankingWeights: { Name: 10 } }, rows);
        type(document.querySelector('input[name="QuickKeyword"]'), 'ai');
        await flush(20);
        expect(tfs.myTableHolder.classList.contains('tfs-rank-dismissed')).toBe(false);
        click(document.querySelector('[data-sort-field="Name"]'));
        await flush(20);
        expect(tfs.myTableHolder.classList.contains('tfs-rank-dismissed')).toBe(true);
        // one next to every keyword field (header and filter form)
        const buttons = document.querySelectorAll('.tfs-rank-reset');
        expect(buttons.length).toBe(document.querySelectorAll('input[name="QuickKeyword"], input[name="Keyword"]').length);
        const button = buttons[buttons.length - 1];
        expect(button.hidden).toBe(false);
        expect(names()).toEqual(['Ai', 'Aimee', 'Blair', 'Main']);
        click(button);
        await flush(20);
        expect(tfs.myTableHolder.classList.contains('tfs-rank-dismissed')).toBe(false);
        expect(button.hidden).toBe(true);
        expect(tfs.myTableHolder.classList.contains('tfs-ranked')).toBe(true);
        expect(names()).toEqual(['Ai', 'Aimee', 'Main', 'Blair']);
    });

    it('does not add the button when ranking is off', async () => {
        await mountHTML({}, rows);
        expect(document.querySelector('.tfs-rank-reset')).toBeNull();
    });
});

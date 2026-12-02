// @vitest-environment node
/**
 * End-to-end: the classic <script> bundle + the inline TableFilterSortVars
 * snippet that Silverstripe outputs, in a fresh browser-like window.
 */
import { describe, it, expect } from 'vitest';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { exampleHolderHTML, exampleData } from './helpers.js';

async function bundle() {
    const result = await build({
        entryPoints: [`${process.cwd()}/src/auto.js`],
        bundle: true,
        format: 'iife',
        minify: true,
        write: false,
        target: 'es2020',
    });
    return result.outputFiles[0].text;
}

describe('dist bundle + TableFilterSortVars (Silverstripe style)', () => {
    it('auto-initialises from TableFilterSortVars, before and after DOM ready', async () => {
        const code = await bundle();
        const vars = JSON.stringify({
            mySelector: '.tfs-holder',
            rowRawData: exampleData,
            millisecondsBetweenActionsShort: 0,
            dataDictionary: { OriginalProducer: { Label: 'Original Producer' } },
        });
        const html = `<!DOCTYPE html><html><body>
            ${exampleHolderHTML}
            <script>${code}</script>
            <script>
                if (!Array.isArray(window.TableFilterSortVars)) { var TableFilterSortVars = []; }
                TableFilterSortVars.push(${vars});
            </script>
        </body></html>`;
        const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.com/products/' });
        const { window } = dom;
        window.scrollTo = () => {};

        await new Promise((resolve) => window.addEventListener('load', resolve));
        const entry = window.TableFilterSortVars[0];
        expect(entry.myObject).toBeDefined();
        await entry.myObject.ready;

        expect(typeof window.jQuery).toBe('undefined');
        expect(window.TableFilterSort.version).toBe('2.0.0');
        expect(entry.myObject.getVar('myRowsTotalCount')).toBe(Object.keys(exampleData).length);
        expect(window.document.querySelectorAll('table.tfs-table tbody tr')).toHaveLength(10);
        expect(window.location.hash.startsWith('#~(')).toBe(true);

        // a second table pushed after load is initialised straight away
        const second = window.document.createElement('div');
        second.innerHTML = exampleHolderHTML.replace('class="tfs-holder loading"', 'class="tfs-holder second loading"');
        window.document.body.append(second);
        window.TableFilterSortVars.push({ mySelector: '.second', rowRawData: exampleData, millisecondsBetweenActionsShort: 0 });
        const late = window.TableFilterSortVars[1].myObject;
        expect(late).toBeDefined();
        await late.ready;
        expect(second.querySelectorAll('tbody tr')).toHaveLength(10);
        // ids in the two filter forms never clash
        const ids = Array.from(window.document.querySelectorAll('.tfs-filter-form-inner [id]')).map((el) => el.id);
        expect(new Set(ids).size).toBe(ids.length);
        window.close();
    });
});

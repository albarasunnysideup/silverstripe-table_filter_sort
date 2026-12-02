/**
 * Proves the jQuery-free replacements are wire/format compatible with what
 * v1 used, so existing URLs, saved filters and row templates keep working.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { stringify, parse, tryParse } from '../src/lib/jsurl.js';
import { compileTemplate } from '../src/lib/template.js';
import { toFormParams } from '../src/lib/http.js';

const legacy = (file) => readFileSync(`${process.cwd()}/test/fixtures/legacy/${file}`, 'utf8');

function loadLegacyJSURL() {
    const exports = {};
    // eslint-disable-next-line no-new-func
    new Function('exports', legacy('jsurl.js'))(exports);
    return exports;
}

function loadLegacyDoT() {
    const module = { exports: {} };
    // eslint-disable-next-line no-new-func
    new Function('module', 'exports', legacy('doT.js'))(module, module.exports);
    return module.exports;
}

const states = [
    {},
    { pge: 3 },
    { cfi: { Colour: [{ vtm: 'red', ivl: 'Red' }] }, csr: { sdi: 'asc', sct: 'Price' } },
    { cfi: { Keyword: [{ vtm: 'hello world', ivl: 'Hello World' }], Price: [{ gt: 10.5, lt: 99 }] } },
    { cfi: { Tags: [{ vtm: 'new zealand spinach (nz)', ivl: 'New Zealand spinach (NZ)' }] } },
    { cfi: { 'your description': [{ vtm: 'ünïcödé $ & ~ ( ) \' "', ivl: '日本語' }] }, cfc: ['Colour'], cfx: {} },
    { mfv: ['tfs1', 'tfs22'], x: [true, false, null, 0, -1.5, ''] },
];

describe('JSURL', () => {
    const old = loadLegacyJSURL();

    it.each(states)('stringify matches v1 byte for byte (%#)', (state) => {
        expect(stringify(state)).toBe(old.stringify(state));
    });

    it.each(states)('parses what v1 wrote (%#)', (state) => {
        expect(parse(old.stringify(state))).toEqual(old.parse(old.stringify(state)));
    });

    it('handles %27 encoded quotes from browsers', () => {
        const s = stringify({ cfi: { A: [{ vtm: 'x' }] } }).replace(/'/g, '%27');
        expect(parse(s)).toEqual({ cfi: { A: [{ vtm: 'x' }] } });
    });

    it('tryParse returns the fallback for junk and ignores __proto__', () => {
        expect(tryParse('not jsurl', 'fallback')).toBe('fallback');
        const polluted = parse("~(__proto__~(polluted~true)~a~1)");
        expect(polluted).toEqual({ a: 1 });
        expect({}.polluted).toBeUndefined();
    });
});

describe('doT template compiler', () => {
    const doT = loadLegacyDoT();
    const exampleRow = readFileSync(`${process.cwd()}/test/fixtures/example-holder.html`, 'utf8').match(
        /<tr class="tfstr"[\s\S]*?<\/tr>/,
    )[0];
    const data = JSON.parse(readFileSync(`${process.cwd()}/test/fixtures/example-data.json`, 'utf8'));

    const templates = {
        example: exampleRow,
        conditionals: '{{? it.a }}A{{?? it.b }}B{{??}}C{{?}}',
        iterate: '<ul>{{~ it.list :item:i }}<li data-i="{{=i}}">{{=item}}</li>{{~}}</ul>',
        encode: '<b title="{{!it.t}}">{{!it.t}}</b>',
        evaluate: '{{ var n = it.list.length; }}n={{=n}}',
        quotes: "<a href='#' onclick=\"x('{{=it.a}}')\">\\ {{=it.a}}</a>",
        defines: '{{##def.greet:name:<i>hi {{=name}}</i>#}}{{#def.greet:it.a}}',
    };

    const inputs = [
        { a: 1, b: 0, t: '<script>"&\'/', list: ['x', 'y'] },
        { a: 0, b: 'b', t: 'a &amp; b', list: [] },
        { a: '', b: '', t: '', list: [1, 2, 3] },
    ];

    it.each(Object.keys(templates))('renders "%s" exactly like doT 1.1.1', (name) => {
        const mine = compileTemplate(templates[name]);
        const theirs = doT.template(templates[name]);
        inputs.forEach((input) => expect(mine(input)).toBe(theirs(input)));
    });

    it('renders the real example rows exactly like doT 1.1.1', () => {
        const mine = compileTemplate(exampleRow);
        const theirs = doT.template(exampleRow);
        Object.keys(data).forEach((RowID) => {
            const row = { RowID };
            Object.keys(data[RowID]).forEach((k) => {
                row[k] = Array.isArray(data[RowID][k]) ? data[RowID][k] : [data[RowID][k]];
            });
            expect(mine(row)).toBe(theirs(row));
        });
    });
});

describe('form encoding (jQuery.param compatible)', () => {
    it('matches jQuery 3 $.param output exactly', () => {
        const data = {
            cfi: {
                Colour: [
                    { vtm: 'red', ivl: 'Red' },
                    { vtm: 'blue & green', ivl: 'Blue & Green' },
                ],
                Price: [{ gt: 10, lt: 99.5 }],
            },
            cfc: [],
            cfx: {},
            csr: { sdi: 'desc', sct: 'Price' },
            pge: 2,
            mfv: ['tfs1', 'tfs7'],
            ParentPageID: 'Test Filter',
            n: null,
            u: undefined,
            nested: [[1, 2], [3]],
        };
        // generated with jQuery 3.7 $.param(data)
        const expected =
            'cfi%5BColour%5D%5B0%5D%5Bvtm%5D=red&cfi%5BColour%5D%5B0%5D%5Bivl%5D=Red&cfi%5BColour%5D%5B1%5D%5Bvtm%5D=blue%20%26%20green' +
            '&cfi%5BColour%5D%5B1%5D%5Bivl%5D=Blue%20%26%20Green&cfi%5BPrice%5D%5B0%5D%5Bgt%5D=10&cfi%5BPrice%5D%5B0%5D%5Blt%5D=99.5' +
            '&csr%5Bsdi%5D=desc&csr%5Bsct%5D=Price&pge=2&mfv%5B%5D=tfs1&mfv%5B%5D=tfs7&ParentPageID=Test%20Filter&n=&u=' +
            '&nested%5B0%5D%5B%5D=1&nested%5B0%5D%5B%5D=2&nested%5B1%5D%5B%5D=3';
        expect(toFormParams(data)).toBe(expected);
    });
});

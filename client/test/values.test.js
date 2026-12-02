import { describe, it, expect } from 'vitest';
import {
    isEmptyValue,
    findDataTypeOfValue,
    validateValue,
    parseDate,
    toNumber,
    joinRecursively,
    compareStrings,
    compareDates,
} from '../src/lib/values.js';
import { htmlToText, escapeHtml } from '../src/lib/dom.js';
import { highlight } from '../src/lib/autocomplete.js';

describe('values', () => {
    it('isEmptyValue keeps v1 semantics', () => {
        [undefined, null, '', false, 0, '0', [], {}].forEach((v) => expect(isEmptyValue(v)).toBe(true));
        ['a', 1, true, [0], { a: 1 }].forEach((v) => expect(isEmptyValue(v)).toBe(false));
    });

    it('findDataTypeOfValue', () => {
        expect(findDataTypeOfValue('12.5')).toBe('number');
        expect(findDataTypeOfValue(3)).toBe('number');
        expect(findDataTypeOfValue('red')).toBe('string');
        expect(findDataTypeOfValue(true)).toBe('boolean');
        expect(findDataTypeOfValue({ a: 1 })).toBe('object');
        expect(findDataTypeOfValue([1])).toBe('array');
        expect(findDataTypeOfValue('')).toBe('');
    });

    it('validateValue coerces without mutating arrays', () => {
        expect(validateValue('$1,234.50', 'number')).toBe(1234.5);
        expect(validateValue('-3', 'number')).toBe(-3);
        expect(validateValue('', 'number')).toBe(0);
        expect(validateValue(' red ', 'string')).toBe('red');
        expect(validateValue(42, 'string')).toBe('42');
        expect(validateValue('31/12/2020', 'date')).toBe('31/12/2020');
        expect(validateValue('31/02/2020', 'date')).toBe('');
        const input = ['1', '2'];
        expect(validateValue(input, 'number')).toEqual([1, 2]);
        expect(input).toEqual(['1', '2']);
    });

    it('parses dates in dd/mm/yyyy and ISO', () => {
        expect(parseDate('01/02/2021')).toBe(new Date(2021, 1, 1).getTime());
        expect(parseDate('2021-02-01')).toBe(new Date(2021, 1, 1).getTime());
        expect(parseDate('nope')).toBeNull();
        expect(compareDates('01/01/2020', '02/01/2019')).toBeGreaterThan(0);
    });

    it('misc helpers', () => {
        expect(toNumber('abc')).toBe(0);
        expect(joinRecursively(['a', { b: 'c', d: [1, 2] }], ' ')).toBe('a c 1 2');
        expect(compareStrings('item 2', 'item 10')).toBeLessThan(0);
        expect(compareStrings('Apple', 'apple')).toBe(0);
    });
});

describe('html helpers', () => {
    it('htmlToText decodes without executing anything', () => {
        let fired = false;
        window.__tfsFired = () => {
            fired = true;
        };
        expect(htmlToText('<img src=x onerror="__tfsFired()">Red &amp; Blue')).toBe('Red & Blue');
        expect(htmlToText('  plain  ')).toBe('plain');
        return new Promise((resolve) =>
            setTimeout(() => {
                expect(fired).toBe(false);
                resolve();
            }, 20),
        );
    });

    it('escapeHtml', () => {
        expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    });

    it('autocomplete highlight escapes and marks', () => {
        expect(highlight('<b>Dill</b> dill', 'dill')).toBe('&lt;b&gt;<mark>Dill</mark>&lt;/b&gt; <mark>dill</mark>');
    });
});

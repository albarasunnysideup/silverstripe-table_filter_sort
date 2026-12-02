/**
 * JSURL - compact, URL friendly JSON (https://github.com/Sage/jsurl).
 * Byte-for-byte compatible with the jsurl.js shipped with v1, so all
 * existing bookmarked / shared links keep working.
 *
 * Copyright (c) 2011 Bruno Jouhier <bruno.jouhier@sage.com> - MIT licence.
 * Modernised as an ES module; also refuses `__proto__` keys when parsing.
 */

function encode(s) {
    return !/[^\w\-.]/.test(s)
        ? s
        : s.replace(/[^\w\-.]/g, (ch) => {
              if (ch === '$') return '!';
              const code = ch.charCodeAt(0);
              return code < 0x100
                  ? `*${`00${code.toString(16)}`.slice(-2)}`
                  : `**${`0000${code.toString(16)}`.slice(-4)}`;
          });
}

export function stringify(v) {
    switch (typeof v) {
        case 'number':
            return Number.isFinite(v) ? `~${v}` : '~null';
        case 'boolean':
            return `~${v}`;
        case 'string':
            return `~'${encode(v)}`;
        case 'object': {
            if (!v) return '~null';
            const parts = [];
            if (Array.isArray(v)) {
                for (let i = 0; i < v.length; i++) {
                    parts[i] = stringify(v[i]) || '~null';
                }
                return `~(${parts.join('') || '~'})`;
            }
            Object.keys(v).forEach((key) => {
                const val = stringify(v[key]);
                if (val) parts.push(encode(key) + val); // skip undefined & functions
            });
            return `~(${parts.join('~')})`;
        }
        default:
            return undefined;
    }
}

const RESERVED = { true: true, false: false, null: null };

export function parse(input) {
    if (!input) return input;
    const s = input.replace(/%(25)*27/g, "'");
    const len = s.length;
    let i = 0;

    const eat = (expected) => {
        if (s.charAt(i) !== expected) {
            throw new Error(`bad JSURL syntax: expected ${expected}, got ${s.charAt(i)}`);
        }
        i++;
    };

    const decode = () => {
        let beg = i;
        let r = '';
        let ch;
        while (i < len && (ch = s.charAt(i)) !== '~' && ch !== ')') {
            if (ch === '*') {
                if (beg < i) r += s.substring(beg, i);
                if (s.charAt(i + 1) === '*') {
                    r += String.fromCharCode(parseInt(s.substring(i + 2, i + 6), 16));
                    beg = i += 6;
                } else {
                    r += String.fromCharCode(parseInt(s.substring(i + 1, i + 3), 16));
                    beg = i += 3;
                }
            } else if (ch === '!') {
                if (beg < i) r += s.substring(beg, i);
                r += '$';
                beg = ++i;
            } else {
                i++;
            }
        }
        return r + s.substring(beg, i);
    };

    const parseOne = () => {
        let result;
        eat('~');
        const ch = s.charAt(i);
        if (ch === '(') {
            i++;
            if (s.charAt(i) === '~') {
                result = [];
                if (s.charAt(i + 1) === ')') {
                    i++;
                } else {
                    do {
                        result.push(parseOne());
                    } while (s.charAt(i) === '~');
                }
            } else {
                result = {};
                if (s.charAt(i) !== ')') {
                    do {
                        const key = decode();
                        const value = parseOne();
                        if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
                            result[key] = value;
                        }
                    } while (s.charAt(i) === '~' && ++i);
                }
            }
            eat(')');
        } else if (ch === "'") {
            i++;
            result = decode();
        } else {
            const beg = i++;
            while (i < len && /[^)~]/.test(s.charAt(i))) i++;
            const sub = s.substring(beg, i);
            if (/[\d-]/.test(ch)) {
                result = parseFloat(sub);
            } else {
                if (!Object.prototype.hasOwnProperty.call(RESERVED, sub)) {
                    throw new Error(`bad value keyword: ${sub}`);
                }
                result = RESERVED[sub];
            }
        }
        return result;
    };

    return parseOne();
}

export function tryParse(s, fallback) {
    try {
        return parse(s);
    } catch {
        return fallback;
    }
}

export default { stringify, parse, tryParse };

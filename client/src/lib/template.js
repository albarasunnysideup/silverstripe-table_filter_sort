/**
 * A drop-in, dependency-free port of the doT.js 1.1.1 template compiler
 * (https://github.com/olado/doT - (c) 2011-2014 Laura Doktorova, MIT licence).
 *
 * Supports exactly the same syntax as the doT build that shipped with v1,
 * so existing Silverstripe row templates keep working unchanged:
 *
 *   {{= it.Field }}          interpolate
 *   {{! it.Field }}          interpolate + HTML encode
 *   {{? cond }} {{?? cond }} {{??}} {{?}}     if / else if / else / end
 *   {{~ it.List :item:index }} ... {{~}}     iterate
 *   {{ code }}               evaluate
 *   {{## def.x:... #}} / {{#def.x}}          compile-time defines
 *
 * Note: like doT, templates are compiled with `new Function`, so a strict
 * Content-Security-Policy needs 'unsafe-eval' when you use JSON mode.
 * You can swap in any other engine via the `templateCompiler` option.
 */

const settings = {
    evaluate: /\{\{([\s\S]+?(\}?)+)\}\}/g,
    interpolate: /\{\{=([\s\S]+?)\}\}/g,
    encode: /\{\{!([\s\S]+?)\}\}/g,
    use: /\{\{#([\s\S]+?)\}\}/g,
    useParams: /(^|[^\w$])def(?:\.|\[['"])([\w$.]+)(?:['"]\])?\s*:\s*([\w$.]+|"[^"]+"|'[^']+'|\{[^}]+\})/g,
    define: /\{\{##\s*([\w.$]+)\s*(:|=)([\s\S]+?)#\}\}/g,
    defineParams: /^\s*([\w$]+):([\s\S]+)/,
    conditional: /\{\{\?(\?)?\s*([\s\S]*?)\s*\}\}/g,
    iterate: /\{\{~\s*(?:\}\}|([\s\S]+?)\s*:\s*([\w$]+)\s*(?::\s*([\w$]+))?\s*\}\})/g,
    varname: 'it',
};

const ENCODE_RULES = { '&': '&#38;', '<': '&#60;', '>': '&#62;', '"': '&#34;', "'": '&#39;', '/': '&#47;' };
const MATCH_HTML = /&(?!#?\w+;)|<|>|"|'|\//g;

/** doT's HTML encoder (leaves already-encoded entities alone). */
export const encodeHTML = (code) => (code ? code.toString().replace(MATCH_HTML, (m) => ENCODE_RULES[m] || m) : '');

const unescape = (code) => code.replace(/\\('|\\)/g, '$1').replace(/[\r\t\n]/g, ' ');

function resolveDefs(block, def) {
    return String(block)
        .replace(settings.define, (m, code, assign, value) => {
            let name = code;
            if (name.indexOf('def.') === 0) name = name.substring(4);
            if (!(name in def)) {
                if (assign === ':') {
                    value.replace(settings.defineParams, (mm, param, v) => {
                        def[name] = { arg: param, text: v };
                    });
                    if (!(name in def)) def[name] = value;
                } else {
                    // eslint-disable-next-line no-new-func
                    new Function('def', `def['${name}']=${value}`)(def);
                }
            }
            return '';
        })
        .replace(settings.use, (m, code) => {
            const expanded = code.replace(settings.useParams, (mm, s, d, param) => {
                if (def[d] && def[d].arg && param) {
                    const rw = `${d}:${param}`.replace(/'|\\/g, '_');
                    def.__exp = def.__exp || {};
                    def.__exp[rw] = def[d].text.replace(
                        new RegExp(`(^|[^\\w$])${def[d].arg}([^\\w$])`, 'g'),
                        `$1${param}$2`,
                    );
                    return `${s}def.__exp['${rw}']`;
                }
                return mm;
            });
            // eslint-disable-next-line no-new-func
            const v = new Function('def', `return ${expanded}`)(def);
            return v ? resolveDefs(v, def) : v;
        });
}

/**
 * Compile a doT template string into a render function `(it) => string`.
 * @param {string} template
 * @param {object} [def]
 * @returns {(it: object) => string}
 */
export function compileTemplate(template, def) {
    let sid = 0;
    const str = resolveDefs(template, def || {});
    const body = `var out='${str
        .replace(/(^|\r|\n)\t* +| +\t*(\r|\n|$)/g, ' ')
        .replace(/\r|\n|\t|\/\*[\s\S]*?\*\//g, '')
        .replace(/'|\\/g, '\\$&')
        .replace(settings.interpolate, (m, code) => `'+(${unescape(code)})+'`)
        .replace(settings.encode, (m, code) => `'+encodeHTML(${unescape(code)})+'`)
        .replace(settings.conditional, (m, elsecase, code) => {
            if (elsecase) return code ? `';}else if(${unescape(code)}){out+='` : "';}else{out+='";
            return code ? `';if(${unescape(code)}){out+='` : "';}out+='";
        })
        .replace(settings.iterate, (m, iterate, vname, iname) => {
            if (!iterate) return "';} } out+='";
            sid += 1;
            const indv = iname || `i${sid}`;
            return (
                `';var arr${sid}=${unescape(iterate)};if(arr${sid}){var ${vname},${indv}=-1,l${sid}=arr${sid}.length-1;` +
                `while(${indv}<l${sid}){${vname}=arr${sid}[${indv}+=1];out+='`
            );
        })
        .replace(settings.evaluate, (m, code) => `';${unescape(code)}out+='`)}';return out;`
        .replace(/\n/g, '\\n')
        .replace(/\t/g, '\\t')
        .replace(/\r/g, '\\r')
        .replace(/(\s|;|\}|^|\{)out\+='';/g, '$1')
        .replace(/\+''/g, '');

    // eslint-disable-next-line no-new-func
    const fn = new Function(settings.varname, 'encodeHTML', body);
    return (it) => fn(it, encodeHTML);
}

export default compileTemplate;

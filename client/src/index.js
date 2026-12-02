/**
 * table-filter-sort - public entry point (ES module, no side effects).
 *
 *   import { TableFilterSort, init } from 'table-filter-sort';
 *   import 'table-filter-sort/css';          // core styles
 *   import 'table-filter-sort/theme.css';    // optional default look
 *
 *   const [table] = init('.tfs-holder', { visibleRowCount: 25 });
 *   await table.ready;
 */
import { TableFilterSort } from './TableFilterSort.js';
import { createDefaults } from './defaults.js';
import { compileTemplate } from './lib/template.js';

export { TableFilterSort, createDefaults, compileTemplate };
export { default as JSURL } from './lib/jsurl.js';

export const version = '2.0.0';

/**
 * Initialise every element matching `target`.
 * @param {string|Element|Iterable<Element>} target
 * @param {object} [options]
 * @returns {TableFilterSort[]}
 */
export function init(target, options = {}) {
    let elements;
    if (typeof target === 'string') {
        elements = Array.from(document.querySelectorAll(target));
    } else if (target instanceof Element) {
        elements = [target];
    } else {
        elements = Array.from(target || []);
    }
    return elements.map((el) => new TableFilterSort(el, options));
}

/**
 * v1 compatible bootstrapping: initialises every entry of
 * `window.TableFilterSortVars` (an array of option objects with a
 * `mySelector`) once the DOM is ready, and any entry pushed later.
 * Each entry gets `.myObject` (first instance) and `.myObjects` (all).
 *
 * @param {string} [globalName='TableFilterSortVars']
 */
export function autoInit(globalName = 'TableFilterSortVars') {
    if (typeof window === 'undefined') return;

    const initEntry = (vars) => {
        if (!vars || typeof vars !== 'object' || vars.myObject) return;
        try {
            const instances = init(vars.mySelector || '.tfs-holder', vars);
            vars.myObjects = instances;
            vars.myObject = instances[0];
        } catch (error) {
            console.error(error);
        }
    };

    const run = () => {
        let list = window[globalName];
        if (!Array.isArray(list)) {
            list = [];
            window[globalName] = list;
        }
        list.forEach(initEntry);
        if (!list.tfsPatched) {
            const originalPush = list.push;
            Object.defineProperty(list, 'tfsPatched', { value: true });
            list.push = function push(...items) {
                const result = originalPush.apply(this, items);
                items.forEach(initEntry);
                return result;
            };
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run, { once: true });
    } else {
        run();
    }
}

TableFilterSort.init = init;
TableFilterSort.autoInit = autoInit;
TableFilterSort.createDefaults = createDefaults;
TableFilterSort.compileTemplate = compileTemplate;
TableFilterSort.version = version;

export default TableFilterSort;

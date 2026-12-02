/**
 * Side-effect entry: exposes `window.TableFilterSort` and initialises every
 * entry in `window.TableFilterSortVars` (exactly how v1 bootstrapped).
 *
 * This is what dist/table-filter-sort.min.js is built from, so a plain
 * <script src=".../table-filter-sort.min.js"></script> just works.
 */
import TableFilterSort, { autoInit } from './index.js';

if (typeof window !== 'undefined') {
    window.TableFilterSort = TableFilterSort;
    autoInit();
}

export * from './index.js';
export default TableFilterSort;

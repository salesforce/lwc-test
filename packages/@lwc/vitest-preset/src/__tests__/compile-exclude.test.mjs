/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

/*
 * node:test in .mjs so Jest and the publish glob skip it; run: node --test <this file>.
 */

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { compileExcludeFor, compileInlineFor } from '../compile-exclude.js';

const require = createRequire(import.meta.url);
// The filter the preset's plugins apply `exclude` with.
const { createFilter } = createRequire(require.resolve('@lwc/rollup-plugin'))(
    '@rollup/pluginutils'
);

const root = '/r/pkg';
const lists = {
    'not set': undefined,
    "Core's list": [
        'node_modules/(?!.aspect_rules_js|lightning-components-stubs|@luvio/|@conduit-client/|@lwc/state|@salesforce/lds-luvio-)',
    ],
    '<rootDir>/vendor/': ['<rootDir>/vendor/'],
    empty: [],
};

// [list, file under root, whether Jest compiles it]: Jest 30 gives these answers for the same paths.
const cases = [
    ['not set', 'modules/x/cmp/cmp.js', true],
    ['not set', 'modules/x/cmp/cmp.html', true],
    ['not set', 'data.json', false],
    ['not set', 'node_modules/lightning-components-stubs/modules/a/a.js', false],
    ['not set', '.pnp.js', false],
    ["Core's list", 'modules/x/cmp/cmp.js', true],
    ["Core's list", 'node_modules/lightning-components-stubs/modules/a/a.js', true],
    ["Core's list", 'node_modules/lightning-components-stubs/modules/a/a.html', true],
    ["Core's list", 'node_modules/@lwc/state/dist/index.js', true],
    ["Core's list", 'node_modules/@lwc/state/dist/index.cjs', false],
    [
        "Core's list",
        'node_modules/.aspect_rules_js/lightning-components-stubs@1.0.36/node_modules/lightning-components-stubs/modules/a/a.js',
        true,
    ],
    [
        "Core's list",
        'node_modules/.aspect_rules_js/lodash@4.17.21/node_modules/lodash/index.js',
        false,
    ],
    ["Core's list", 'node_modules/lodash/index.js', false],
    ["Core's list", '.pnp.js', true],
    ['<rootDir>/vendor/', 'vendor/v.js', false],
    ['<rootDir>/vendor/', 'node_modules/lodash/index.js', true],
    ['empty', 'node_modules/lodash/index.js', true],
    ['empty', 'data.json', false],
];

describe('compileExcludeFor', () => {
    for (const [list, file, compiled] of cases) {
        test(`${list}: ${file} -> ${compiled ? 'compiled' : 'skipped'}`, () => {
            const filter = createFilter(undefined, compileExcludeFor(lists[list], root));
            assert.equal(filter(`${root}/${file}`), compiled);
        });
    }
});

describe('compileInlineFor', () => {
    test('not set: inlines nothing', () => {
        assert.deepEqual(compileInlineFor(undefined, root), []);
    });

    // Inlined means Vitest runs the file through the plugins instead of handing it to Node.
    for (const [list, file, compiled] of cases.filter(([list]) => lists[list])) {
        test(`${list}: ${file} -> ${compiled ? 'inlined' : 'not inlined'}`, () => {
            const inline = compileInlineFor(lists[list], root);
            assert.equal(
                inline.some((pattern) => pattern.test(`${root}/${file}`)),
                compiled
            );
        });
    }
});

describe('<rootDir> on Windows', () => {
    // The config's folder as Node writes it on Windows; Vite still writes ids there with `/`.
    const rootDir = fileURLToPath('file:///C:/proj/', { windows: true });
    const patterns = ['<rootDir>/node_modules/(?!stubs/)'];
    const stubs = 'C:/proj/node_modules/stubs/a.js';
    const other = 'C:/proj/node_modules/other/a.js';

    test('compiles the allowlisted package only', () => {
        assert.equal(rootDir, 'C:\\proj\\');
        const filter = createFilter(undefined, compileExcludeFor(patterns, rootDir));
        assert.equal(filter(stubs), true);
        assert.equal(filter(other), false);
    });

    test('inlines the allowlisted package only', () => {
        const [inline] = compileInlineFor(patterns, rootDir);
        assert.equal(inline.test(stubs), true);
        assert.equal(inline.test(other), false);
    });
});

/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

/*
 * node:test in .mjs so Jest and the publish glob skip it; run: node --test <this file>.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { lwcVitestConfig } from '../index.js';

describe('lwcVitestConfig per-file isolation', () => {
    test('pins forks + isolate by default', () => {
        const { test: config } = lwcVitestConfig(import.meta.url);
        assert.equal(config.pool, 'forks');
        assert.equal(config.isolate, true);
    });

    test('pins forks + isolate with nativeShadow', () => {
        const { test: config } = lwcVitestConfig(import.meta.url, { nativeShadow: true });
        assert.equal(config.pool, 'forks');
        assert.equal(config.isolate, true);
    });

    test('runs setup files in list order', () => {
        const { test: config } = lwcVitestConfig(import.meta.url);
        assert.equal(config.sequence.setupFiles, 'list');
    });
});

describe('lwcVitestConfig snapshot serializer', () => {
    for (const nativeShadow of [false, true]) {
        test(`registers @lwc/jest-serializer by absolute path (nativeShadow: ${nativeShadow})`, () => {
            // TODO: if Jest is deprecated, update this test for the @lwc/jest-serializer replacement.
            // A bare name would be resolved from the user's root, not the preset's dependency.
            const { snapshotSerializers } = lwcVitestConfig(import.meta.url, { nativeShadow }).test;
            assert.equal(snapshotSerializers.length, 1);
            assert.ok(path.isAbsolute(snapshotSerializers[0]));
            assert.match(snapshotSerializers[0], /jest-serializer[\\/]src[\\/]index\.js$/);
        });
    }
});

describe('lwcVitestConfig moduleNameMapper', () => {
    test('runs the mapper before the @salesforce/* mocks', () => {
        // Otherwise the mocks claim a mapped @salesforce/* specifier first.
        const names = lwcVitestConfig(import.meta.url).plugins.map(({ name }) => name);
        const mapper = names.indexOf('lwc-module-name-mapper');
        assert.notEqual(mapper, -1);
        assert.ok(mapper < names.indexOf('@lwc/vitest-plugin:salesforce-scoped-imports'));
    });
});

describe('lwcVitestConfig import-shape check', () => {
    test('runs the import-shape check after both LWC compilers', () => {
        // It must see compiled JavaScript, not source the compilers haven't transformed yet.
        const plugins = lwcVitestConfig(import.meta.url).plugins;
        const names = plugins.map(({ name }) => name);
        const check = names.indexOf('@lwc/vitest-plugin:salesforce-import-shape');
        const compilers = names.filter((name) => name === 'rollup-plugin-lwc-compiler');
        assert.equal(compilers.length, 2);
        assert.ok(check > names.lastIndexOf('rollup-plugin-lwc-compiler'));
        // A later `enforce` would move it out of the list order checked above.
        assert.equal(plugins[check].enforce, undefined);
    });
});

describe('lwcVitestConfig transformIgnorePatterns', () => {
    const allowlist = { transformIgnorePatterns: ['/node_modules/(?!stubs/)'] };
    const file = (name) =>
        fileURLToPath(new URL(`node_modules/stubs/modules/x/a/${name}`, import.meta.url));
    const plugins = (options, name) =>
        lwcVitestConfig(import.meta.url, options).plugins.filter((plugin) => plugin.name === name);

    test('compiles components in allowlisted packages only', () => {
        const source = `import { LightningElement } from 'lwc';
export default class A extends LightningElement {}`;
        const compiles = (options) =>
            plugins(options, 'rollup-plugin-lwc-compiler').some((plugin) =>
                plugin.transform.call({ warn() {} }, source, file('a.js'))
            );
        assert.equal(compiles(), false);
        assert.equal(compiles(allowlist), true);
    });

    test('strips TypeScript in allowlisted packages only', () => {
        const strip = (options) =>
            plugins(options, 'lwc-vitest:typescript')[0].transform(
                'export const a: number = 1;',
                file('a.ts')
            );
        assert.equal(strip(), null);
        assert.match(strip(allowlist).code, /export const a = 1;/);
    });

    test('inlines allowlisted packages, so Node never loads them uncompiled', () => {
        const inline = (options) =>
            lwcVitestConfig(import.meta.url, options).test.server.deps.inline;
        assert.deepEqual(inline(), []);
        const [pattern] = inline(allowlist);
        assert.ok(pattern.test(file('a.js')));
        assert.ok(!pattern.test(file('a.js').replace('/stubs/', '/other/')));
    });
});

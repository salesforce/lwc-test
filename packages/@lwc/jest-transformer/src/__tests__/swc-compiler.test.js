/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
const { SourceMap } = require('module');

// The LWC compiler (the first pass) is the same for both compilers; these tests are about the second pass.
jest.mock('@lwc/compiler/dist/index.cjs', () => ({
    // Babel with no plugins: the same kind of source map as the LWC compiler, which runs on Babel
    transformSync: (code, filename) => {
        const result = require('@babel/core').transformSync(code, {
            filename,
            babelrc: false,
            configFile: false,
            sourceMaps: true,
        });
        return { code: result.code, map: result.map, warnings: [] };
    },
}));
jest.mock('@lwc/template-compiler/dist/index.cjs', () => ({}));

const transformer = require('../index');

const COMPILERS = ['babel', 'swc'];

function compile(source, name, compiler) {
    const filePath = `/repo/modules/x/${name}/${name}.js`;
    return transformer.process(source, filePath, { transformerConfig: { compiler } });
}

// A small CommonJS loader, like Jest's: `jest.mock()` factories, and a cache that makes cycles work.
function loader(modules, compiler) {
    const factories = {};
    const cache = {};
    const fakeJest = {
        mock(name, factory) {
            factories[name] = factory;
        },
    };
    function requireModule(name) {
        if (name === '@jest/globals') {
            return { jest: fakeJest };
        }
        if (!cache[name]) {
            cache[name] = { exports: {} };
            if (factories[name]) {
                cache[name].exports = factories[name]();
            } else {
                const { code } = compile(modules[name], name.split('/')[1], compiler);
                const run = new Function('module', 'exports', 'require', 'jest', code);
                run(cache[name], cache[name].exports, requireModule, fakeJest);
            }
        }
        return cache[name].exports;
    }
    return requireModule;
}

describe.each(COMPILERS)('compiler: %s', (compiler) => {
    it('lets a test reassign and spy on an export', () => {
        const module = loader(
            { 'x/a': 'export const value = 1;\nexport function greet() { return "hello"; }' },
            compiler
        )('x/a');

        module.value = 2;
        jest.spyOn(module, 'greet').mockReturnValue('mocked');

        expect({ value: module.value, greeting: module.greet() }).toEqual({
            value: 2,
            greeting: 'mocked',
        });
    });

    it('keeps a module that starts with a comment strict', () => {
        const module = loader(
            {
                'x/strict':
                    '/* header */\nexport function assignToFrozen() { Object.freeze({ a: 1 }).a = 2; }',
            },
            compiler
        )('x/strict');

        expect(() => module.assignToFrozen()).toThrow(TypeError);
    });

    it('reads an export as undefined before its declaration runs, in an import cycle', () => {
        const modules = {
            'x/a': "import { b } from 'x/b';\nexport const a = 'a';\nexport const bSeenByA = b;",
            'x/b': "import { a } from 'x/a';\nexport const aSeenByB = a;\nexport const b = 'b';",
        };

        const requireModule = loader(modules, compiler);
        const a = requireModule('x/a');

        expect({ a: a.a, bSeenByA: a.bSeenByA }).toEqual({ a: 'a', bSeenByA: 'b' });
        expect(requireModule('x/b').aSeenByB).toBeUndefined();
    });

    it('keeps an export live when the module assigns to its binding', () => {
        const module = loader(
            {
                'x/live': [
                    'export let count = 0;',
                    'export function increment() { count++; }',
                    'export function next() { return 1; }',
                    'export function replaceNext() { next = () => 2; }',
                ].join('\n'),
            },
            compiler
        )('x/live');

        const before = { count: module.count, next: module.next() };
        module.increment();
        module.replaceNext();

        expect({ before, after: { count: module.count, next: module.next() } }).toEqual({
            before: { count: 0, next: 1 },
            after: { count: 1, next: 2 },
        });
    });

    it('lets a test reassign and spy on an export after reading it', () => {
        const module = loader(
            { 'x/a': 'export const value = 1;\nexport function greet() { return "hello"; }' },
            compiler
        )('x/a');
        const before = { value: module.value, greeting: module.greet() };

        module.value = 2;
        jest.spyOn(module, 'greet').mockReturnValue('mocked');

        expect({ before, after: { value: module.value, greeting: module.greet() } }).toEqual({
            before: { value: 1, greeting: 'hello' },
            after: { value: 2, greeting: 'mocked' },
        });
    });

    it('hoists jest.mock() when the test imports jest from @jest/globals', () => {
        const modules = {
            'x/dep': "export const value = 'real';",
            'x/test': [
                "import { jest, expect } from '@jest/globals';",
                "import { value } from 'x/dep';",
                "jest.mock('x/dep', () => ({ value: 'mocked' }));",
                'export { value, expect };',
            ].join('\n'),
        };

        expect(loader(modules, compiler)('x/test').value).toBe('mocked');
    });

    it('reads import.meta members written with spaces', () => {
        const previous = process.env.SSR;
        process.env.SSR = 'true';
        try {
            const module = loader(
                {
                    'x/meta':
                        'export const ssr = import.meta.env . SSR;\nexport const url = import.meta .url;',
                },
                compiler
            )('x/meta');
            expect({ ssr: module.ssr, url: module.url }).toEqual({ ssr: true, url: process.url });
        } finally {
            process.env.SSR = previous;
        }
    });

    it('names the file in the error for an invalid scoped import', () => {
        expect(() =>
            compile("import { label } from '@salesforce/label/c.foo';", 'bad', compiler)
        ).toThrow('/repo/modules/x/bad/bad.js: Invalid import from @salesforce/label/c.foo');
    });

    it('lets a jest.mock() factory use a pure const declared below it', () => {
        const modules = {
            'x/test': [
                "import { value } from 'x/dep';",
                "jest.mock('x/dep', () => ({ value: VALUE }));",
                "const VALUE = 'mocked';",
                'export { value };',
            ].join('\n'),
        };

        expect(loader(modules, compiler)('x/test').value).toBe('mocked');
    });

    it.each([
        ['true', true],
        ['false', false],
    ])(
        'reads import.meta.env.SSR=%s as a boolean, and import.meta.url from process',
        (env, ssr) => {
            const previous = process.env.SSR;
            process.env.SSR = env;
            try {
                const module = loader(
                    {
                        'x/meta':
                            'export const ssr = import.meta.env.SSR;\nexport const url = import.meta.url;',
                    },
                    compiler
                )('x/meta');
                expect({ ssr: module.ssr, url: module.url }).toEqual({ ssr, url: process.url });
            } finally {
                process.env.SSR = previous;
            }
        }
    );
});

describe('compiler: swc', () => {
    it('keeps the source map lines of a const that it moves above jest.mock()', () => {
        const source = [
            "import { value } from 'x/dep';",
            "jest.mock('x/dep', () => ({ value: VALUE }));",
            "const VALUE = 'mocked';",
            'export const after = value;',
        ].join('\n');
        const { code, map } = compile(source, 'test', 'swc');
        const lines = code.split('\n');
        const originalLine = (text) => {
            const line = lines.findIndex((l) => l.includes(text));
            return new SourceMap(map).findEntry(line, lines[line].indexOf(text)).originalLine;
        };

        expect([originalLine('const VALUE'), originalLine('const after')]).toEqual([2, 3]);
    });
});

describe('coverage', () => {
    // The copies that Jest itself uses to instrument and to map coverage back to the source
    const fromJest = (name, jestPackage) =>
        require(require.resolve(name, { paths: [require.resolve(jestPackage)] }));
    const babelPluginIstanbul = fromJest('babel-plugin-istanbul', '@jest/transform');
    const { createCoverageMap } = fromJest('istanbul-lib-coverage', '@jest/reporters');
    const { createSourceMapStore } = fromJest('istanbul-lib-source-maps', '@jest/reporters');
    const babel = require('@babel/core');

    async function coverageTotals(source, compiler) {
        const filePath = `/repo/modules/x/${compiler}Cov/${compiler}Cov.js`;
        const { code, map } = compile(source, `${compiler}Cov`, compiler);
        const instrumented = babel.transform(code, {
            babelrc: false,
            configFile: false,
            filename: filePath,
            plugins: [[babelPluginIstanbul, { cwd: '/', exclude: [], inputSourceMap: map }]],
        }).code;
        const module = { exports: {} };
        const requireModule = (name) => {
            if (name === 'x/helper') {
                return { helper: () => 'helped' };
            }
            throw new Error(`Cannot find module '${name}'`);
        };
        new Function('module', 'exports', 'require', 'jest', instrumented)(
            module,
            module.exports,
            requireModule,
            { fn: () => () => {} }
        );
        module.exports.greet('Ada');
        const coverage = await createSourceMapStore().transformCoverage(
            createCoverageMap({ [filePath]: global.__coverage__[filePath] })
        );
        const { statements, branches, functions } = coverage.fileCoverageFor(filePath).toSummary();
        const count = ({ total, covered }) => ({ total, covered });
        return {
            statements: count(statements),
            branches: count(branches),
            functions: count(functions),
        };
    }

    // Babel also counts some of its own generated code, such as `_interopRequireDefault` and the
    // `refreshApex` fallback, so only the uncovered statements and branches can match exactly.
    it('counts only the code in the source file, and the same uncovered code as Babel', async () => {
        const source = [
            '/*',
            ' * A header comment, as most files have',
            ' */',
            "import label from '@salesforce/label/c.greeting';",
            "import { helper } from 'x/helper';",
            'export function greet(name) {',
            '    return name ? helper(label) + name : label;',
            '}',
            "import { refreshApex } from '@salesforce/apex';",
            'export { label, refreshApex };',
        ].join('\n');

        const swc = await coverageTotals(source, 'swc');
        const babel = await coverageTotals(source, 'babel');
        const uncovered = ({ total, covered }) => total - covered;

        expect(swc).toEqual({
            statements: { total: 2, covered: 2 },
            branches: { total: 2, covered: 1 },
            functions: { total: 1, covered: 1 },
        });
        expect([uncovered(babel.statements), uncovered(babel.branches)]).toEqual([
            uncovered(swc.statements),
            uncovered(swc.branches),
        ]);
    });
});

describe('transformer options', () => {
    const cacheKey = (transformerConfig) =>
        transformer.getCacheKey('export default 1;', '/repo/modules/x/a/a.js', {
            configString: '{}',
            transformerConfig,
        });

    it('gives each compiler its own cache key, and the default the Babel key', () => {
        expect(cacheKey({ compiler: 'swc' })).not.toBe(cacheKey({ compiler: 'babel' }));
        expect(cacheKey(undefined)).toBe(cacheKey({ compiler: 'babel' }));
    });

    it('changes the SWC cache key when the @swc/core version changes', () => {
        const before = cacheKey({ compiler: 'swc' });
        let after;
        jest.isolateModules(() => {
            jest.doMock('@swc/core', () => ({ version: '0.0.0-other' }));
            after = require('../index').getCacheKey('export default 1;', '/repo/modules/x/a/a.js', {
                configString: '{}',
                transformerConfig: { compiler: 'swc' },
            });
        });

        expect(after).not.toBe(before);
    });

    it('rejects an unknown compiler', () => {
        expect(() => compile('export default 1;', 'a', 'esbuild')).toThrow(
            '@lwc/jest-transformer: unknown compiler "esbuild". Use "babel" or "swc".'
        );
    });

    it('tells the user to install @swc/core when it is missing', () => {
        jest.isolateModules(() => {
            jest.doMock('@swc/core', () => {
                throw new Error("Cannot find module '@swc/core'");
            });
            const isolated = require('../index');

            expect(() =>
                isolated.process('export default 1;', '/repo/modules/x/a/a.js', {
                    transformerConfig: { compiler: 'swc' },
                })
            ).toThrow('the "swc" compiler needs @swc/core. Add it to your dev dependencies');
        });
    });
});

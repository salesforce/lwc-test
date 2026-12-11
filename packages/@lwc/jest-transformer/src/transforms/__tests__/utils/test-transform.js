/*
 * Copyright (c) 2018, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
const vm = require('vm');
const { inspect } = require('util');
const babel = require('@babel/core');
const babelCommonJs = require('@babel/plugin-transform-modules-commonjs');
const { transformWithSwc } = require('../../../swc');
const unpad = require('./unpad');

const test = it;

const baseConfig = {
    babelrc: false,
    filename: 'test.js',
    parserOpts: {
        plugins: [
            ['decorators', { decoratorsBeforeExport: true }],
            ['classProperties', {}],
            ['dynamicImport', {}],
        ],
    },
};

function transform(plugin, opts = {}) {
    const testConfig = Object.assign(
        {},
        baseConfig,
        {
            plugins: [plugin],
        },
        opts
    );

    return function (source) {
        return babel.transform(unpad(source), testConfig);
    };
}

// What each imported name holds when the scoped imports cannot be required, then when they can.
function runtimeValues(code, names) {
    return [false, true].map((present) => {
        const sandbox = {
            module: { exports: {} },
            global: {},
            jest: { fn: () => function mockFn() {} },
            require(source) {
                if (source.startsWith('.')) {
                    return {};
                }
                if (!present) {
                    throw new Error(`Cannot find module '${source}'`);
                }
                return { default: `default of ${source}`, refreshApex: 'refreshApex of module' };
            },
        };
        sandbox.exports = sandbox.module.exports;
        const values = {};
        const read = names.map(
            (name) => `try { __values[${JSON.stringify(name)}] = ${name}; } catch (e) {}`
        );
        try {
            vm.runInNewContext(code + '\n' + read.join('\n'), { ...sandbox, __values: values });
        } catch (error) {
            return { error: error.message };
        }
        const shown = {};
        for (const [name, value] of Object.entries(values)) {
            shown[name] =
                typeof value === 'function' ? [inspect(value), inspect(value())] : inspect(value);
        }
        return { values: shown, global: inspect(sandbox.global) };
    });
}

function importedNames(source) {
    return babel
        .parseSync(source, baseConfig)
        .program.body.filter((node) => node.type === 'ImportDeclaration')
        .flatMap((node) => node.specifiers.map((specifier) => specifier.local.name));
}

// The SWC compiler must give each scoped import the same value as the Babel plugin.
function expectSwcParity(plugin, opts, source, expectedError) {
    const transformSwc = () =>
        transformWithSwc(source, { filename: 'test.js', scopedImports: [plugin.scopedImport] });
    if (expectedError) {
        expect(transformSwc).toThrow(expectedError);
        return;
    }
    const babelCode = babel.transform(source, {
        ...baseConfig,
        ...opts,
        plugins: [plugin, babelCommonJs],
    }).code;
    const names = importedNames(source);
    expect(runtimeValues(transformSwc().code, names)).toEqual(runtimeValues(babelCode, names));
}

function collapseNewlines(str) {
    // At some point Babel stopped emitting duplicate newlines
    return str.replace(/\n{2,}/g, '\n');
}

function makeTest(plugin, opts = {}) {
    const testTransform = transform(plugin, opts);

    const pluginTest = function (name, source, expectedSource, expectedError) {
        test(name, () => {
            let res;
            let err;

            try {
                res = testTransform(source);
            } catch (error) {
                err = error;
            }

            if (err) {
                if (!expectedError) {
                    throw err;
                }
                expect(err.message).toContain(expectedError);
            } else {
                if (expectedError) {
                    throw new Error('Did not receive expected error: ' + expectedError.message);
                }
                if (expectedSource) {
                    expect(collapseNewlines(res.code)).toBe(
                        collapseNewlines(unpad(expectedSource))
                    );
                }
            }
            if (plugin.scopedImport) {
                expectSwcParity(plugin, opts, unpad(source), expectedError);
            }
        });
    };

    pluginTest.skip = (name) => test.skip(name);

    return pluginTest;
}

module.exports.test = makeTest;
module.exports.transform = transform;

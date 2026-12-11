/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// The second pass for the `swc` compiler option. It does the job of the Babel second pass in index.js:
// scoped imports, import.meta, ES modules to CommonJS and jest.mock() hoisting.
const { parse: parseModule } = require('es-module-lexer');
const MagicString = require('magic-string');
const { scopedImportCode } = require('./transforms/scoped-imports');

let swc;
function loadSwc() {
    if (!swc) {
        try {
            swc = require('@swc/core');
        } catch (error) {
            throw new Error(
                '@lwc/jest-transformer: the "swc" compiler needs @swc/core. Add it to your dev dependencies, for example: yarn add -D @swc/core',
                { cause: error }
            );
        }
    }
    return swc;
}

const SWC_OPTIONS = {
    swcrc: false,
    configFile: false,
    sourceMaps: true,
    module: { type: 'commonjs' },
    jsc: {
        target: 'esnext',
        parser: { syntax: 'ecmascript' },
        // jest.mock() hoisting, as in babel-plugin-jest-hoist
        transform: { hidden: { jest: true } },
    },
};

// Babel gives each export a writable property, set to undefined until the declaration runs. SWC gives
// a getter only, so a test cannot reassign or spy on an export, and an early read (a circular import)
// throws a TDZ ReferenceError. These helpers give each getter a setter and make an early read undefined.
// A getter on every read is slower than Babel's data property, so the first read of a binding that
// cannot change (fixed) replaces the getter with a data property.
const EXPORT_HELPERS =
    ' /* istanbul ignore next */ function __lwcJestGet(t, n, g, fixed) { return function () { var v; try { v = g.call(this); } catch (e) { if (e instanceof ReferenceError) return undefined; throw e; } if (fixed) Object.defineProperty(t, n, { value: v, writable: true, enumerable: true, configurable: true }); return v; }; }' +
    ' /* istanbul ignore next */ function __lwcJestSet(t, n) { return function (v) { Object.defineProperty(t, n, { value: v, writable: true, enumerable: true, configurable: true }); }; }';

// The index after the "use strict" directive (and the comments before it). Code put there keeps the
// module strict; code put before the directive turns it into a plain string.
function afterUseStrict(code) {
    const directive = /^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*"use strict";/.exec(code);
    return directive ? directive[0].length : 0;
}

function importSpecifiers(statement) {
    const [declaration] = loadSwc().parseSync(statement, { syntax: 'ecmascript' }).body;
    return declaration.specifiers.map((specifier) => ({
        type: specifier.type,
        local: specifier.local.value,
        imported: specifier.imported ? specifier.imported.value : undefined,
    }));
}

// SWC hoists jest.mock() only on a bare `jest`. Jest passes the same object to each module, so an
// `import { jest } from '@jest/globals'` can go. Returns null to leave the import unchanged.
function jestGlobalsImport(specifiers) {
    const isJest = (specifier) =>
        specifier.type === 'ImportSpecifier' &&
        specifier.local === 'jest' &&
        (specifier.imported ?? 'jest') === 'jest';
    const rest = specifiers.filter((specifier) => !isJest(specifier));
    if (rest.length === specifiers.length || rest.some((s) => s.type !== 'ImportSpecifier')) {
        return null;
    }
    const names = rest.map((s) =>
        s.imported && s.imported !== s.local ? `${s.imported} as ${s.local}` : s.local
    );
    return names.length ? `import { ${names.join(', ')} } from '@jest/globals';` : '';
}

// The source map puts the generated scoped-import code on the import line, so coverage would count it
// as the test's own code. Babel counts its own generated code (such as this fallback), but the
// fallback is not code that the test author wrote, so it is left out here.
function ignoreCoverage(code) {
    return code && code.replace(/; try \{/g, '; /* istanbul ignore next */ try {');
}

// SWC's export getters map to the names in `export { ... }`. Babel's export code is not counted either.
function ignoreExportCoverage(code) {
    return code.replace(
        /^(_export\(exports, \{|Object\.defineProperty\(exports, "(?!__esModule")[^"]+", \{)/gm,
        '/* istanbul ignore next */ $1'
    );
}

// Top-level const, class and function bindings that the code never assigns to. Any doubt (a let or var
// of the same name, an assignment in another scope) leaves the binding out, which is safe but slower.
function fixedBindings(code) {
    const fixed = new Set();
    for (const [, name] of code.matchAll(
        /^(?:const|class|(?:async )?function\*?) ?([A-Za-z_$][\w$]*)/gm
    )) {
        const id = name.replace(/\$/g, '\\$');
        const changed = new RegExp(
            `\\b(?:let|var)\\s+${id}(?![\\w$])|(?:^|[^\\w$.])(?<!\\b(?:const|let|var)\\s+)${id}\\s*(?:[-+*/%&|^]|\\*\\*|<<|>>>?|&&|\\|\\||\\?\\?)?=(?![=>])|(?:\\+\\+|--)\\s*${id}(?![\\w$])|(?:^|[^\\w$.])${id}\\s*(?:\\+\\+|--)`,
            'm'
        );
        if (!changed.test(code)) {
            fixed.add(name);
        }
    }
    return fixed;
}

// Gives each SWC export getter a setter, and a data property after the first read of a fixed binding.
// Each edit stays on its line, so the source map lines do not move.
function exportAccessors(code) {
    const fixed = fixedBindings(code);
    const fixedExports = [];
    for (const [, name, local] of code.matchAll(
        /get ([A-Za-z_$][\w$]*) \(\) \{\s*return ([^;]+);\s*\}/g
    )) {
        if (fixed.has(local)) {
            fixedExports.push(name);
        }
    }
    return code
        .replace(
            /enumerable: true,(\s*)get: Object\.getOwnPropertyDescriptor\(all, name\)\.get/,
            (_, space) =>
                `enumerable: true, configurable: true,${space}get: __lwcJestGet(target, name, Object.getOwnPropertyDescriptor(all, name).get, ${JSON.stringify(
                    fixedExports
                )}.includes(name)), set: __lwcJestSet(target, name)`
        )
        .replace(
            /Object\.defineProperty\(exports, ("[^"]+"), \{(\s*)enumerable: true,(\s*)get: function\(\) \{(\s*)return ([^;]+);(\s*)\}(\s*)\}\);/g,
            (_, name, s1, s2, s3, local, s4, s5) =>
                `Object.defineProperty(exports, ${name}, {${s1}enumerable: true, configurable: true,${s2}get: __lwcJestGet(exports, ${name}, function() {${s3}return ${local};${s4}}, ${fixed.has(
                    local
                )}), set: __lwcJestSet(exports, ${name})${s5}});`
        );
}

// The replacement keeps the line count, so the input source map stays correct line by line.
function keepLines(original, replacement) {
    return replacement + '\n'.repeat(original.split('\n').length - 1);
}

// Replaces scoped imports and import.meta as the Babel plugins do.
function prepass(code, scopedImports) {
    if (!/@salesforce\/|@label\/|@jest\/globals|import\.meta/.test(code)) {
        return code;
    }
    const edits = [];
    for (const entry of parseModule(code)[0]) {
        if (entry.type === 'static' && code.startsWith('import', entry.importStart)) {
            const statement = code.slice(entry.importStart, entry.importEnd);
            const specifiers = importSpecifiers(statement);
            const replacement =
                entry.specifier === '@jest/globals'
                    ? jestGlobalsImport(specifiers)
                    : ignoreCoverage(scopedImportCode(scopedImports, entry.specifier, specifiers));
            if (replacement !== null) {
                edits.push([entry.importStart, entry.importEnd, keepLines(statement, replacement)]);
            }
        } else if (entry.type === 'import-meta') {
            const after = code.slice(entry.end, entry.end + 100);
            const env = /^\s*\.\s*env\s*\.\s*([A-Za-z_$][\w$]*)/.exec(after);
            if (env) {
                // process.env holds strings only, so a boolean such as import.meta.env.SSR needs a test
                edits.push([
                    entry.start,
                    entry.end + env[0].length,
                    keepLines(env[0], `/true/i.test(process.env[${JSON.stringify(env[1])}])`),
                ]);
            } else if (/^\s*\.\s*(?!env\b)[A-Za-z_$]/.test(after)) {
                edits.push([entry.start, entry.end, 'process']);
            }
        }
    }
    let result = code;
    for (const [start, end, text] of edits.reverse()) {
        result = result.slice(0, start) + text + result.slice(end);
    }
    return result;
}

function isPure(node, pureNames) {
    switch (node && node.type) {
        case 'StringLiteral':
        case 'NumericLiteral':
        case 'BooleanLiteral':
        case 'NullLiteral':
        case 'BigIntLiteral':
        case 'RegExpLiteral':
        case 'ArrowFunctionExpression':
        case 'FunctionExpression':
            return true;
        case 'ClassExpression':
            return (
                (!node.superClass || isPure(node.superClass, pureNames)) &&
                node.body.every(
                    (member) =>
                        (!member.key ||
                            member.key.type !== 'Computed' ||
                            isPure(member.key.expression, pureNames)) &&
                        (!member.isStatic || !member.value || isPure(member.value, pureNames))
                )
            );
        case 'Identifier':
            return node.value === 'undefined' || pureNames.has(node.value);
        case 'ParenthesisExpression':
            return isPure(node.expression, pureNames);
        case 'UnaryExpression':
            return isPure(node.argument, pureNames);
        case 'BinaryExpression':
            return isPure(node.left, pureNames) && isPure(node.right, pureNames);
        case 'TemplateLiteral':
            return node.expressions.every((expression) => isPure(expression, pureNames));
        case 'ArrayExpression':
            return node.elements.every(
                (element) => !element || (!element.spread && isPure(element.expression, pureNames))
            );
        case 'ObjectExpression':
            return node.properties.every(
                (property) =>
                    property.type === 'MethodProperty' ||
                    property.type === 'GetterProperty' ||
                    property.type === 'SetterProperty' ||
                    (property.type === 'KeyValueProperty' &&
                        property.key.type !== 'Computed' &&
                        isPure(property.value, pureNames))
            );
        default:
            return false;
    }
}

// Character ranges of the top-level consts with a pure initializer that a jest.mock() factory uses,
// directly or through another such const. babel-plugin-jest-hoist moves these above the mocks.
function factoryConstRanges(code) {
    const ast = loadSwc().parseSync(code, { syntax: 'ecmascript' });
    const bytes = Buffer.from(code);
    // SWC spans are 1-based UTF-8 byte offsets
    const toIndex =
        bytes.length === code.length
            ? (offset) => offset - 1
            : (offset) => bytes.subarray(0, offset - 1).toString().length;
    let factories = '';
    const pure = [];
    const pureNames = new Set();
    for (const statement of ast.body) {
        const call = statement.type === 'ExpressionStatement' && statement.expression;
        if (
            call &&
            call.type === 'CallExpression' &&
            call.callee.type === 'MemberExpression' &&
            call.callee.object.type === 'Identifier' &&
            call.callee.object.value === 'jest' &&
            call.callee.property.value === 'mock' &&
            call.arguments[1]
        ) {
            const { span } = call.arguments[1].expression;
            factories += code.slice(toIndex(span.start), toIndex(span.end)) + '\n';
        } else if (
            statement.type === 'VariableDeclaration' &&
            statement.kind === 'const' &&
            statement.declarations.length === 1 &&
            statement.declarations[0].id.type === 'Identifier' &&
            isPure(statement.declarations[0].init, pureNames)
        ) {
            const name = statement.declarations[0].id.value;
            pureNames.add(name);
            pure.push({
                name,
                range: [toIndex(statement.span.start), toIndex(statement.span.end)],
            });
        }
    }
    if (!factories) {
        return [];
    }
    const uses = (text, name) =>
        new RegExp('(^|[^\\w$.])' + name.replace(/\$/g, '\\$') + '(?![\\w$])').test(text);
    let used = factories;
    const hoisted = [];
    for (let i = pure.length - 1; i >= 0; i--) {
        if (uses(used, pure[i].name)) {
            hoisted.unshift(pure[i].range);
            used += '\n' + code.slice(...pure[i].range);
        }
    }
    return hoisted;
}

function hoistFactoryConsts(code, map) {
    const ranges = /\bjest\.mock\(/.test(code) ? factoryConstRanges(code) : [];
    if (!ranges.length) {
        return { code, map };
    }
    const top = afterUseStrict(code);
    const magic = new MagicString(code);
    for (const [start, end] of ranges) {
        magic.move(start, end, top);
    }
    magic.prependRight(ranges[0][0], '\n');
    const remapping = require('@jridgewell/remapping');
    return {
        code: magic.toString(),
        map: remapping([magic.generateMap({ hires: true }), map], () => null),
    };
}

/**
 * Compiles the LWC compiler output to CommonJS for Jest with SWC.
 * @param {string} code ES module code from the LWC compiler
 * @param {object} options
 * @param {string} options.filename the file name for the source map
 * @param {object} [options.inputSourceMap] the LWC compiler source map
 * @param {string[]} options.scopedImports the scoped import kinds to replace, as in scoped-imports.js
 * @returns {{code: string, map: object}}
 */
function transformWithSwc(code, { filename, inputSourceMap, scopedImports }) {
    let input;
    try {
        input = prepass(code, scopedImports);
    } catch (error) {
        throw new Error(`${filename}: ${error.message}`, { cause: error });
    }
    const output = loadSwc().transformSync(input, {
        ...SWC_OPTIONS,
        filename,
        inputSourceMap: inputSourceMap ? JSON.stringify(inputSourceMap) : undefined,
    });
    // An object, as from Babel: with --coverage, Jest gives it to babel-plugin-istanbul
    const result = hoistFactoryConsts(output.code, JSON.parse(output.map));
    // On the line of the directive, so the source map lines do not move
    const top = afterUseStrict(result.code);
    const hinted = ignoreExportCoverage(exportAccessors(result.code));
    return {
        code: hinted.slice(0, top) + EXPORT_HELPERS + hinted.slice(top),
        map: result.map,
    };
}

module.exports = { transformWithSwc, loadSwc };

/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

// Vite plugin: mocks `@salesforce/*` + `@label/` scoped imports for LWC unit tests.
const SCOPED_IMPORT_PREFIXES = [
    '@salesforce/accessCheck/',
    '@salesforce/apex', // also claims @salesforce/apexContinuation by prefix
    '@salesforce/client/',
    '@salesforce/contentAssetUrl/',
    '@salesforce/customPermission/',
    '@salesforce/i18n/',
    '@salesforce/label/',
    '@label/',
    '@salesforce/messageChannel/',
    '@salesforce/resourceUrl/',
    '@salesforce/schema',
    '@salesforce/user/Id',
    '@salesforce/user/isGuest',
    '@salesforce/userPermission/',
];

// Rollup treats ids beginning with '\0' as virtual, so no other plugin loads them from disk.
const VIRTUAL_PREFIX = '\0salesforce:';

function isMockedSpecifier(source) {
    return SCOPED_IMPORT_PREFIXES.some((prefix) => source.startsWith(prefix));
}

// Apex default-method imports (plain + continuation). Both are a callable returning a promise, so
// they share one fake — Jest mocks them identically. Trailing slash excludes bare `@salesforce/apex`
// named imports (their own story).
const APEX_METHOD_PREFIXES = ['@salesforce/apex/', '@salesforce/apexContinuation/'];

// Promise-returning spy for @wire and imperative calls; a `function`, so `new` works as in Jest.
// Each is marked as the plugin's, so an import can tell it from a vi.mock and share it per local name.
const APEX_REGISTRY = "globalThis[Symbol.for('@lwc/vitest-plugin:apex')]";
const APEX_METHOD_SOURCE = `import { vi } from 'vitest';
const apex = (${APEX_REGISTRY} ??= { fakes: new WeakSet(), create: () => vi.fn(function () { return Promise.resolve(); }) });
const fake = apex.create();
apex.fakes.add(fake);
export default fake;`;

// Bare `@salesforce/apex` (exact, no slash): real named exports for the module's API -- refreshApex
// returns a promise, getSObjectValue is a vi.fn() spy. Must be real `export` statements: Vitest's
// module runner builds the namespace from export statements only (syntheticNamedExports is Rollup-only).
const APEX_IMPORT_SPECIFIER = '@salesforce/apex';
const APEX_NAMED_IMPORTS_SOURCE = `import { vi } from 'vitest';\nexport const refreshApex = () => Promise.resolve();\nexport const getSObjectValue = vi.fn();`;

// Mock value is the specifier minus its matched prefix (e.g. `@salesforce/label/c.foo` -> `"c.foo"`).
const STRING_VALUE_PREFIXES = [
    '@salesforce/label/',
    '@label/', // legacy alias for @salesforce/label/
    '@salesforce/resourceUrl/',
    '@salesforce/contentAssetUrl/',
    '@salesforce/messageChannel/',
    '@salesforce/userPermission/',
    '@salesforce/customPermission/',
    '@salesforce/accessCheck/',
];

function getStringValue(specifier) {
    const prefix = STRING_VALUE_PREFIXES.find((p) => specifier.startsWith(p));
    return prefix === undefined ? undefined : specifier.slice(prefix.length);
}

// user/* and client/* mock to fixed constants, not values derived from the specifier.
const USER_DEFAULTS = [
    { prefix: '@salesforce/user/Id', value: '005000000000000000' },
    { prefix: '@salesforce/user/isGuest', value: false },
];
const CLIENT_PREFIX = '@salesforce/client/';
const CLIENT_MOCK_VALUES = {
    formFactor: 'Large',
};

// Boxed in { value } so a legitimate `false` (isGuest) isn't mistaken for "no match".
function getFixedValue(specifier) {
    const userDefault = USER_DEFAULTS.find((d) => specifier.startsWith(d.prefix));
    if (userDefault !== undefined) {
        return { value: userDefault.value };
    }
    if (specifier.startsWith(CLIENT_PREFIX)) {
        const resource = specifier.slice(CLIENT_PREFIX.length);
        return { value: resource in CLIENT_MOCK_VALUES ? CLIENT_MOCK_VALUES[resource] : '' };
    }
    return null;
}

const I18N_IMPORT_PREFIX = '@salesforce/i18n/';

// Ported from the Jest i18n transform's getMockValue -- keep in sync.
function mappedI18nValue(key) {
    const parts = key.split('.');
    switch (parts[0]) {
        case 'lang':
            return 'en';
        case 'dir':
            return 'ltr';
        case 'locale':
            return 'en-US';
        case 'timeZone':
            return 'America/Los_Angeles';
        case 'currency':
            return 'USD';
        case 'firstDayOfWeek':
            return 0;
        case 'dateTime':
            switch (parts[1]) {
                case 'shortDateFormat':
                    return 'M/d/yyyy';
                case 'mediumDateFormat':
                    return 'MMM d, yyyy';
                case 'longDateFormat':
                    return 'MMMM d, yyyy';
                case 'shortDateTimeFormat':
                    return 'M/d/yyyy h:mm a';
                case 'mediumDateTimeFormat':
                    return 'MMM d, yyyy h:mm:ss a';
                case 'shortTimeFormat':
                    return 'h:mm a';
                case 'mediumTimeFormat':
                    return 'h:mm:ss a';
                default:
                    return undefined;
            }
        case 'number':
            switch (parts[1]) {
                case 'numberFormat':
                    return '#,##0.###';
                case 'percentFormat':
                    return '#,##0%';
                case 'currencyFormat':
                    return '¤#,##0.00;(¤#,##0.00)';
                case 'currencySymbol':
                    return '$';
                default:
                    return undefined;
            }
        default:
            return undefined;
    }
}

// Mapped key -> its value; any other key -> ''
function getI18nValue(specifier) {
    const key = specifier.slice(I18N_IMPORT_PREFIX.length);
    const mapped = mappedI18nValue(key);
    return mapped === undefined ? '' : mapped;
}

const SCHEMA_IMPORT_PREFIX = '@salesforce/schema';

function getSchemaValue(specifier) {
    const resourcePath = specifier.slice(SCHEMA_IMPORT_PREFIX.length + 1);
    const idx = resourcePath.indexOf('.');
    if (idx === -1) {
        return { objectApiName: resourcePath };
    }
    return {
        objectApiName: resourcePath.slice(0, idx),
        fieldApiName: resourcePath.slice(idx + 1),
    };
}

// Narrow claim: only known keys are mocked; unknown @salesforce/site/* pass through to real resolution.
const SITE_PREFIX = '@salesforce/site/';
const SITE_VALUES = {
    Id: '005000000000000000',
    activeLanguages: [{ code: 'en-US', label: 'English (US)' }],
    defaultLanguages: { code: 'en-US', label: 'English (US)' },
};

function getSiteValue(specifier) {
    if (!specifier.startsWith(SITE_PREFIX)) {
        return undefined;
    }
    const key = specifier.slice(SITE_PREFIX.length);
    return Object.hasOwn(SITE_VALUES, key) ? SITE_VALUES[key] : undefined;
}

export function salesforceScopedImports() {
    return {
        name: '@lwc/vitest-plugin:salesforce-scoped-imports',
        // Run before Vite's core `vite:resolve` so the mock wins even when the specifier also resolves to a real file on disk.
        enforce: 'pre',
        resolveId(source) {
            const claimed = getSiteValue(source) !== undefined || isMockedSpecifier(source);
            return claimed ? VIRTUAL_PREFIX + source : null;
        },
        load(id) {
            if (!id.startsWith(VIRTUAL_PREFIX)) {
                return null;
            }
            const specifier = id.slice(VIRTUAL_PREFIX.length);
            if (APEX_METHOD_PREFIXES.some((prefix) => specifier.startsWith(prefix))) {
                return APEX_METHOD_SOURCE;
            }
            if (specifier === APEX_IMPORT_SPECIFIER) {
                return APEX_NAMED_IMPORTS_SOURCE;
            }

            const stringValue = getStringValue(specifier);
            if (stringValue !== undefined) {
                return `export default ${JSON.stringify(stringValue)};`;
            }

            const fixedValue = getFixedValue(specifier);
            if (fixedValue !== null) {
                return `export default ${JSON.stringify(fixedValue.value)};`;
            }

            if (specifier.startsWith(I18N_IMPORT_PREFIX)) {
                return `export default ${JSON.stringify(getI18nValue(specifier))};`;
            }

            if (specifier.startsWith(SCHEMA_IMPORT_PREFIX)) {
                return `export default ${JSON.stringify(getSchemaValue(specifier))};`;
            }

            const siteValue = getSiteValue(specifier);
            if (siteValue !== undefined) {
                return `export default ${JSON.stringify(siteValue)};`;
            }

            // Fallback for shapes without a dedicated value generator yet: echo the specifier.
            return `export default ${JSON.stringify(specifier)};`;
        },
    };
}

// Jest's getImportInfo message (jest-transformer transforms/utils.js), character for character.
function invalidImportMessage(source) {
    return `Invalid import from ${source}. Only import the default using the following syntax: "import foo from '@salesforce/label/c.foo'".`;
}

// Jest checks every mocked module except Apex. Derived from the mock lists so the two can't drift.
const SHAPE_CHECKED_PREFIXES = SCOPED_IMPORT_PREFIXES.filter(
    (prefix) => !prefix.startsWith(APEX_IMPORT_SPECIFIER)
);
const SHAPE_CHECKED_SITE_SOURCES = Object.keys(SITE_VALUES).map((key) => SITE_PREFIX + key);

function isShapeChecked(source) {
    return (
        SHAPE_CHECKED_PREFIXES.some((prefix) => source.startsWith(prefix)) ||
        SHAPE_CHECKED_SITE_SOURCES.includes(source)
    );
}

const SHAPE_CHECKED_FILE = /\.[jt]s$/;

// Jest binds an Apex method import's first local name to the default export if a mock provides one,
// else to `global.__lwcJestMock_<name>`, whatever the shape. Same here, on the import's own lines.
function apexBinding(code, node, index) {
    const { name } = node.specifiers[0].local;
    const temp = `__lwcApex${index}`;
    const start = node.start + 'import'.length;
    // The `from` keyword is the last one before the source string; an earlier "from" can be in a
    // comment or be an imported name.
    const end = code.lastIndexOf('from', node.source.start);
    const newlines = code.slice(start, end).replace(/[^\n]/g, '');
    const shared = `globalThis.__lwcJestMock_${name}`;
    const value = `${APEX_REGISTRY}?.fakes.has(${temp}) ? (${shared} ||= ${APEX_REGISTRY}.create()) : ${temp}`;
    return [
        { start, end, text: ` ${temp} ${newlines}` },
        { start: node.end, end: node.end, text: `let ${name} = ${value};` },
    ];
}

// Throws Jest's error for a wrong-shaped import of a mocked module, and binds Apex method imports
// as Jest does. Must come after lwc() (and lwcTypeScript()) so it sees plain JS.
export function salesforceImportShape() {
    return {
        name: '@lwc/vitest-plugin:salesforce-import-shape',
        transform(code, id) {
            const [file] = id.split('?', 1);
            if (
                id.startsWith('\0') ||
                id.includes('/node_modules/') ||
                !SHAPE_CHECKED_FILE.test(file)
            ) {
                return;
            }
            if (!code.includes('@salesforce/') && !code.includes('@label/')) {
                return;
            }
            const edits = [];
            let apexImports = 0;
            for (const node of this.parse(code).body) {
                if (node.type !== 'ImportDeclaration') {
                    continue;
                }
                const source = node.source.value;
                const { specifiers } = node;
                if (APEX_METHOD_PREFIXES.some((prefix) => source.startsWith(prefix))) {
                    if (specifiers.length > 0) {
                        edits.push(...apexBinding(code, node, apexImports++));
                    }
                } else if (
                    isShapeChecked(source) &&
                    (specifiers.length !== 1 || specifiers[0].type !== 'ImportDefaultSpecifier')
                ) {
                    this.error(invalidImportMessage(source), node.start);
                }
            }
            if (edits.length === 0) {
                return;
            }
            let out = code;
            for (const { start, end, text } of edits.reverse()) {
                out = out.slice(0, start) + text + out.slice(end);
            }
            return { code: out, map: null };
        },
    };
}

export default salesforceScopedImports;

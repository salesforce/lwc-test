/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// Platform imports such as `@salesforce/label/c.foo` do not exist outside Salesforce. Each import
// becomes a `try { require(source) } catch` that falls back to a default value, so tests run without
// mocks but can still `jest.mock()` the import. The Babel plugins and the SWC compiler both generate
// their code here, so the two compilers always give the same values.

const DEFAULT_ID = '005000000000000000';
const I18N = {
    lang: 'en',
    dir: 'ltr',
    locale: 'en-US',
    timeZone: 'America/Los_Angeles',
    currency: 'USD',
    firstDayOfWeek: 0,
};
const I18N_FORMATS = {
    dateTime: {
        shortDateFormat: 'M/d/yyyy',
        mediumDateFormat: 'MMM d, yyyy',
        longDateFormat: 'MMMM d, yyyy',
        shortDateTimeFormat: 'M/d/yyyy h:mm a',
        mediumDateTimeFormat: 'MMM d, yyyy h:mm:ss a',
        shortTimeFormat: 'h:mm a',
        mediumTimeFormat: 'h:mm:ss a',
    },
    number: {
        numberFormat: '#,##0.###',
        percentFormat: '#,##0%',
        currencyFormat: '¤#,##0.00;(¤#,##0.00)',
        currencySymbol: '$',
    },
};
const CLIENT = { formFactor: 'Large' };
const SITE = {
    defaultLanguages: "{ code: 'en-US', label: 'English (US)' }",
    activeLanguages: "[{ code: 'en-US', label: 'English (US)' }]",
    Id: quote(DEFAULT_ID),
};
const APEX = 'apex';

// A fallback takes the part of the import source after the prefix and returns the source text of
// the default value, or undefined to leave the import unchanged. APEX imports get mock functions.
const SCOPED_IMPORTS = {
    accessCheck: [['@salesforce/accessCheck/', quote]],
    apex: [['@salesforce/apex', APEX]],
    apexContinuation: [['@salesforce/apexContinuation', APEX]],
    client: [['@salesforce/client/', (id) => quote(has(CLIENT, id) ? CLIENT[id] : '')]],
    contentAssetUrl: [['@salesforce/contentAssetUrl/', quote]],
    customPermission: [['@salesforce/customPermission/', quote]],
    featureFlag: [['@salesforce/featureFlag/', quote]],
    i18n: [['@salesforce/i18n/', (id) => quote(i18nValue(id))]],
    komaci: [['@salesforce/komaci/', quote]],
    label: [
        ['@salesforce/label/', quote],
        ['@label/', quote],
    ],
    messageChannel: [['@salesforce/messageChannel/', quote]],
    resourceUrl: [['@salesforce/resourceUrl/', quote]],
    schema: [['@salesforce/schema', schemaValue]],
    site: [['@salesforce/site/', (id) => (has(SITE, id) ? SITE[id] : undefined)]],
    user: [
        ['@salesforce/user/Id', () => quote(DEFAULT_ID)],
        ['@salesforce/user/isGuest', () => 'false'],
    ],
    userPermission: [['@salesforce/userPermission/', quote]],
};

function has(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
}

// Same text as Babel's generator gives for a string literal, so the Babel output does not change.
function quote(value) {
    return JSON.stringify(value).replace(/[^ -~]/g, (char) => {
        const code = char.charCodeAt(0).toString(16).toUpperCase();
        return '\\' + (code.length <= 2 ? 'x' + code : 'u' + code.padStart(4, '0'));
    });
}

function i18nValue(id) {
    const [group, name] = id.split('.');
    if (has(I18N, group)) {
        return I18N[group];
    }
    return has(I18N_FORMATS, group) && has(I18N_FORMATS[group], name)
        ? I18N_FORMATS[group][name]
        : '';
}

function schemaValue(rest) {
    const path = rest.slice(1);
    const dot = path.indexOf('.');
    return dot === -1
        ? `{ objectApiName: ${quote(path)} }`
        : `{ objectApiName: ${quote(path.slice(0, dot))}, fieldApiName: ${quote(
              path.slice(dot + 1)
          )} }`;
}

function apexCode(source, locals) {
    if (source === '@salesforce/apex') {
        return locals
            .map((name) => {
                const fallback =
                    name === 'refreshApex'
                        ? 'function () { return Promise.resolve(); }'
                        : 'jest.fn()';
                return `let ${name}; try { ${name} = require("@salesforce/apex").${name}; } catch (e) { ${name} = ${fallback}; }`;
            })
            .join(' ');
    }
    // A @wire adapter id must be the same object in the component and in the test, so the mock is global.
    const name = locals[0];
    const mock = `global.__lwcJestMock_${name}`;
    return `let ${name}; try { ${name} = require(${quote(
        source
    )}).default; } catch (e) { ${mock} = ${mock} || function ${name}() { return Promise.resolve(); }; ${name} = ${mock}; }`;
}

/**
 * Returns the code that replaces a scoped import, or null when none of `kinds` handles `source`.
 * @param {string[]} kinds keys of SCOPED_IMPORTS to apply, in priority order
 * @param {string} source the import source, for example '@salesforce/label/c.foo'
 * @param {{type: string, local: string}[]} specifiers the import specifiers, with Babel / ESTree type names
 * @throws {Error} when the import must be a default import and is not
 */
function scopedImportCode(kinds, source, specifiers) {
    for (const kind of kinds) {
        for (const [prefix, fallback] of SCOPED_IMPORTS[kind]) {
            if (!source.startsWith(prefix)) {
                continue;
            }
            if (fallback === APEX) {
                return apexCode(
                    source,
                    specifiers.map((specifier) => specifier.local)
                );
            }
            const value = fallback(source.slice(prefix.length));
            if (value === undefined) {
                return null;
            }
            if (specifiers.length !== 1 || specifiers[0].type !== 'ImportDefaultSpecifier') {
                throw new Error(
                    `Invalid import from ${source}. Only import the default using the following syntax: "import foo from '@salesforce/label/c.foo'".`
                );
            }
            const name = specifiers[0].local;
            return `let ${name}; try { ${name} = require(${quote(
                source
            )}).default; } catch (e) { ${name} = ${value}; }`;
        }
    }
    return null;
}

/**
 * Returns a Babel plugin that replaces the scoped imports of one kind. Its `scopedImport` property
 * holds the kind, so the SWC compiler applies the same kinds as the Babel config.
 * @param {string} kind a key of SCOPED_IMPORTS
 */
function scopedImportPlugin(kind) {
    const plugin = function ({ template }) {
        return {
            visitor: {
                ImportDeclaration(path) {
                    const specifiers = path.node.specifiers.map((specifier) => ({
                        type: specifier.type,
                        local: specifier.local.name,
                    }));
                    let code;
                    try {
                        code = scopedImportCode([kind], path.node.source.value, specifiers);
                    } catch (error) {
                        throw path.buildCodeFrameError(error.message);
                    }
                    if (code !== null) {
                        path.replaceWithMultiple(template.statements.ast(code));
                    }
                },
            },
        };
    };
    plugin.scopedImport = kind;
    return plugin;
}

module.exports = { scopedImportCode, scopedImportPlugin };

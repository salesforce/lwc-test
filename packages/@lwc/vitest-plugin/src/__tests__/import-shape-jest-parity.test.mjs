/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

/*
 * Keeps salesforceImportShape() in step with Jest: runs @lwc/jest-transformer and the plugin over
 * the same imports and expects the same verdict. If a Jest transform changes (or one is wired up,
 * such as komaci), this fails.
 * node:test in .mjs so Jest and the publish glob skip it; run: node --test <this file>.
 */

import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAst } from 'vite';

import { salesforceImportShape } from '../index.js';

const require = createRequire(import.meta.url);
const transformerDir = new URL('../../../jest-transformer/src/', import.meta.url);
const { transformLwc } = require(new URL('index.js', transformerDir).pathname);

// One or more sources per Jest transform file. A new transform file without an entry fails below.
const SOURCES = {
    'access-check-scoped-import.js': ['@salesforce/accessCheck/record.Account'],
    'apex-continuation-scoped-import.js': ['@salesforce/apexContinuation/C.getData'],
    'apex-scoped-import.js': ['@salesforce/apex/C.getData'],
    'client-scoped-import.js': ['@salesforce/client/formFactor'],
    'content-asset-url-scoped-import.js': ['@salesforce/contentAssetUrl/foo'],
    'custom-permission-scoped-import.js': ['@salesforce/customPermission/foo'],
    'feature-flag-scoped-import.js': ['@salesforce/featureFlag/foo'],
    'i18n-scoped-import.js': ['@salesforce/i18n/lang', '@salesforce/i18n/unknownKey'],
    'komaci-scoped-import.js': ['@salesforce/komaci/foo'],
    'label-scoped-import.js': ['@salesforce/label/c.foo', '@label/c.foo'],
    'message-channel-scoped-import.js': ['@salesforce/messageChannel/foo__c'],
    'resource-scoped-import.js': ['@salesforce/resourceUrl/foo'],
    'schema-scoped-import.js': ['@salesforce/schema', '@salesforce/schema/Account.Name'],
    'site-scoped-import.js': [
        '@salesforce/site/Id',
        '@salesforce/site/activeLanguages',
        '@salesforce/site/defaultLanguages',
        '@salesforce/site/unknownKey',
    ],
    'user-permission-scoped-import.js': ['@salesforce/userPermission/foo'],
    'user-scoped-import.js': ['@salesforce/user/Id', '@salesforce/user/isGuest'],
};
// Not scoped-import transforms.
const NOT_SCOPED_IMPORTS = new Set(['import-meta.js', 'utils.js']);

const SHAPES = {
    default: (s) => `import foo from '${s}';\nexport default foo;`,
    named: (s) => `import { foo } from '${s}';\nexport default foo;`,
    namespace: (s) => `import * as foo from '${s}';\nexport default foo;`,
    'default plus named': (s) => `import foo, { bar } from '${s}';\nexport default [foo, bar];`,
    'named default': (s) => `import { default as foo } from '${s}';\nexport default foo;`,
    'two named': (s) => `import { foo, bar } from '${s}';\nexport default [foo, bar];`,
    'bare import': (s) => `import '${s}';`,
};

const FILE = '/r/modules/x/foo/foo.js';
const INVALID_IMPORT = /Invalid import from .*?"import foo from '@salesforce\/label\/c\.foo'"\./;

// 'ok', or the shape-check message, or 'crash' for any other error.
function verdict(run) {
    try {
        run();
        return 'ok';
    } catch (error) {
        return error.message.match(INVALID_IMPORT)?.[0] ?? 'crash';
    }
}

const plugin = salesforceImportShape();
const context = {
    parse: (code) => parseAst(code),
    error(message) {
        throw new Error(message);
    },
};

describe('salesforceImportShape() matches @lwc/jest-transformer', () => {
    test('every Jest scoped-import transform has sources here', () => {
        const transforms = readdirSync(new URL('transforms/', transformerDir)).filter(
            (file) => file.endsWith('.js') && !NOT_SCOPED_IMPORTS.has(file)
        );
        assert.deepEqual(transforms.sort(), Object.keys(SOURCES).sort());
    });

    for (const source of Object.values(SOURCES).flat()) {
        for (const [shape, write] of Object.entries(SHAPES)) {
            const code = write(source);
            const jest = verdict(() => transformLwc(code, FILE, false));
            // Jest crashes inside Babel on a bare Apex import; there is no shape error to match.
            const skip = jest === 'crash' && shape === 'bare import' && source.includes('/apex');
            test(`${shape} import from ${source}`, { skip }, () => {
                assert.notEqual(jest, 'crash', 'Jest failed for a reason other than the shape');
                assert.equal(
                    verdict(() => plugin.transform.call(context, code, FILE)),
                    jest
                );
            });
        }
    }
});

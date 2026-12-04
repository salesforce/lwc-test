/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// Vitest side of Jest's scoped-import shape check (jest-transformer transforms/utils.js getImportInfo).
import { vi } from 'vitest';
import { createElement } from 'lwc';
import { getData } from '@salesforce/apex/MyController.getData';
import ApexBraces from '../apexBraces/apexBraces';

const MESSAGE = `Invalid import from @salesforce/label/c.foo. Only import the default using the following syntax: "import foo from '@salesforce/label/c.foo'".`;

it("rejects a wrong-shaped scoped import with Jest's exact message", async () => {
    await expect(import('../badLabel/badLabel')).rejects.toMatchObject({ message: MESSAGE });
});

it('reports the import at its line in the source file', async () => {
    const error = await import('../badLabel/badLabel').catch((e) => e);
    // Vitest-internal field; if it changes, the Vitest matrix in CI shows it.
    expect(error.__vitest_rollup_error__).toMatchObject({
        id: expect.stringMatching(/badLabel\/badLabel\.js$/),
        loc: { line: 10, column: 0 },
    });
});

it('rejects a wrong-shaped import in a module that calls vi.mock', async () => {
    await expect(import('../badLabelViMock/badLabelViMock')).rejects.toMatchObject({
        message: MESSAGE,
    });
});

it('binds a braces Apex import to the method mock', async () => {
    expect(vi.isMockFunction(getData)).toBe(true);
    const element = createElement('x-apex-braces', { is: ApexBraces });
    await expect(element.load({ id: 1 })).resolves.toBeUndefined();
    expect(getData).toHaveBeenCalledWith({ id: 1 });
});

/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { createElement } from 'lwc';
import { vi } from 'vitest';
import getData from '@salesforce/apex/WireApexController.getData';
import WireApex from 'smoke/wireApex';

vi.mock('@salesforce/apex/WireApexController.getData', () => ({
    default: vi.fn(function () {
        return Promise.resolve({ name: 'Mocked' });
    }),
}));

it('uses the vi.mock default instead of the shared function', async () => {
    // The shared function was never made: the test and the component both got the mock.
    expect(global.__lwcJestMock_getData).toBeUndefined();
    expect(global.wireAdaptersRegistryHack.has(getData)).toBe(true);

    const elm = createElement('smoke-wire-apex', { is: WireApex });
    document.body.appendChild(elm);
    await expect(elm.refresh()).resolves.toEqual({ name: 'Mocked' });
});

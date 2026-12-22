/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// register* looks adapters up in globalThis.wireAdaptersRegistryHack, which the util reads once,
// when it loads. The preset's setup.js loads lwc.js (which creates that Map) before any test file.
// If the util ever loaded first, it would keep its own empty Map and register* would silently do
// nothing. Every register* test here imports the util first and would fail then; this one also
// checks the registry directly, so the failure points at the cause.
import { registerTestWireAdapter } from 'wire-service-jest-util';
import { createElement } from 'lwc';
import CustomAdapter from '../customAdapter';
import { getGreeting } from '../adapter';

it('register* drives a component when the util is imported before lwc', async () => {
    expect(global.wireAdaptersRegistryHack.has(getGreeting)).toBe(true);
    const testAdapter = registerTestWireAdapter(getGreeting);

    const elm = createElement('x-custom-adapter', { is: CustomAdapter });
    document.body.appendChild(elm);
    testAdapter.emit('Hello, Ada');
    await Promise.resolve();

    expect(elm.shadowRoot.querySelector('.data').textContent).toBe('Hello, Ada');
});

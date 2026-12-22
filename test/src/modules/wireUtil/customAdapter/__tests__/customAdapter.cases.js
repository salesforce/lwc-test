/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { createElement } from 'lwc';
import CustomAdapter from '../customAdapter';

// Shared by the register* (bare and scoped name) and create* tests: only how the test adapter is
// obtained differs. The generic TestWireAdapter has emit and getLastConfig only (no error).
export function customAdapterCases(testAdapter) {
    afterEach(() => {
        document.body.replaceChildren();
    });

    function mount() {
        const elm = createElement('x-custom-adapter', { is: CustomAdapter });
        document.body.appendChild(elm);
        return elm;
    }

    it('emit delivers data to the component', async () => {
        const elm = mount();
        testAdapter.emit('Hello, Ada');
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.data').textContent).toBe('Hello, Ada');
    });

    it('getLastConfig returns the last config, following the reactive param', async () => {
        const elm = mount();
        // The engine sends a config with reactive ($) params a microtask after connect.
        expect(testAdapter.getLastConfig()).toEqual({});
        await Promise.resolve();
        expect(testAdapter.getLastConfig()).toEqual({ name: 'Ada' });

        elm.name = 'Grace';
        await Promise.resolve();
        expect(testAdapter.getLastConfig()).toEqual({ name: 'Grace' });
    });
}

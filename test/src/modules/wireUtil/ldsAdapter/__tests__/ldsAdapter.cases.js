/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { createElement } from 'lwc';
import LdsAdapter, { FIELDS } from '../ldsAdapter';

// Shared by the register* (bare and scoped name) and create* tests: only how the test adapter is
// obtained differs.
export function ldsAdapterCases(testAdapter) {
    afterEach(() => {
        document.body.replaceChildren();
    });

    function mount() {
        const elm = createElement('x-lds-adapter', { is: LdsAdapter });
        document.body.appendChild(elm);
        return elm;
    }

    it('emit delivers data to the component', async () => {
        const elm = mount();
        testAdapter.emit({ fields: { Name: { value: 'Acme' } } });
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.data').textContent).toBe('Acme');
        expect(elm.shadowRoot.querySelector('.error')).toBeNull();
    });

    it('error delivers the default LDS error', async () => {
        const elm = mount();
        testAdapter.error();
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.error').textContent).toBe(
            '404 The requested resource does not exist'
        );
        expect(elm.shadowRoot.querySelector('.data')).toBeNull();
    });

    it('emitError delivers an error with the given body and status', async () => {
        const elm = mount();
        testAdapter.emitError({ status: 403, body: [{ message: 'No access' }] });
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.error').textContent).toBe('403 No access');
    });

    it('getLastConfig returns the last config, following the reactive param', async () => {
        const elm = mount();
        // The engine sends a config with reactive ($) params a microtask after connect.
        expect(testAdapter.getLastConfig()).toEqual({});
        await Promise.resolve();
        expect(testAdapter.getLastConfig()).toEqual({ recordId: '001A', fields: FIELDS });

        elm.recordId = '001B';
        await Promise.resolve();
        expect(testAdapter.getLastConfig()).toEqual({ recordId: '001B', fields: FIELDS });
    });
}

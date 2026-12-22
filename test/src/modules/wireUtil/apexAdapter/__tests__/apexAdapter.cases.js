/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { createElement } from 'lwc';
import ApexAdapter from '../apexAdapter';

// Shared by the register* (bare and scoped name) and create* tests: only how the test adapter is
// obtained differs.
export function apexAdapterCases(testAdapter) {
    afterEach(() => {
        document.body.replaceChildren();
    });

    function mount() {
        const elm = createElement('x-apex-adapter', { is: ApexAdapter });
        document.body.appendChild(elm);
        return elm;
    }

    it('emit delivers data to the component', async () => {
        const elm = mount();
        testAdapter.emit([{ Name: 'Ada' }, { Name: 'Grace' }]);
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.data').textContent).toBe('Ada, Grace');
        expect(elm.shadowRoot.querySelector('.error')).toBeNull();
    });

    it('error delivers an error with the given body and status', async () => {
        const elm = mount();
        testAdapter.error({ message: 'Boom' }, 500, 'Internal Server Error');
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.error').textContent).toBe('500 Boom');
        expect(elm.shadowRoot.querySelector('.data')).toBeNull();
    });

    it('emitError delivers the default Apex error', async () => {
        const elm = mount();
        testAdapter.emitError();
        await Promise.resolve();
        expect(elm.shadowRoot.querySelector('.error').textContent).toBe(
            '400 An internal server error has occurred'
        );
    });

    it('getLastConfig returns the last config, following the reactive param', async () => {
        const elm = mount();
        // The engine sends a config with reactive ($) params a microtask after connect.
        expect(testAdapter.getLastConfig()).toEqual({});
        await Promise.resolve();
        expect(testAdapter.getLastConfig()).toEqual({ accountId: '001A' });

        elm.accountId = '001B';
        await Promise.resolve();
        expect(testAdapter.getLastConfig()).toEqual({ accountId: '001B' });
    });
}

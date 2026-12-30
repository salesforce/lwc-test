/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// As in Jest, an Apex method import is one function per local name: the test's `getData` is the
// component's `getData`. wireApexNoComponent.vitest.test.js checks it does not leak to other files.
import { createElement } from 'lwc';
import { vi } from 'vitest';
import { registerApexTestWireAdapter } from '@salesforce/wire-service-jest-util';
import getData from '@salesforce/apex/WireApexController.getData';
import fetchData from '@salesforce/apex/WireApexController.getData';
import WireApex from 'smoke/wireApex';
import { otherMethod } from '../otherMethod';

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
});

it('shares calls between the component and the test import', async () => {
    // Only the preset's @wire setup has called it, as `new getData(callback)`, and that didn't throw.
    expect(getData.mock.calls).toEqual([[expect.any(Function)]]);
    expect(getData.mock.results[0].type).toBe('return');
    getData.mockResolvedValue({ name: 'Acme' });

    const elm = createElement('smoke-wire-apex', { is: WireApex });
    elm.recordId = '001';
    document.body.appendChild(elm);

    await expect(elm.refresh()).resolves.toEqual({ name: 'Acme' });
    expect(getData).toHaveBeenLastCalledWith({ recordId: '001' });
});

it('emits Apex data to the wired component and tracks the reactive config', async () => {
    const adapter = registerApexTestWireAdapter(getData);
    const elm = createElement('smoke-wire-apex', { is: WireApex });
    elm.recordId = '001';
    document.body.appendChild(elm);

    adapter.emit({ name: 'Acme' });
    await Promise.resolve();
    expect(elm.shadowRoot.querySelector('p').textContent).toBe('Acme');
    expect(adapter.getLastConfig()).toEqual({ recordId: '001' });

    elm.recordId = '002';
    await Promise.resolve();
    expect(adapter.getLastConfig()).toEqual({ recordId: '002' });
});

it('gives one function per local name, whichever method it imports', () => {
    expect(global.wireAdaptersRegistryHack.has(getData)).toBe(true);
    expect(otherMethod).toBe(getData);
    expect(fetchData).not.toBe(getData);
    expect(global.wireAdaptersRegistryHack.has(fetchData)).toBe(false);
});

it('keeps that function after resetModules and a fresh import of the component', async () => {
    vi.resetModules();
    const { createElement: freshCreateElement } = await import('lwc');
    const { default: FreshWireApex } = await import('smoke/wireApex');
    expect(FreshWireApex).not.toBe(WireApex);
    // The fresh import also starts a new @wire registry; the fresh component registers getData.
    expect(global.wireAdaptersRegistryHack.size).toBe(1);
    expect(global.wireAdaptersRegistryHack.has(getData)).toBe(true);

    const elm = freshCreateElement('smoke-wire-apex-fresh', { is: FreshWireApex });
    elm.recordId = '003';
    document.body.appendChild(elm);
    await elm.refresh();
    expect(getData).toHaveBeenLastCalledWith({ recordId: '003' });
});

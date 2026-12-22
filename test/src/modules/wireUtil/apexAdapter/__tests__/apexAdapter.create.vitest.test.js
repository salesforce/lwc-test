/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// create* API: the vi.mock factory makes the Apex method itself the test adapter, beating the
// plugin's @salesforce/apex mock. Passing vi.fn() keeps it callable imperatively.
import { vi } from 'vitest';
import getContacts from '@salesforce/apex/ContactController.getContacts';
import { apexAdapterCases } from './apexAdapter.cases';

vi.mock('@salesforce/apex/ContactController.getContacts', async () => {
    const { createApexTestWireAdapter } = await import('@salesforce/wire-service-jest-util');
    return { default: createApexTestWireAdapter(vi.fn()) };
});

it('keeps the Apex method callable imperatively', async () => {
    getContacts.mockResolvedValue([{ Name: 'Ada' }]);
    await expect(getContacts({ accountId: '001A' })).resolves.toEqual([{ Name: 'Ada' }]);
});

apexAdapterCases(getContacts);

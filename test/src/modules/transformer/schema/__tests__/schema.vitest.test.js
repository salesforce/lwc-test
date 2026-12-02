/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { accountName, accountIndustry } from '../schema';

vi.mock('@salesforce/schema/Account.Name', () => ({
    default: { objectApiName: 'Contact', fieldApiName: 'LastName' },
}));

it('returns default value when import is not mocked', () => {
    expect(accountIndustry).toEqual({ objectApiName: 'Account', fieldApiName: 'Industry' });
});

it('returns mocked value when import is mocked', () => {
    expect(accountName).toEqual({ objectApiName: 'Contact', fieldApiName: 'LastName' });
});

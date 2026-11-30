/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import ApexMethod from '@salesforce/apex/FooClass.FooMethod';
import { refreshApex, getSObjectValue } from '@salesforce/apex';
import * as apex from '../apex';

it('re-stubs an apex method without vi.mock', async () => {
    vi.mocked(ApexMethod).mockResolvedValue('mock override');
    await expect(apex.ApexMethod()).resolves.toBe('mock override');
});

it('re-stubs getSObjectValue without vi.mock', () => {
    vi.mocked(getSObjectValue).mockReturnValue('mock override');
    expect(apex.getSObjectValue({}, 'Account.Name')).toBe('mock override');
});

it('does not make refreshApex a spy', () => {
    expect(vi.isMockFunction(refreshApex)).toBe(false);
});

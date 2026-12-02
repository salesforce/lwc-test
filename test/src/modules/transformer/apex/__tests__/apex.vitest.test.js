/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import {
    ApexMethod,
    OtherApexMethod,
    ContinuationMethod,
    refreshApex,
    getSObjectValue,
} from '../apex';

vi.mock('@salesforce/apex/FooClass.FooMethod', () => ({
    default: () => Promise.resolve('mock override'),
}));
vi.mock('@salesforce/apexContinuation/FooClass.ContinuationMethod', () => ({
    default: () => Promise.resolve('mock override'),
}));
vi.mock('@salesforce/apex', async (importOriginal) => ({
    ...(await importOriginal()),
    refreshApex: () => Promise.resolve('mock override'),
}));

it('returns default value when import is not mocked', async () => {
    await expect(OtherApexMethod()).resolves.toBeUndefined();
    expect(vi.isMockFunction(getSObjectValue)).toBe(true);
});

it('returns mocked value when import is mocked', async () => {
    await expect(ApexMethod()).resolves.toBe('mock override');
    await expect(ContinuationMethod()).resolves.toBe('mock override');
    await expect(refreshApex()).resolves.toBe('mock override');
});

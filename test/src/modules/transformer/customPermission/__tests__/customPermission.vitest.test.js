/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { mockedPermission, unmockedPermission } from '../customPermission';

vi.mock('@salesforce/customPermission/mocked', () => ({ default: 'mock override' }));

it('returns default value when import is not mocked', () => {
    expect(unmockedPermission).toBe('unmocked');
});

it('returns mocked value when import is mocked', () => {
    expect(mockedPermission).toBe('mock override');
});

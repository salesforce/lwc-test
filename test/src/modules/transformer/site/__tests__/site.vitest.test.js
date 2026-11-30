/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { siteId, activeLanguages } from '../site';

vi.mock('@salesforce/site/Id', () => ({ default: 'mock override' }));

it('returns default value when import is not mocked', () => {
    expect(activeLanguages).toEqual([{ code: 'en-US', label: 'English (US)' }]);
});

it('returns mocked value when import is mocked', () => {
    expect(siteId).toBe('mock override');
});

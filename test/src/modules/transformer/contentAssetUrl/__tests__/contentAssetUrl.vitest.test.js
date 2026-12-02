/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { mockedContentAssertUrl, unmockedContentAssetUrl } from '../contentAssetUrl';

vi.mock('@salesforce/contentAssetUrl/mocked', () => ({ default: 'mock override' }));

it('returns default value when import is not mocked', () => {
    expect(unmockedContentAssetUrl).toBe('unmocked');
});

it('returns mocked value when import is mocked', () => {
    expect(mockedContentAssertUrl).toBe('mock override');
});

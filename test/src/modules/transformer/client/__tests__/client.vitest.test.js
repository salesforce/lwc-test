/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { formFactor } from '../client';

vi.mock('@salesforce/client/formFactor', () => ({ default: 'Small' }));

it('returns mocked value when import is mocked', () => {
    expect(formFactor).toBe('Small');
});

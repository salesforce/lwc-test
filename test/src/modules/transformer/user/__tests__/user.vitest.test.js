/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { userId, isGuest } from '../user';

const { mockUserId } = vi.hoisted(() => ({ mockUserId: '005000000000000001' }));

vi.mock('@salesforce/user/Id', () => ({ default: mockUserId }));

it('returns default value when import is not mocked', () => {
    expect(isGuest).toBe(false);
});

it('returns mocked value when import is mocked', () => {
    expect(userId).toBe('005000000000000001');
});

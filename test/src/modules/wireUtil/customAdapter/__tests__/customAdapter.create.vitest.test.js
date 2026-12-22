/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// create* API: the vi.mock factory makes the adapter module itself the test adapter. The factory
// can't see top-level imports (it's hoisted), so it imports the util; this one uses the bare name.
import { vi } from 'vitest';
import { getGreeting } from '../adapter';
import { customAdapterCases } from './customAdapter.cases';

vi.mock('../adapter', async () => {
    const { createTestWireAdapter } = await import('wire-service-jest-util');
    return { getGreeting: createTestWireAdapter() };
});

customAdapterCases(getGreeting);

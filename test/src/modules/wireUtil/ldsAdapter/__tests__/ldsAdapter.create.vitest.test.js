/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// create* API: the vi.mock factory makes the adapter module itself the test adapter. vi.hoisted
// loads the util before the hoisted vi.mock runs, so the factory can use it synchronously.
import { vi } from 'vitest';
import { getRecord } from '../recordApi';
import { ldsAdapterCases } from './ldsAdapter.cases';

const { createLdsTestWireAdapter } = await vi.hoisted(() =>
    import('@salesforce/wire-service-jest-util')
);

vi.mock('../recordApi', () => ({ getRecord: createLdsTestWireAdapter(vi.fn()) }));

ldsAdapterCases(getRecord);

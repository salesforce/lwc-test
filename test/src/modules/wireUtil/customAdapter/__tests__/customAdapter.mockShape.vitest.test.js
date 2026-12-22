/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// A jest.mock factory may return the module value itself (e.g. a bare function); a vi.mock factory
// must return the module's exports as an object ({ default: … } or named exports).
import { vi } from 'vitest';

vi.mock('../adapter', () => function getGreeting() {});

it('rejects a vi.mock factory that returns a bare function', async () => {
    await expect(import('../adapter')).rejects.toThrow(
        'is not returning an object. Did you mean to return an object with a "default" key?'
    );
});

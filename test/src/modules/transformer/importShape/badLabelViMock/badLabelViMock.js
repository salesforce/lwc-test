/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// Wrong shape on purpose, in a module that calls vi.mock: the check must still run if Vitest ever
// rewrites imports for vi.mock before it. Only importShape.vitest.test.js loads this module.
import { vi } from 'vitest';
import { foo } from '@salesforce/label/c.foo';

vi.mock('@salesforce/label/c.foo', () => ({ default: 'mocked' }));

export default foo;

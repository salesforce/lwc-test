/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import aliased from '@salesforce/label/c.aliased';
import unaliased from '@salesforce/label/c.unaliased';

it('loads the alias stub instead of the mock', () => {
    expect(aliased).toBe('Hello from the alias stub');
});

it('still mocks @salesforce/* imports that are not aliased', () => {
    expect(unaliased).toBe('c.unaliased');
});

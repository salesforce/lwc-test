/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// Paired with wireApex.vitest.test.js: the shared `getData` is per test file. Each file checks that
// it sees no calls from the other, then leaves its own. Turning isolation off makes one of them fail:
//   npx vitest run --config test/vitest.config.mjs --project 'integration (native shadow)' --no-isolate --no-file-parallelism wireApex.vitest wireApexNoComponent
import getData from '@salesforce/apex/WireApexController.getData';

it('sees no calls or @wire registration from another test file, then leaves its own', () => {
    expect(getData).not.toHaveBeenCalled();
    expect(global.wireAdaptersRegistryHack.has(getData)).toBe(false);

    // No cleanup on purpose.
    getData({ recordId: 'leaked' });
});

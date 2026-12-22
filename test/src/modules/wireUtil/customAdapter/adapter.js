/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

// A custom wire adapter (class form). Tests replace it, so it never emits on its own.
export class getGreeting {
    constructor(dataCallback) {
        this.dataCallback = dataCallback;
    }
    connect() {}
    update() {}
    disconnect() {}
}

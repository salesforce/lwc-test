/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

// Stands in for lightning/uiRecordApi's getRecord: a wire adapter that emits { data, error }.
// Tests replace it, so it never emits on its own.
export class getRecord {
    constructor(dataCallback) {
        this.dataCallback = dataCallback;
    }
    connect() {}
    update() {}
    disconnect() {}
}

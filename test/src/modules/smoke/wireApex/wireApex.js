/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { LightningElement, api, wire } from 'lwc';
import getData from '@salesforce/apex/WireApexController.getData';

export default class WireApex extends LightningElement {
    @api recordId;

    @wire(getData, { recordId: '$recordId' })
    record;

    get name() {
        return this.record && this.record.data ? this.record.data.name : '';
    }

    @api
    refresh() {
        return getData({ recordId: this.recordId });
    }
}

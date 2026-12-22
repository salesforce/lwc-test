/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { LightningElement, api, wire } from 'lwc';
import { getRecord } from './recordApi';

export const FIELDS = ['Account.Name'];

export default class LdsAdapter extends LightningElement {
    @api recordId = '001A';

    @wire(getRecord, { recordId: '$recordId', fields: FIELDS })
    record;

    get name() {
        return this.record?.data?.fields.Name.value;
    }

    get errorText() {
        const { error } = this.record ?? {};
        return error && `${error.status} ${error.body[0].message}`;
    }
}

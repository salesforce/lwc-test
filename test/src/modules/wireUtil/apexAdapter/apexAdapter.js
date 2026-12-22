/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { LightningElement, api, wire } from 'lwc';
import getContacts from '@salesforce/apex/ContactController.getContacts';

export default class ApexAdapter extends LightningElement {
    @api accountId = '001A';

    @wire(getContacts, { accountId: '$accountId' })
    contacts;

    get names() {
        return this.contacts?.data?.map((contact) => contact.Name).join(', ');
    }

    get errorText() {
        const { error } = this.contacts ?? {};
        return error && `${error.status} ${error.body.message}`;
    }
}

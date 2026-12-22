/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { LightningElement, api, wire } from 'lwc';
import { getGreeting } from './adapter';

export default class CustomAdapter extends LightningElement {
    @api name = 'Ada';

    @wire(getGreeting, { name: '$name' })
    greeting;
}

/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// Deprecated register* API, imported by the bare name, as most Core @wire tests do.
import { registerApexTestWireAdapter } from 'wire-service-jest-util';
import getContacts from '@salesforce/apex/ContactController.getContacts';
import { apexAdapterCases } from './apexAdapter.cases';

apexAdapterCases(registerApexTestWireAdapter(getContacts));

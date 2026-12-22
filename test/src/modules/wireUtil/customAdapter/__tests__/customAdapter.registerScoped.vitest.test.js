/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
// Deprecated register* API, imported by the scoped name.
import { registerTestWireAdapter } from '@salesforce/wire-service-jest-util';
import { getGreeting } from '../adapter';
import { customAdapterCases } from './customAdapter.cases';

customAdapterCases(registerTestWireAdapter(getGreeting));

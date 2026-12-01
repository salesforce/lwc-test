/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import * as wireServiceJestUtil from 'wire-service-jest-util';
import * as wireServiceJestUtilPackage from '@salesforce/wire-service-jest-util';
import * as wireService from 'wire-service';
import * as wireServicePackage from '@lwc/wire-service';

it('resolves wire-service-jest-util to @salesforce/wire-service-jest-util', () => {
    expect(wireServiceJestUtil.registerTestWireAdapter).toBeTypeOf('function');
    expect(wireServiceJestUtil).toBe(wireServiceJestUtilPackage);
});

it('resolves wire-service to @lwc/wire-service', () => {
    expect(wireService.register).toBeTypeOf('function');
    expect(wireService).toBe(wireServicePackage);
});

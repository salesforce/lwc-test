/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { vi } from 'vitest';
import { i18nValues } from '../i18n';

vi.mock('@salesforce/i18n/locale', () => ({ default: 'fr-FR' }));

it('returns default value when import is not mocked', () => {
    expect(i18nValues.lang).toBe('en');
});

it('returns mocked value when import is mocked', () => {
    expect(i18nValues.locale).toBe('fr-FR');
});

/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { expect, test } from 'vitest';
import { createElement } from 'lwc';
import Hello from './fixtures/packages/esm-pkg/hello/hello.js';

// Vitest hands a `"type": "module"` package to Node, which can't load a component, unless the preset keeps it.
test('compiles a component from an allowlisted "type": "module" package', () => {
    const element = createElement('x-hello', { is: Hello });
    document.body.appendChild(element);
    expect(element.shadowRoot.querySelector('p').textContent).toBe('c.greeting');
});

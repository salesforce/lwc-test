/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { createElement } from 'lwc';
import StyledLight from '../styledLight';

// Light DOM prints the same in both shadow modes, so unlike serializer/styled this snapshot can
// live in a snapshot file, and that file carries a scope token for the Jest comparison.
it('serializes a light DOM component with scoped CSS', () => {
    const elm = createElement('serializer-component', { is: StyledLight });
    document.body.appendChild(elm);

    expect(elm).toMatchSnapshot();
});

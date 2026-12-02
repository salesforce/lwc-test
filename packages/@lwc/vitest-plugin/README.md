# @lwc/vitest-plugin

Vite/Vitest plugin that mocks `@salesforce/*` scoped imports for LWC unit tests.

It is the Vitest counterpart to the `@salesforce/*` mocking that `@lwc/jest-transformer`
performed under Jest. LWC compilation itself is handled separately by `@lwc/rollup-plugin`.

## Overriding mocks

Each `@salesforce/*` import gets a default value from this plugin. To use a different value in a test file, mock the import with `vi.mock`:

```js
vi.mock('@salesforce/label/c.greeting', () => ({ default: 'Hello' }));
```

This works for every import the plugin mocks. Imports you don't mock keep their default values. No `{ virtual: true }` option is needed, because this plugin already provides the module.

Apex methods (`@salesforce/apex/*` and `@salesforce/apexContinuation/*`) are `vi.fn()` spies that resolve to `undefined`, so you can set a result without `vi.mock`:

```js
import getContacts from '@salesforce/apex/ContactController.getContacts';

vi.mocked(getContacts).mockResolvedValue([]);
```

From `@salesforce/apex`, `getSObjectValue` is a `vi.fn()` spy, but `refreshApex` is a plain function that resolves to `undefined`. To check its calls or change its result, mock the module:

```js
vi.mock('@salesforce/apex', () => ({
    refreshApex: vi.fn(() => Promise.resolve()),
    getSObjectValue: vi.fn(),
}));
```

<!-- TODO: if needed, let vi.mock replace imports that nothing resolves. -->

`vi.mock` can only replace an import that resolves. For `@salesforce/site/*`, this plugin mocks only `Id`, `activeLanguages` and `defaultLanguages`; mocking another key fails with `Failed to resolve import`.

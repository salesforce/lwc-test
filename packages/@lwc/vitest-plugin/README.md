# @lwc/vitest-plugin

Vite/Vitest plugin that mocks `@salesforce/*` scoped imports for LWC unit tests.

It is the Vitest counterpart to the `@salesforce/*` mocking that `@lwc/jest-transformer`
performed under Jest. LWC compilation itself is handled separately by `@lwc/rollup-plugin`.

## Exports

-   `salesforceScopedImports()` mocks the `@salesforce/*` and `@label/` modules that `@lwc/jest-transformer` mocks.
-   `salesforceImportShape()` checks how those modules are imported, as `@lwc/jest-transformer` does:
    -   A mocked module must be imported as a default import, `import foo from '@salesforce/label/c.foo'`. Any other shape (`import { foo }`, `import * as foo`, `import foo, { bar }`, or a bare `import`) fails with Jest's message.
    -   Apex method imports (`@salesforce/apex/*`, `@salesforce/apexContinuation/*`) are not checked. As in Jest, the first local name is bound to the method mock whatever the shape, so `import { getData } from '@salesforce/apex/C.getData'` works.
    -   `export ... from`, dynamic `import()` and bare `@salesforce/apex` named imports are not checked.

`@lwc/vitest-preset` adds both. In a hand-built config, `salesforceImportShape()` must come after `lwc()` from `@lwc/rollup-plugin`, so it sees compiled JavaScript.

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

Apex method spies are shared by local name, as in Jest. Every module in a test file that imports an Apex method as `getContacts` gets the same spy, kept on `globalThis.__lwcJestMock_getContacts` (the global `@lwc/jest-transformer` uses):

-   The test's `getContacts` is the component's, even if the two import different methods. One method imported under two names gives two spies.
-   The spy keeps its calls and results across `vi.resetModules()`. Each test file starts with new spies.
-   A function already on that global when the module loads is used instead, and a `vi.mock` of the method replaces both.

From `@salesforce/apex`, `getSObjectValue` is a `vi.fn()` spy, but `refreshApex` is a plain function that resolves to `undefined`. To check its calls or change its result, mock the module:

```js
vi.mock('@salesforce/apex', () => ({
    refreshApex: vi.fn(() => Promise.resolve()),
    getSObjectValue: vi.fn(),
}));
```

<!-- TODO: if needed, let vi.mock replace imports that nothing resolves. -->

`vi.mock` can only replace an import that resolves. For `@salesforce/site/*`, this plugin mocks only `Id`, `activeLanguages` and `defaultLanguages`; mocking another key fails with `Failed to resolve import`.

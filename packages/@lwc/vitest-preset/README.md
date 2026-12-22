# @lwc/vitest-preset

Vitest configuration and setup for testing Lightning Web Components (LWC). It is the Vitest counterpart to [`@lwc/jest-preset`](https://github.com/salesforce/lwc-test/blob/master/packages/%40lwc/jest-preset/README.md).

`lwcVitestConfig()` returns a Vitest config that:

-   compiles component `.js`, `.ts`, `.html` and `.css` files with `@lwc/rollup-plugin`, using the same compiler options as `@lwc/jest-transformer`
-   mocks `@salesforce/*` scoped imports with `@lwc/vitest-plugin`, and rejects wrong-shaped imports of them with Jest's error
-   runs tests in jsdom at `http://localhost/`, as Jest does
-   loads synthetic shadow DOM, the LWC engine and the custom matchers before each test file

## Usage

### Installation

```shell
yarn add --dev @lwc/vitest-preset vitest jsdom @lwc/engine-dom @lwc/synthetic-shadow @lwc/rollup-plugin @lwc/wire-service
```

-   Install `@lwc/rollup-plugin` at the same version as `@lwc/engine-dom`. Otherwise the engine warns that components were compiled by a different compiler version.
-   `@lwc/rollup-plugin` looks up `@lwc/wire-service` whenever it resolves a namespace import such as `x/child`, so install it even if you don't use it.
-   Requires Node 20+, Vitest 4.1+ and LWC 9.1.1+.

### Configuration

Create a `vitest.config.mjs`:

```js
import { defineConfig } from 'vitest/config';
import { lwcVitestConfig } from '@lwc/vitest-preset';

export default defineConfig(lwcVitestConfig(import.meta.url));
```

`import.meta.url` makes the config's directory the project root. Tests are picked up from `**/__tests__/**/*.vitest.test.{js,ts}`.

Each test file runs in its own forked process with a fresh module registry (`pool: 'forks'`, `isolate: true`), as in Jest.

Setting `isolate: false` (or a pool other than `forks`) in your config overrides this and is **not supported**: module state such as synthetic shadow and the `@wire` registry would leak between files.

The preset resolves `lwc` to its own wrapper around `@lwc/engine-dom`, which lets [`@salesforce/wire-service-jest-util`](https://github.com/salesforce/wire-service-jest-util) control `@wire` adapters. Pointing `lwc` somewhere else in your config, for example with `resolve.alias`, replaces that wrapper and is **not supported**: tests that use wire-service-jest-util fail.

Namespace imports (`import Child from 'x/child'`, or `<x-child>` in a template) are resolved with the standard LWC module config. Point it at your components in an `lwc.config.json` next to the Vitest config, or in an `lwc` key in `package.json`:

```json
{
    "modules": [{ "dir": "src/modules" }]
}
```

This replaces the namespace entries, such as `'^c/(.+)$'`, of the `moduleNameMapper` used with `@lwc/jest-preset`. For other entries, use the [`moduleNameMapper`](#modulenamemapper) option.

#### nativeShadow

Tests run with synthetic shadow DOM by default. To use native shadow DOM instead:

```js
export default defineConfig(lwcVitestConfig(import.meta.url, { nativeShadow: true }));
```

Tests can read the mode with `inject('lwcNativeShadow')` from `vitest`. There is no `global['lwc-jest']` under Vitest.

To run the same tests in both modes, add one project per mode. Each project needs a unique name:

```js
import { defineConfig } from 'vitest/config';
import { lwcVitestConfig } from '@lwc/vitest-preset';

function project(nativeShadow) {
    const config = lwcVitestConfig(import.meta.url, { nativeShadow });
    config.test.name = nativeShadow ? 'native shadow' : 'synthetic shadow';
    return config;
}

export default defineConfig({
    test: { projects: [project(false), project(true)] },
});
```

#### moduleNameMapper

Maps imports the way Jest's [`moduleNameMapper`](https://jestjs.io/docs/configuration#modulenamemapper-objectstring-string--arraystring) does, so stubs set up for Jest keep working:

```js
export default defineConfig(
    lwcVitestConfig(import.meta.url, {
        moduleNameMapper: {
            '^lightning/(.+)$': '<rootDir>/stubs/lightning/$1/$1',
        },
    })
);
```

The rules are Jest's:

-   Keys are regular expressions. They match anywhere in the import specifier unless anchored with `^` and `$`.
-   The first key that matches, in the order written, wins. If none of its targets exist, the import fails; later keys aren't tried.
-   The target replaces the whole specifier, with `$1`, `$2` and so on filled in from the key's capture groups.
-   `<rootDir>` is the directory of the Vitest config.
-   An array target uses the first path that exists.

Mapped imports are resolved before the `@salesforce/*` mocks, so a mapped `@salesforce/*` import loads your module, not the mock.

Vite's `resolve.alias` can't express these rules: a regular-expression alias replaces only the part of the specifier that matched. For example, `'^@salesforce/label/'` aliased to a file leaves the label name stuck to the end of the file's path.

Imports made from inside a dependency that Vitest externalizes (runs in Node without transforming it) aren't mapped. To map them, add the package to `test.server.deps.inline`.

The plugin behind this option is exported as `lwcModuleNameMapper({ moduleNameMapper, rootDir })`, for configs that build their own plugin list. Put it before `salesforceScopedImports()` from `@lwc/vitest-plugin`, or the mocks claim mapped `@salesforce/*` imports first.

#### transformIgnorePatterns

Files under `node_modules` aren't compiled by default. To compile a package that ships LWC components, such as `lightning-components-stubs`, list what to skip the way Jest's [`transformIgnorePatterns`](https://jestjs.io/docs/configuration#transformignorepatterns-arraystring) does, and leave that package out:

```js
export default defineConfig(
    lwcVitestConfig(import.meta.url, {
        transformIgnorePatterns: ['/node_modules/(?!lightning-components-stubs/)'],
    })
);
```

The rules are Jest's:

-   Patterns are regular expressions. A file whose absolute path matches any of them isn't compiled.
-   The list replaces the default, which skips `node_modules` and Yarn's `.pnp.*` files. An empty list compiles every file.
-   `<rootDir>` is the directory of the Vitest config.
-   Only `.js`, `.ts`, `.html` and `.css` files are compiled.

The files this option compiles always run through Vite, even in a package Vitest would otherwise leave to Node, such as one with `"type": "module"`. So the `@salesforce/*` mocks, `moduleNameMapper` and the `lwc` import work inside them as they do in tests.

### Custom matchers

`expect().toThrowInConnectedCallback()` and its alias `toThrowErrorInConnectedCallback()` are registered automatically and typed for TypeScript. They behave as they do in [`@lwc/jest-preset`](https://github.com/salesforce/lwc-test/blob/master/packages/%40lwc/jest-preset/README.md#custom-matchers).

### Snapshots

<!-- TODO: if Jest is deprecated, update this section for the @lwc/jest-serializer replacement. -->

Snapshots go through [`@lwc/jest-serializer`](https://github.com/salesforce/lwc-test/blob/master/packages/%40lwc/jest-serializer), as with `@lwc/jest-preset`. An element prints its shadow tree under `#shadow-root(open)`, and CSS scope tokens print as `__lwc_scope_token__`.

-   Vitest writes `__snapshots__/<file>.vitest.test.js.snap` with its own header, so Jest and Vitest keep separate snapshot files. The bodies match Jest's.
-   Snapshot names differ inside `describe` blocks: Vitest writes `outer > inner 1` where Jest writes `outer inner 1`. So don't copy a Jest snapshot file to start a Vitest one; let Vitest write its own.
-   With `projects` for both shadow modes, both projects share one snapshot file. Where the output differs by shadow mode, branch on `inject('lwcNativeShadow')` and use inline snapshots.
-   The serializer's `jest` peer dependency is optional, so installing the preset doesn't install Jest.

#### Creating and updating snapshots

-   The first run of a new `toMatchSnapshot()` writes the snapshot and passes. Commit the new `.snap` file.
-   When `CI` is set, a missing snapshot fails instead and nothing is written. Vitest reports it as `` Snapshot `<name> 1` mismatched ``.
-   Vitest treats any non-empty `CI` as set, including `CI=false` and `CI=0`, and also detects CI services from their own variables, such as `GITHUB_ACTIONS`. Jest treats `CI=false` as not set. To run outside CI mode, unset `CI` instead.
-   After an intended change, update snapshots with `npx vitest run -u`. This also updates inline snapshots and drops entries for tests that no longer exist, and it works when `CI` is set.

Under Bazel with [`rules_vitest`](https://github.com/fremtind/rules_vitest) and `snapshots = True`:

-   `bazel test` never writes snapshots back to your source tree. Bazel doesn't pass your shell's variables into tests, so set `CI` in the target's `env` (or with `--test_env=CI=true`). Otherwise Vitest writes a missing snapshot instead of failing the test, and Bazel throws the file away.
-   `bazel run //<package>:<target>_update_snapshots` updates the snapshots in your source tree, like `vitest run -u`. `<target>` is a `vitest_test`; a `test_suite` has no update target.
-   The `rules_vitest` docs say the update target only updates `__snapshots__` folders that already exist. Because the update run writes into your source tree, it can still create the folder for a test's first snapshot; in Salesforce Core it does. If yours doesn't, create an empty `__snapshots__` folder next to the test file and run the update target again. Creating the folder first is always safe.

## Migrating `@wire` tests from Jest

[`@salesforce/wire-service-jest-util`](https://github.com/salesforce/wire-service-jest-util) works unchanged: import it as `@salesforce/wire-service-jest-util` or `wire-service-jest-util`, and use either the `register*TestWireAdapter` or the `create*TestWireAdapter` functions. What changes in the test:

-   Rename `<name>.test.js` to `<name>.vitest.test.js`.
-   Every `jest.*` call becomes `vi.*`: `jest.fn()` becomes `vi.fn()`, `jest.mock()` becomes `vi.mock()`, `jest.spyOn()` becomes `vi.spyOn()`. Import `vi` from `vitest`. `jest.requireActual()` becomes `await vi.importActual()`, which is async.
-   In a `vi.mock` factory, use `await import()` inside an `async` factory, or load the module in `vi.hoisted()`, instead of `require()`. `require()` doesn't see the preset's aliases, so `require('wire-service-jest-util')` fails with `Cannot find module`.
-   A `vi.mock` factory must return the module's exports as an object: `{ default: … }` for a default export, or the named exports. A `jest.mock` factory that returns a function, as the default export, fails with `vi.mock(…) is not returning an object`.
-   `vi.mock` has no `{ virtual: true }`. Every mocked import must resolve, or the test file fails with `Failed to resolve import`. Map an import that doesn't resolve to a stub file with [`moduleNameMapper`](#modulenamemapper), and `vi.mock` it as before.
-   `jest` isn't defined under Vitest, so stubs that call `jest.fn()`, such as `jest-modules` stubs, fail with `jest is not defined`.

A test with a reactive (`$`) config param gets its first config a microtask after the component connects, under both runners. So `await Promise.resolve()` before checking `getLastConfig()`.

`register*TestWireAdapter` needs no change. It is deprecated and logs a `console.warn` on each call, under both runners; prefer `create*TestWireAdapter` in new tests. For example, for an Apex method:

```js
import { createElement } from 'lwc';
import { registerApexTestWireAdapter } from '@salesforce/wire-service-jest-util';
import getContacts from '@salesforce/apex/ContactController.getContacts';
import ContactList from 'c/contactList';

const getContactsAdapter = registerApexTestWireAdapter(getContacts);

it('renders contacts', async () => {
    const elm = createElement('c-contact-list', { is: ContactList });
    document.body.appendChild(elm);
    getContactsAdapter.emit([{ Name: 'Ada' }]);
    await Promise.resolve();
    // …
});
```

With `create*TestWireAdapter`, only the mock changes. A custom adapter, before and after:

```js
// Jest
jest.mock('c/greetingApi', () => {
    const { createTestWireAdapter } = require('@salesforce/wire-service-jest-util');
    return { getGreeting: createTestWireAdapter() };
});

// Vitest
vi.mock('c/greetingApi', async () => {
    const { createTestWireAdapter } = await import('@salesforce/wire-service-jest-util');
    return { getGreeting: createTestWireAdapter() };
});
```

An Apex method (a default export):

```js
// Jest
jest.mock(
    '@salesforce/apex/ContactController.getContacts',
    () => {
        const { createApexTestWireAdapter } = require('@salesforce/wire-service-jest-util');
        return { default: createApexTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);

// Vitest: @salesforce/apex/* always resolves, so no stub is needed
vi.mock('@salesforce/apex/ContactController.getContacts', async () => {
    const { createApexTestWireAdapter } = await import('@salesforce/wire-service-jest-util');
    return { default: createApexTestWireAdapter(vi.fn()) };
});
```

An LDS adapter, here with `vi.hoisted()` so the factory stays synchronous:

```js
// Jest
jest.mock(
    'lightning/uiRecordApi',
    () => {
        const { createLdsTestWireAdapter } = require('@salesforce/wire-service-jest-util');
        return { getRecord: createLdsTestWireAdapter(jest.fn()) };
    },
    { virtual: true }
);

// Vitest: lightning/uiRecordApi must resolve, so map it to a stub with moduleNameMapper
const { createLdsTestWireAdapter } = await vi.hoisted(() =>
    import('@salesforce/wire-service-jest-util')
);
vi.mock('lightning/uiRecordApi', () => ({ getRecord: createLdsTestWireAdapter(vi.fn()) }));
```

## Differences from `@lwc/jest-preset`

-   **No SSR preset.** There is no counterpart to `@lwc/jest-preset/ssr`.
-   **`import.meta` is not rewritten.** `@lwc/jest-transformer` turns every `import.meta.env.X` into a boolean. Vitest keeps the real `import.meta`. See [`import.meta`](#importmeta).
-   **A broken mapping fails the import.** If no target of a matching `moduleNameMapper` key exists, the import fails. Under Jest, `@lwc/jest-transformer` wraps the `@salesforce/*` imports it mocks in a try/catch, so a broken mapping for one of them quietly falls back to the default mock.

### `import.meta`

Under Jest, `import.meta.env.X` is `true` only when `process.env.X` matches `/true/i`, and `import.meta.url` is `undefined`. Under Vitest, `DEV` is `true`, `PROD` is `false`, `SSR` is `false` (`true` in a `node` environment), `MODE` is `'test'`, any other key is the raw `process.env` string, and `import.meta.url` is the module's `file://` URL. So string comparisons such as `import.meta.env.X === 'false'` behave differently.

Both runners read `process.env` when the code runs, but they convert `SSR` differently:

| `process.env.SSR`                 | Jest    | Vitest  |
| --------------------------------- | ------- | ------- |
| `'true'`                          | `true`  | `true`  |
| `'1'`                             | `false` | `true`  |
| `'false'`, `false` or `undefined` | `false` | `true`  |
| `''` or deleted                   | `false` | `false` |

-   To turn SSR on in a test, use `vi.stubEnv('SSR', true)` and undo it with `vi.unstubAllEnvs()`. Setting `process.env.SSR = 'true'` and then `delete process.env.SSR` also works, under both runners.
-   Never turn SSR off with `'false'`, `false` or `undefined`. Vitest reads all three as `true`.
-   Don't set `SSR` in `test.env`. Vitest resets it from the test environment when the worker starts. Set it in a setup file instead. Use a setup file too when a module reads `import.meta.env.SSR` at the top level, because the value is captured when the module is imported.
-   Jest only rewrites dot access (`import.meta.env.X`). Computed access, optional chaining and destructuring only work under Vitest.

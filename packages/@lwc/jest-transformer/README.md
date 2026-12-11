# @lwc/jest-transformer

Compile Lightning web components for [Jest](https://facebook.github.io/jest/) tests.

## About Jest Transformers

[Jest transformers](https://jestjs.io/docs/en/configuration#transform-object-string-string) modify source files in preparation for tests based on regular expressions. See Jest docs for more information.

The transformer modules in this package allow LWC developers to test components that reference `@salesforce` modules by transforming those `import` statements into assignment statements that work outside of a Salesforce application container.

## Installation

`yarn add -D @lwc/jest-transformer`

## Usage

Update your `jest` config to point the transformer to this package:

```json
{
    "jest": {
        "moduleFileExtensions": ["js", "html"],
        "transform": {
            "^.+\\.(js|html|css)$": "@lwc/jest-transformer"
        }
    }
}
```

### SSR Transformer

For SSR testing, use the new transformer `@lwc/jest-transformer/ssr`, which compiles components to generate the compiled artifact used for SSR rendering.

### SWC compiler (opt-in)

The transformer compiles each file twice: first with the LWC compiler, then with Babel, to replace `@salesforce` imports and `import.meta`, convert ES modules to CommonJS, and hoist `jest.mock()` calls. Set `compiler` to `"swc"` to do the second step with [SWC](https://swc.rs/) instead, which is faster. The default stays `"babel"`.

Install `@swc/core`:

```sh
yarn add -D @swc/core
```

Then pass the option in the transform entry. It works the same for `@lwc/jest-transformer/ssr`:

```json
{
    "jest": {
        "transform": {
            "^.+\\.(js|html|css)$": ["@lwc/jest-transformer", { "compiler": "swc" }]
        }
    }
}
```

The SWC output aims to behave as the Babel output does: the same `@salesforce` fallbacks, exports that a test can reassign or spy on, `undefined` for an export read before its declaration runs, and `jest.mock()` factories that can use a top-level `const` declared below them.

Known differences from Babel:

-   Babel rejects a `jest.mock()` factory that uses an out-of-scope variable. SWC does not.
-   SWC moves only a top-level `const` above `jest.mock()`. Babel also moves a `let` or `var` that is never reassigned, and does the same inside blocks.
-   SWC hoists `jest.mock()` only on `jest` itself. With `import { jest as j } from '@jest/globals'`, `j.mock()` is not hoisted.
-   SWC does not rewrite `import.meta` when a comment is inside it, such as `import.meta./* note */url`.
-   Coverage totals leave out the code that the compiler generates. Babel counts some of its generated code, such as `_interopRequireDefault`, so coverage percentages can shift slightly with SWC.

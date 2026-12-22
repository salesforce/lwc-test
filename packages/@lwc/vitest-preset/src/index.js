/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import lwc from '@lwc/rollup-plugin';
import { salesforceImportShape, salesforceScopedImports } from '@lwc/vitest-plugin';
import { compileExcludeFor, compileInlineFor } from './compile-exclude.js';
import { lwcModuleNameMapper } from './module-name-mapper.js';
import { forPrivateMethods } from './private-methods.js';
import { lwcKnownScopeTokens } from './scope-tokens.js';
import { lwcTypeScript } from './typescript.js';

const require = createRequire(import.meta.url);

// Print LWC compiler diagnostics in jest-transformer's `[LWC Warn](<file>): <message>` format;
// the plugin's own string warnings still go through Vite's logger.
function formatLwcWarnings(plugin) {
    const { transform } = plugin;
    return {
        ...plugin,
        transform(src, id) {
            const ctx = Object.create(this);
            ctx.warn = (log) => {
                if (!log?.pluginCode) {
                    return this.warn(log);
                }
                const message = log.message.replace(/^@lwc\/rollup-plugin: /, '');
                console.warn(`\x1b[33m[LWC Warn]\x1b[0m(${id.split('?')[0]}): ${message}`);
            };
            return transform.call(ctx, src, id);
        },
    };
}

// Vitest blanks every `.css` module and Vite's CSS pipeline would replace LWC's stylesheet output,
// so suffix resolved stylesheet ids to hide them from both; bypassViteCss strips it for LWC.
const CSS_ID = /\.css(?=$|\?)/;
const CSS_SUFFIX = '.lwc.js';
const tagCss = (id) => id.replace(CSS_ID, `.css${CSS_SUFFIX}`);
const untagCss = (id) => id.replace(`.css${CSS_SUFFIX}`, '.css');
function lwcStylesheetIds() {
    return {
        name: 'lwc-stylesheet-ids',
        enforce: 'pre',
        async resolveId(source, importer, options) {
            const resolved = await this.resolve(source, importer && untagCss(importer), {
                ...options,
                skipSelf: true,
            });
            return resolved && CSS_ID.test(resolved.id)
                ? { ...resolved, id: tagCss(resolved.id) }
                : resolved;
        },
        // The watcher reports the real .css path, but the module graph holds the tagged id.
        configureVitest({ vitest }) {
            const { watcher } = vitest.vite;
            watcher.on(
                'change',
                (file) => CSS_ID.test(file) && watcher.emit('change', tagCss(file))
            );
        },
    };
}
function bypassViteCss(plugin) {
    const { load, transform } = plugin;
    return {
        ...plugin,
        load(id) {
            return load.call(this, untagCss(id));
        },
        transform(src, id) {
            return transform.call(this, src, untagCss(id));
        },
    };
}

// Compile every file as namespace `x`, name `test`, so tag names and scope tokens ignore the folder path.
// @lwc/rollup-plugin and lwcKnownScopeTokens both read the name from the `specifier` id query.
function fixedComponentNames(plugin) {
    const { transform } = plugin;
    return {
        ...plugin,
        transform(src, id) {
            const [file, query] = id.split('?', 2);
            const params = new URLSearchParams(query);
            params.set('specifier', 'x/test');
            return transform.call(this, src, `${file}?${params}`);
        },
    };
}

// Parity with jest-preset's coveragePathIgnorePatterns. Vitest reads coverage only from the root
// config, so append to it from a hook; that also covers configs that nest this in `projects`.
const coverageExclude = ['**/*.css', '**/*.html'];
function lwcCoverageExclude() {
    return {
        name: 'lwc-coverage-exclude',
        configureVitest({ vitest }) {
            const { exclude } = vitest.config.coverage;
            exclude.push(...coverageExclude.filter((glob) => !exclude.includes(glob)));
        },
    };
}

// Merging configs turns a user's `inline: true` plus our list into `[true]`, which crashes Vitest. So add
// ours to the merged config, as Vitest adds its own, and skip it if `true` already sends everything to Vite.
function lwcCompileInline(inline) {
    return {
        name: 'lwc-compile-inline',
        // 'pre': Vitest copies the test config in a normal-order configResolved.
        configResolved: {
            order: 'pre',
            handler({ test }) {
                if (!inline.length) {
                    return;
                }
                const deps = ((test.server ??= {}).deps ??= {});
                if (deps.inline !== true) {
                    (deps.inline ??= []).push(...inline);
                }
            },
        },
    };
}

// Vitest config factory for LWC. Call as `lwcVitestConfig(import.meta.url)` from a vitest.config.
// `nativeShadow: true` skips synthetic-shadow (Jest's `globals['lwc-jest'].nativeShadow`).
// `moduleNameMapper` takes Jest's moduleNameMapper rules; `<rootDir>` is the config's directory.
// `transformIgnorePatterns` takes Jest's transformIgnorePatterns, `<rootDir>` included.
export function lwcVitestConfig(
    importMetaUrl,
    { nativeShadow = false, moduleNameMapper = {}, transformIgnorePatterns } = {}
) {
    const rootDir = fileURLToPath(new URL('.', importMetaUrl));
    // Compiler options mirroring the jest-transformer config for parity.
    // rootDir is mandatory: buildStart crashes without it under Vitest (no rollup input).
    const compilerOptions = {
        rootDir,
        sourcemap: true,
        dynamicImports: { strictSpecifier: false },
        enableDynamicComponents: true,
        enableLwcOn: true,
    };
    // Compile test files too, as Jest does: they can define inline components with decorators.
    const compileExclude = compileExcludeFor(transformIgnorePatterns, rootDir);
    // enablePrivateMethods is per-namespace in Jest (lightning/interop only), but the plugin
    // exposes only a global flag, so split compilation into two path-scoped instances.
    const compiler = (enablePrivateMethods) =>
        bypassViteCss(
            formatLwcWarnings(
                fixedComponentNames(
                    forPrivateMethods(
                        lwc({ ...compilerOptions, exclude: compileExclude, enablePrivateMethods }),
                        enablePrivateMethods
                    )
                )
            )
        );
    return {
        root: rootDir,
        // Vite's built-in .ts transform lowers LWC decorators; lwcTypeScript() strips types instead.
        // esbuild runs it on Vite 6/7, Oxc on Vite 8, so turn off both.
        esbuild: false,
        oxc: false,
        plugins: [
            lwcCoverageExclude(),
            lwcCompileInline(compileInlineFor(transformIgnorePatterns, rootDir)),
            lwcStylesheetIds(),
            // Before the @salesforce/* mocks, which would otherwise claim a mapped specifier first.
            lwcModuleNameMapper({ moduleNameMapper, rootDir }),
            salesforceScopedImports(),
            lwcTypeScript({ exclude: compileExclude }),
            // Compile .js/.html/.css LWC bundles (replaces @lwc/jest-transformer's compile job).
            compiler(true),
            compiler(false),
            // After compilation; replaces jest-transformer's addKnownScopeToken append.
            fixedComponentNames(lwcKnownScopeTokens({ exclude: compileExclude })),
            // After the compilers, so it sees plain JS, and before vitest:mocks and import analysis rewrite
            // imports. It skips .html and lwcKnownScopeTokens only takes .html, so their order is free.
            salesforceImportShape(),
        ],
        // The bare names @lwc/jest-resolver allowlists; `lwc` goes to the engine via the @wire trap.
        // `wire-service` needs no alias: the rollup-plugin's default modules resolve it.
        resolve: {
            alias: {
                lwc: fileURLToPath(new URL('./lwc.js', import.meta.url)),
                'wire-service-jest-util': '@salesforce/wire-service-jest-util',
            },
        },
        test: {
            environment: 'jsdom',
            // Match Jest's jsdom URL (Vitest defaults to http://localhost:3000).
            environmentOptions: { jsdom: { url: 'http://localhost/' } },
            // Read by setup.js via inject().
            provide: { lwcNativeShadow: nativeShadow },
            globals: true,
            include: ['**/__tests__/**/*.vitest.test.{js,ts}'],
            setupFiles: ['@lwc/vitest-preset/setup'],
            // TODO: if Jest is deprecated, replace @lwc/jest-serializer with our own serializer.
            // Print LWC elements as @lwc/jest-preset does (#shadow-root, __lwc_scope_token__). Resolve
            // it here: Vitest resolves a bare name from `root`, which may not see the preset's copy.
            snapshotSerializers: [require.resolve('@lwc/jest-serializer')],
            // Setup order is load-bearing (polyfill -> synthetic-shadow -> engine -> flag); run in order.
            sequence: { setupFiles: 'list' },
            // Jest runs each test file in its own worker with a fresh module registry, and LWC tests
            // rely on it (synthetic-shadow patches globals once per load; the @wire registry is module state).
            // These are Vitest 4's defaults; pin them so a package config or a future default can't change them.
            pool: 'forks',
            isolate: true,
        },
    };
}

// For configs that build their own plugin list; put it before salesforceScopedImports().
export { lwcModuleNameMapper };
export default lwcVitestConfig;

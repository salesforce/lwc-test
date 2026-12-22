/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

// Like jest-preset's `transform`, compile only .js/.ts/.html/.css; Vite handles the rest (e.g. JSON).
const NOT_COMPILED_EXTENSION = /(?<!\.(?:js|ts|html|css))$/;

// As in Jest: <rootDir> is replaced as text and the patterns are joined into one regex. Ids use `/` on
// every OS, so write the folder that way too; Windows gives `C:\proj\`, and `\p` would be a regex escape.
function ignoredSource(transformIgnorePatterns, rootDir) {
    const root = rootDir.replaceAll('\\', '/').replace(/\/$/, '');
    return transformIgnorePatterns
        .map((pattern) => pattern.replaceAll('<rootDir>', root))
        .join('|');
}

// Jest's default; `.pnp.*` is Yarn's Plug'n'Play loader, which breaks if compiled.
const JEST_DEFAULT_IGNORE = ['/node_modules/', '\\.pnp\\.[^\\/]+$'];

// What the LWC compile skips. Jest's transformIgnorePatterns replace the default; an empty list skips none.
export function compileExcludeFor(transformIgnorePatterns, rootDir) {
    const patterns = transformIgnorePatterns ?? JEST_DEFAULT_IGNORE;
    if (patterns.length === 0) {
        return [NOT_COMPILED_EXTENSION];
    }
    return [new RegExp(ignoredSource(patterns, rootDir)), NOT_COMPILED_EXTENSION];
}

// Vitest leaves packages Node can load (`"type": "module"`, CommonJS) to Node, skipping the compile,
// so keep every file Jest would compile in Vitest: not ignored, with a compiled extension.
export function compileInlineFor(transformIgnorePatterns, rootDir) {
    if (!transformIgnorePatterns) {
        return [];
    }
    const notIgnored = transformIgnorePatterns.length
        ? `(?![\\s\\S]*?(?:${ignoredSource(transformIgnorePatterns, rootDir)}))`
        : '';
    return [new RegExp(`^${notIgnored}[\\s\\S]*\\.(?:js|ts|html|css)$`)];
}

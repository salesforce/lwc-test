/*
 * Copyright (c) 2026, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */

/*
 * node:test in .mjs so Jest and the publish glob skip it; run: node --test <this file>.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const repoRoot = fileURLToPath(new URL('../../../../../', import.meta.url));
const modulesDir = path.join(repoRoot, 'test/src/modules');

// A .snap file is a script of `exports[name] = body;` lines; the header is a comment.
function readSnapshots(file) {
    const exports = {};
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), { exports });
    return exports;
}

describe('Vitest snapshots match Jest', () => {
    // Every committed Vitest snapshot file, paired with its Jest twin in the same folder.
    const pairs = fs
        .readdirSync(modulesDir, { recursive: true })
        .filter((file) => /[\\/]__snapshots__[\\/][^\\/]+\.vitest\.test\.[jt]s\.snap$/.test(file))
        .sort()
        .map((file) => {
            const vitest = path.join(modulesDir, file);
            const twins = ['spec', 'test'].map((kind) =>
                vitest.replace(/\.vitest\.test\.([jt]s)\.snap$/, `.${kind}.$1.snap`)
            );
            return { name: file, vitest, jest: twins.find((twin) => fs.existsSync(twin)) };
        });

    for (const { name, vitest, jest } of pairs) {
        test(name, () => {
            assert.ok(jest, `no Jest twin (.spec or .test) next to ${name}`);
            // Vitest joins describe and test names with ' > ', Jest with a space.
            const vitestSnapshots = Object.fromEntries(
                Object.entries(readSnapshots(vitest)).map(([key, body]) => [
                    key.replaceAll(' > ', ' '),
                    body,
                ])
            );
            assert.deepEqual(vitestSnapshots, readSnapshots(jest));
        });
    }

    test('include a scope token', () => {
        // Otherwise the comparison says nothing about scope tokens.
        const bodies = pairs.flatMap(({ vitest }) => Object.values(readSnapshots(vitest)));
        assert.ok(bodies.some((body) => body.includes('__lwc_scope_token__')));
    });
});

describe('a missing snapshot', () => {
    // A copy of serializer/styledLight in a temp folder, with no snapshot, run through the preset.
    const fixture = path.join(modulesDir, 'serializer/styledLight');
    const committed = path.join(fixture, '__tests__/__snapshots__/styledLight.vitest.test.js.snap');
    const vitestCli = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
    let dir;

    before(() => {
        // realpath: on macOS the temp folder is behind a symlink, which Vitest resolves.
        dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lwc-vitest-snapshots-')));
        // The project resolves lwc, vitest and the preset from this repo's node_modules.
        fs.symlinkSync(path.join(repoRoot, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
        fs.writeFileSync(
            path.join(dir, 'vitest.config.mjs'),
            [
                `import { lwcVitestConfig } from ${JSON.stringify(
                    pathToFileURL(path.join(repoRoot, 'packages/@lwc/vitest-preset/src/index.js'))
                        .href
                )};`,
                'const config = lwcVitestConfig(import.meta.url);',
                // Keep Vitest's cache out of the linked node_modules.
                "config.cacheDir = '.vite';",
                // The workspace packages (serializer, preset) resolve to this repo, outside the
                // project root, so let Vite load files from there. A real install keeps them inside.
                `config.server = { fs: { allow: [${JSON.stringify(repoRoot)}, ${JSON.stringify(
                    dir
                )}] } };`,
                'export default config;',
            ].join('\n')
        );
    });

    after(() => fs.rmSync(dir, { recursive: true, force: true }));

    // Copy the fixture, without its snapshot, into a fresh project folder and run Vitest there.
    function runFromClean(name, extraEnv) {
        const project = path.join(dir, name);
        fs.cpSync(fixture, path.join(project, 'styledLight'), {
            recursive: true,
            filter: (src) => path.basename(src) !== '__snapshots__' && !src.endsWith('.spec.js'),
        });
        const env = { ...process.env, NO_COLOR: '1', ...extraEnv };
        // Vitest counts any non-empty CI (even 'false') and a GITHUB_ACTIONS variable as CI.
        for (const key of ['CI', 'GITHUB_ACTIONS', 'UPDATE_SNAPSHOT']) {
            if (!(key in extraEnv)) delete env[key];
        }
        const result = spawnSync(
            process.execPath,
            [vitestCli, 'run', '--config', path.join(dir, 'vitest.config.mjs'), project],
            { cwd: dir, env, encoding: 'utf8' }
        );
        const snapshot = path.join(
            project,
            'styledLight/__tests__/__snapshots__/styledLight.vitest.test.js.snap'
        );
        return { ...result, output: result.stdout + result.stderr, snapshot };
    }

    test('is written and passes outside CI, matching the committed one', () => {
        const run = runFromClean('local', {});
        assert.equal(run.status, 0, run.output);
        assert.match(run.output, /Snapshots\s+1 written/);
        // Same bytes from another folder: nothing in the snapshot depends on where it ran.
        assert.equal(fs.readFileSync(run.snapshot, 'utf8'), fs.readFileSync(committed, 'utf8'));
    });

    test('fails under CI and is not written', () => {
        const run = runFromClean('ci', { CI: 'true' });
        assert.equal(run.status, 1, run.output);
        // Vitest reports a missing snapshot under CI as "mismatched".
        assert.match(
            run.output,
            /Snapshot `serializes a light DOM component with scoped CSS 1` mismatched/
        );
        assert.equal(fs.existsSync(run.snapshot), false);
    });
});

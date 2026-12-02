import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { lwcVitestConfig } from '@lwc/vitest-preset';

// Integration projects: mount real components under src/modules through the LWC preset in
// both shadow modes (the Vitest parallel to the `integration` projects in jest.config.js).
function integration({ nativeShadow }) {
    const config = lwcVitestConfig(import.meta.url, {
        nativeShadow,
        // For resolver/moduleNameMapper. The first target doesn't exist: an array target uses the
        // first path that exists.
        moduleNameMapper: {
            // As in jest.config.js: smoke/<name> is src/modules/smoke/<name>/<name>.
            '^smoke/(.+)$': '<rootDir>/src/modules/smoke/$1/$1',
            '^@salesforce/label/mapped\\.(.+)$': [
                '<rootDir>/src/modules/resolver/moduleNameMapper/missing/$1',
                '<rootDir>/src/modules/resolver/moduleNameMapper/labels/$1',
            ],
        },
    });
    // For resolver/alias: a resolve.alias to a stub file beats the @salesforce/* mocks.
    config.resolve.alias['@salesforce/label/c.aliased'] = fileURLToPath(
        new URL('./src/modules/resolver/alias/labels/aliased.js', import.meta.url)
    );
    config.test.name = `integration (${nativeShadow ? 'native' : 'synthetic'} shadow)`;
    return config;
}

export default defineConfig({
    test: {
        projects: [integration({ nativeShadow: false }), integration({ nativeShadow: true })],
    },
});

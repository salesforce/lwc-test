/*
 * Copyright (c) 2018, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
function unitTest({ nativeShadow }) {
    return {
        displayName: {
            name: `unit (${nativeShadow ? 'native' : 'synthetic'} shadow)`,
            color: nativeShadow ? 'blue' : 'cyan',
        },

        rootDir: '<rootDir>/packages',
        testMatch: ['**/__tests__/**/?(*.)(test).js'],

        globals: {
            'lwc-jest': {
                nativeShadow,
            },
        },
    };
}

function integration({ nativeShadow }) {
    return {
        displayName: {
            name: `integration (${nativeShadow ? 'native' : 'synthetic'} shadow)`,
            color: nativeShadow ? 'blue' : 'cyan',
        },

        rootDir: '<rootDir>/test',
        preset: '@lwc/jest-preset',
        moduleNameMapper: {
            '^smoke/(.+)$': '<rootDir>/src/modules/smoke/$1/$1',
            '^(components)/(.+)$': '<rootDir>/src/modules/$1/$2/$2',
        },

        globals: {
            'lwc-jest': {
                nativeShadow,
            },
        },
    };
}

function ssrIntegration() {
    return {
        displayName: {
            name: `integration (ssr)`,
            color: 'magenta',
        },

        rootDir: '<rootDir>/test',
        preset: '@lwc/jest-preset/ssr',
        moduleNameMapper: {
            '^ssr/(.+)$': '<rootDir>/src/modules/ssr/$1/$1',
        },
    };
}

// The same integration tests, with the opt-in SWC compiler of @lwc/jest-transformer.
function withSwc(project, transformer) {
    return {
        ...project,
        displayName: { name: project.displayName.name + ' (swc)', color: 'yellow' },
        transform: {
            '^.+\\.(js|ts|html|css)$': [require.resolve(transformer), { compiler: 'swc' }],
        },
    };
}

module.exports = {
    projects: [
        unitTest({ nativeShadow: false }),
        unitTest({ nativeShadow: true }),
        integration({ nativeShadow: false }),
        integration({ nativeShadow: true }),
        ssrIntegration(),
        withSwc(integration({ nativeShadow: false }), '@lwc/jest-transformer'),
        withSwc(ssrIntegration(), '@lwc/jest-transformer/ssr'),
    ],
};

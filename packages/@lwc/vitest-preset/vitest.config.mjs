import { configDefaults, defineConfig } from 'vitest/config';
import { lwcVitestConfig } from './src/index.js';

const esmPackageTest = 'src/__tests__/esm-package.vitest.test.js';

// Exercises the preset's own config factory (smoke test).
const preset = lwcVitestConfig(import.meta.url);
preset.test.name = 'preset';
preset.test.exclude = [...configDefaults.exclude, esmPackageTest];

// Allowlists a fixture package; moduleDirectories makes Vitest treat its folder like node_modules.
const esmPackage = lwcVitestConfig(import.meta.url, {
    transformIgnorePatterns: ['/node_modules/', '/fixtures/packages/(?!esm-pkg/)'],
});
esmPackage.test.name = 'type-module package';
esmPackage.test.include = [esmPackageTest];
esmPackage.test.deps = { moduleDirectories: ['fixtures/packages'] };

export default defineConfig({ test: { projects: [preset, esmPackage] } });

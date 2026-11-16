import nextConfig from 'eslint-config-next';

const eslintConfig = [
  ...nextConfig,
  {
    ignores: ['node_modules/**', '.next/**', 'coverage/**', 'dist/**', 'pnpm-lock.yaml'],
  },
];

export default eslintConfig;

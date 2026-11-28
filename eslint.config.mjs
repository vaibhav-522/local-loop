import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const flat = (c) => (Array.isArray(c) ? c : [c]);

const eslintConfig = [
  ...flat(nextCoreWebVitals),
  ...flat(nextTs),
  {
    ignores: ['.next/**', 'node_modules/**', 'public/**', 'prisma/migrations/**', 'src/generated/**'],
  },
];

export default eslintConfig;

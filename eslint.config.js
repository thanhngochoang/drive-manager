import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const tauri = {
  group: ['@tauri-apps/*'],
  message: 'Chỉ src/services được gọi Tauri.',
};
const escape = {
  group: ['../../**'],
  message: 'Dùng alias @/ khi import ra ngoài thư mục của mình.',
};
const above = (...layers) => ({
  group: layers.flatMap((layer) => [`@/${layer}`, `@/${layer}/**`]),
  message: 'Sai chiều phụ thuộc: app → features → components → ui → lib.',
});
const restrict = (files, ...patterns) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

export default tseslint.config(
  ...tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  { files: ['src/**/*.tsx'], rules: { 'max-lines': ['error', { max: 200, skipBlankLines: true }] } },
  restrict(['src/app/**', 'src/main.tsx'], tauri),
  restrict(['src/features/*/*/**'], tauri, escape, above('app', 'features')),
  // File nằm ngay trong features/<tên>/ thì "../" đã là feature khác.
  restrict(['src/features/*/*.{ts,tsx}'], tauri, above('app', 'features'), {
    group: ['../**'],
    message: 'Feature không import feature khác.',
  }),
  restrict(['src/components/**'], tauri, escape, above('app', 'features')),
  restrict(['src/ui/**'], tauri, escape, above('app', 'features', 'components', 'services', 'types')),
  restrict(['src/lib/**'], tauri, escape, above('app', 'features', 'components', 'ui', 'services')),
);

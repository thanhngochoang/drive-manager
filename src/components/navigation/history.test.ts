import { expect, it } from 'vitest';
import { go, push, START } from './history';

const pages = (history: typeof START) => history.entries.map((entry) => entry.route.page);

it('lùi rồi mở trang mới thì bỏ các trang phía trước', () => {
  const visited = push(push(START, { page: 'large-files' }), { page: 'trash' });
  const back = go(visited, -1);
  expect(back.entries[back.index]?.route.page).toBe('large-files');
  expect(go(back, 1).index).toBe(2);
  expect(pages(push(back, { page: 'duplicates' }))).toEqual(['overview', 'large-files', 'duplicates']);
});

it('không đi quá hai đầu, và mở lại trang đang xem thì không thêm mục', () => {
  expect(go(START, -1).index).toBe(0);
  expect(go(START, 1).index).toBe(0);
  expect(push(START, { page: 'overview' })).toEqual(START);
});

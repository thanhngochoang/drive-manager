import { describe, expect, it } from 'vitest';
import type { DriveItem, DuplicateGroup } from '@/types/drive';
import { choiceOf, selectedFiles, type Choices } from './duplicateSelection';
import { keepFolder, keptSide, releaseFolder, removable, toFolderPairs, type FolderPair, type Side } from './folderPairs';

const file = (id: string, folder: string, canTrash = true): DriveItem => ({
  id, name: id, mimeType: 'image/png', isFolder: false, size: 10, modifiedTime: null,
  path: [{ id: 'root', name: 'Drive của tôi' }, { id: folder, name: folder }],
  shared: false, canTrash, canMove: true, synced: false, fileCount: 0,
});
const group = (key: string, ...files: DriveItem[]): DuplicateGroup => ({ key, size: 10, files });

const groups = [
  group('1', file('b1', 'B'), file('a1', 'A')),
  group('2', file('a2', 'A'), file('b2', 'B'), file('c2', 'C')),
  group('3', file('a3', 'A'), file('b3', 'B', false)),
  group('4', file('c4', 'C'), file('c4-old', 'C')),
];
const pairs = toFolderPairs(groups);
const pairOf = (key: string) => pairs.find((pair) => pair.key === key) as FolderPair;
const apply = (choices: Choices, pair: FolderPair, side: Side, update = keepFolder): Choices => new Map([
  ...choices, ...pair.groups.map((item) => [item.key, update(pair, item, choiceOf(item, choices), side)] as const),
]);
const selected = (choices: Choices) => groups.flatMap((item) => selectedFiles(item, choices)).map((item) => item.id);

describe('nhóm file trùng theo folder', () => {
  it('gộp A–B và B–A làm một, cặp nhiều file nhất đứng đầu', () => {
    expect(pairs.map((pair) => pair.key).toSorted()).toEqual(['A|B', 'A|C', 'B|C', 'C|C']);
    expect(pairs[0]?.groups).toHaveLength(3);
    expect(pairs[0]?.key).toBe('A|B');
  });

  it('giữ một folder thì chọn mọi bản xoá được ở folder kia', () => {
    const kept = apply(new Map(), pairOf('A|B'), 0);
    expect(selected(kept)).toEqual(['b1', 'b2']);
    expect(removable(pairOf('A|B'), 0)).toEqual({ count: 2, size: 20 });
    expect(keptSide(pairOf('A|B'), kept)).toBe(0);
    expect(keptSide(pairOf('A|B'), new Map())).toBeNull();
  });

  it('đổi sang giữ folder kia, hoặc bỏ chọn, không bao giờ mất hết bản', () => {
    const pair = pairOf('A|B');
    const swapped = apply(apply(new Map(), pair, 0), pair, 1);
    expect(keptSide(pair, swapped)).toBe(1);
    for (const item of groups) expect(selectedFiles(item, swapped).length).toBeLessThan(item.files.length);
    expect(selected(swapped)).toEqual(['a1', 'a2', 'a3']);
    expect(selected(apply(swapped, pair, 1, releaseFolder))).toEqual([]);
  });

  it('chọn nhiều cặp nối tiếp vẫn luôn chừa một bản', () => {
    const choices = apply(apply(new Map(), pairOf('A|B'), 0), pairOf('A|C'), 1);
    expect(selected(choices)).toEqual(['b1', 'a2', 'b2']);
  });

  it('trùng trong cùng folder thì giữ bản đứng đầu nhóm', () => {
    expect(selected(apply(new Map(), pairOf('C|C'), 0))).toEqual(['c4-old']);
  });
});

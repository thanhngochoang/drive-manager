import { describe, expect, it } from 'vitest';
import type { DriveItem, DuplicateGroup } from '@/types/drive';
import { choiceOf, keepFile, selectedFiles, selectExtras, toggleFile, toSelections } from './duplicateSelection';

const file = (id: string, canTrash = true): DriveItem => ({
  id, name: id, mimeType: 'video/mp4', isFolder: false, size: 10, modifiedTime: null,
  path: [], shared: false, canTrash, canMove: true, synced: false, fileCount: 0,
});
const group: DuplicateGroup = { key: 'g', size: 10, files: [file('new'), file('mid'), file('old')] };
const initial = choiceOf(group, new Map());

describe('chọn bản trùng', () => {
  it('mặc định giữ bản đứng đầu nhóm và chưa chọn xoá gì', () => {
    expect(initial.keepId).toBe('new');
    expect(toSelections([group], new Map())).toEqual([]);
  });

  it('không bao giờ chọn được bản giữ lại', () => {
    expect(toggleFile(initial, 'new').trashIds.size).toBe(0);
  });

  it('chọn bản thừa bỏ qua file không có quyền xoá', () => {
    const limited = { ...group, files: [file('new'), file('mid', false), file('old')] };
    expect([...selectExtras(limited, initial).trashIds]).toEqual(['old']);
  });

  it('đổi bản giữ khi đã chọn tất cả thì bản giữ cũ thành bản xoá', () => {
    const choice = keepFile(group, selectExtras(group, initial), 'old');
    expect(choice.keepId).toBe('old');
    expect([...choice.trashIds].toSorted()).toEqual(['mid', 'new']);
  });

  it('đổi bản giữ khi chưa chọn gì thì không tự chọn xoá', () => {
    expect(keepFile(group, initial, 'old').trashIds.size).toBe(0);
  });

  it('bản giữ lại biến mất sau khi quét thì bỏ lựa chọn cũ', () => {
    const choices = new Map([['g', { keepId: 'gone', trashIds: new Set(['new', 'mid', 'old']) }]]);
    expect(selectedFiles(group, choices)).toEqual([]);
  });
});

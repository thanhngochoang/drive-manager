import type { DriveItem, DuplicateGroup, PathSegment } from '@/types/drive';
import { choiceOf, type Choices, type GroupChoice } from './duplicateSelection';

export type Side = 0 | 1;

/** Hai folder có chung file giống hệt nhau. Hai đầu là một nếu các bản nằm trong cùng folder. */
export interface FolderPair {
  key: string;
  /** Đường dẫn tới từng folder; phần tử cuối là chính folder đó */
  folders: readonly [PathSegment[], PathSegment[]];
  sameFolder: boolean;
  groups: DuplicateGroup[];
}

/** Một file nằm ở quá nhiều folder thì số cặp tăng rất nhanh, nên chỉ xét chừng này folder. */
const MAX_FOLDERS = 30;

const parentOf = (file: DriveItem) => file.path.at(-1)?.id ?? '';
const inFolder = (group: DuplicateGroup, id: string) => group.files.filter((file) => parentOf(file) === id);
const folderId = (pair: FolderPair, side: Side) => pair.folders[side].at(-1)?.id ?? '';

/** Cặp có nhiều file trùng nhất đứng trước. */
export function toFolderPairs(groups: DuplicateGroup[]): FolderPair[] {
  const pairs = new Map<string, FolderPair>();
  for (const group of groups) {
    const paths = new Map<string, { path: PathSegment[]; copies: number }>();
    for (const file of group.files) {
      const id = parentOf(file);
      paths.set(id, { path: file.path, copies: (paths.get(id)?.copies ?? 0) + 1 });
    }
    // Thứ tự theo id, để A–B và B–A là một cặp
    const folders = [...paths].slice(0, MAX_FOLDERS).toSorted(([a], [b]) => (a < b ? -1 : 1));
    folders.forEach(([a, first], index) => {
      if (first.copies > 1) add(pairs, `${a}|${a}`, [first.path, first.path], true, group);
      for (const [b, second] of folders.slice(index + 1)) add(pairs, `${a}|${b}`, [first.path, second.path], false, group);
    });
  }
  return [...pairs.values()].toSorted((a, b) => b.groups.length - a.groups.length || removable(b, 0).size - removable(a, 0).size);
}

function add(pairs: Map<string, FolderPair>, key: string, folders: FolderPair['folders'], sameFolder: boolean, group: DuplicateGroup) {
  const pair = pairs.get(key);
  if (pair) pair.groups.push(group);
  else pairs.set(key, { key, folders, sameFolder, groups: [group] });
}

/** Những bản sẽ dọn nếu giữ folder ở phía này: mọi bản ở folder kia, hoặc các bản thừa khi cùng folder. */
function toRemove(pair: FolderPair, group: DuplicateGroup, keep: Side): DriveItem[] {
  const files = pair.sameFolder ? inFolder(group, folderId(pair, 0)).slice(1) : inFolder(group, folderId(pair, keep === 0 ? 1 : 0));
  return files.filter((file) => file.canTrash);
}

export function removable(pair: FolderPair, keep: Side) {
  const files = pair.groups.flatMap((group) => toRemove(pair, group, keep));
  return { count: files.length, size: files.reduce((sum, file) => sum + file.size, 0) };
}

/** Folder đang được giữ theo lựa chọn hiện tại, kể cả khi người dùng chọn từng file. */
export function keptSide(pair: FolderPair, choices: Choices): Side | null {
  const kept = (side: Side) => removable(pair, side).count > 0 && pair.groups.every((group) => {
    const { keepId, trashIds } = choiceOf(group, choices);
    return toRemove(pair, group, side).every((file) => file.id !== keepId && trashIds.has(file.id));
  });
  if (kept(0)) return 0;
  return !pair.sameFolder && kept(1) ? 1 : null;
}

/** Giữ bản tên ngắn nhất trong folder được chọn, dọn các bản ở phía kia. Lựa chọn ở folder khác giữ nguyên. */
export function keepFolder(pair: FolderPair, group: DuplicateGroup, choice: GroupChoice, side: Side): GroupChoice {
  const [keeper] = inFolder(group, folderId(pair, side));
  if (!keeper) return choice;
  const { trashIds } = pair.sameFolder ? choice : releaseFolder(pair, group, choice, side === 0 ? 1 : 0);
  const next = new Set([...trashIds, ...toRemove(pair, group, side).map((file) => file.id)]);
  next.delete(keeper.id);
  return { keepId: keeper.id, trashIds: next };
}

export function releaseFolder(pair: FolderPair, group: DuplicateGroup, choice: GroupChoice, side: Side): GroupChoice {
  const released = new Set(toRemove(pair, group, side).map((file) => file.id));
  return { ...choice, trashIds: new Set([...choice.trashIds].filter((id) => !released.has(id))) };
}

import type { DriveItem, DuplicateGroup, DuplicateSelection } from '@/types/drive';

/** Lựa chọn của người dùng theo nhóm. Không có mục = giữ bản đứng đầu nhóm, chưa chọn xoá gì. */
export interface GroupChoice {
  keepId: string;
  trashIds: ReadonlySet<string>;
}
export type Choices = ReadonlyMap<string, GroupChoice>;

export function choiceOf(group: DuplicateGroup, choices: Choices): GroupChoice {
  const choice = choices.get(group.key);
  // Sau khi quét lại, bản giữ cũ có thể không còn: quay về bản đứng đầu nhóm
  if (choice && group.files.some((file) => file.id === choice.keepId)) return choice;
  return { keepId: group.files[0]?.id ?? '', trashIds: new Set() };
}

export function keepFile(group: DuplicateGroup, choice: GroupChoice, id: string): GroupChoice {
  const trashIds = new Set(choice.trashIds);
  trashIds.delete(id);
  // Đang chọn xoá mọi bản còn lại thì bản giữ cũ cũng chuyển thành bản xoá
  const allOthers = deletable(group, choice.keepId).every((file) => choice.trashIds.has(file.id));
  const previous = group.files.find((file) => file.id === choice.keepId);
  if (choice.trashIds.size > 0 && allOthers && previous?.canTrash === true && previous.id !== id) {
    trashIds.add(previous.id);
  }
  return { keepId: id, trashIds };
}

export function toggleFile(choice: GroupChoice, id: string): GroupChoice {
  if (id === choice.keepId) return choice;
  const trashIds = new Set(choice.trashIds);
  if (!trashIds.delete(id)) trashIds.add(id);
  return { ...choice, trashIds };
}

export function selectExtras(group: DuplicateGroup, choice: GroupChoice): GroupChoice {
  return { ...choice, trashIds: new Set(deletable(group, choice.keepId).map((file) => file.id)) };
}

/** Chỉ lấy file còn trong nhóm và không bao giờ gồm bản giữ lại. */
export function selectedFiles(group: DuplicateGroup, choices: Choices): DriveItem[] {
  const { keepId, trashIds } = choiceOf(group, choices);
  return group.files.filter((file) => file.id !== keepId && trashIds.has(file.id));
}

export function toSelections(groups: DuplicateGroup[], choices: Choices): DuplicateSelection[] {
  return groups.flatMap((group) => {
    const trashIds = selectedFiles(group, choices).map((file) => file.id);
    return trashIds.length > 0 ? [{ keepId: choiceOf(group, choices).keepId, trashIds }] : [];
  });
}

function deletable(group: DuplicateGroup, keepId: string): DriveItem[] {
  return group.files.filter((file) => file.id !== keepId && file.canTrash);
}

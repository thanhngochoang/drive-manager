import { useMemo, useState } from 'react';
import type { DuplicateGroup } from '@/types/drive';
import {
  choiceOf, keepFile, selectedFiles, selectExtras, toggleFile, toSelections, type Choices, type GroupChoice,
} from '../duplicateSelection';
import { keepFolder, keptSide, releaseFolder, type FolderPair, type Side } from '../folderPairs';

const NONE: Choices = new Map();

export function useDuplicateChoices(groups: DuplicateGroup[]) {
  const [choices, setChoices] = useState<Choices>(NONE);

  return useMemo(() => {
    const change = (group: DuplicateGroup, update: (choice: GroupChoice) => GroupChoice) => {
      setChoices((current) => new Map(current).set(group.key, update(choiceOf(group, current))));
    };
    const files = groups.flatMap((group) => selectedFiles(group, choices));
    return {
      files,
      totalSize: files.reduce((sum, file) => sum + file.size, 0),
      selections: toSelections(groups, choices),
      choices,
      choiceOf: (group: DuplicateGroup) => choiceOf(group, choices),
      keep: (group: DuplicateGroup, id: string) => { change(group, (choice) => keepFile(group, choice, id)); },
      toggle: (group: DuplicateGroup, id: string) => { change(group, (choice) => toggleFile(choice, id)); },
      toggleGroup: (group: DuplicateGroup, selected: boolean) => {
        change(group, (choice) => (selected ? selectExtras(group, choice) : { ...choice, trashIds: new Set() }));
      },
      selectAllExtras: (all: DuplicateGroup[]) => {
        setChoices((current) => new Map(all.map((group) => [group.key, selectExtras(group, choiceOf(group, current))])));
      },
      keepFolder: (pair: FolderPair, side: Side) => {
        const update = keptSide(pair, choices) === side ? releaseFolder : keepFolder;
        setChoices((current) => new Map([
          ...current, ...pair.groups.map((group) => [group.key, update(pair, group, choiceOf(group, current), side)] as const),
        ]));
      },
      clear: () => { setChoices(NONE); },
    };
  }, [groups, choices]);
}

export type DuplicateChoices = ReturnType<typeof useDuplicateChoices>;

import type { ReactNode } from 'react';
import { ErrorState, ListSkeleton } from '@/components/feedback';
import type { DriveItem } from '@/types/drive';
import { Card } from '@/ui/Card';
import type { FolderDiagram } from '../hooks/useFolderDiagram';
import { TreeCanvas } from './TreeCanvas';

export function DiagramCard({ diagram, itemMenu }: { diagram: FolderDiagram; itemMenu: (item: DriveItem) => ReactNode }) {
  const { tree, selected, activate } = diagram;
  return (
    <Card className="flex min-h-60 flex-1 flex-col overflow-hidden">
      {tree.layout !== null && (
        <TreeCanvas
          layout={tree.layout} selectedKey={selected?.id ?? null}
          onActivate={activate} onExpand={tree.setExpanded} onCollapseAll={tree.collapseAll} itemMenu={itemMenu}
        />
      )}
      {tree.layout === null && (tree.error ? <ErrorState error={tree.error} onRetry={tree.retry} /> : <ListSkeleton />)}
    </Card>
  );
}

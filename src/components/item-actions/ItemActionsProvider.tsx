import { useMemo, useState, type ReactNode } from 'react';
import { useDriveService } from '@/services/DriveServiceContext';
import type { DriveItem } from '@/types/drive';
import { ItemActionsContext } from './itemActionsContext';
import { InfoDialog } from './InfoDialog';
import { MergeDialog } from './MergeDialog';
import { MoveDialog } from './MoveDialog';
import { PreviewDialog } from './PreviewDialog';
import { RenameDialog } from './RenameDialog';
import { useMergeFlow } from './useMergeFlow';
import { useMoveFlow } from './useMoveFlow';

/** Giữ các hộp thoại dùng chung cho mọi trang: xem trước, thông tin, đổi tên, di chuyển và gộp folder. */
export function ItemActionsProvider({ children }: { children: ReactNode }) {
  const service = useDriveService();
  const [previewed, setPreviewed] = useState<DriveItem | null>(null);
  const [described, setDescribed] = useState<DriveItem | null>(null);
  const [renamed, setRenamed] = useState<DriveItem | null>(null);
  const flow = useMoveFlow();
  const mergeFlow = useMergeFlow();
  const { open } = flow;
  const { open: merge, openGroups: mergeGroups } = mergeFlow;
  const value = useMemo(
    () => ({ preview: setPreviewed, showInfo: setDescribed, rename: setRenamed, move: open, merge, mergeGroups }),
    [open, merge, mergeGroups],
  );
  return (
    <ItemActionsContext value={value}>
      {children}
      {previewed && <PreviewDialog item={previewed} onClose={() => { setPreviewed(null); }} />}
      {described && (
        <InfoDialog
          item={described} onClose={() => { setDescribed(null); }}
          onLeave={() => { setDescribed(null); setPreviewed(null); void service.cancelPreview(); }}
        />
      )}
      {renamed && <RenameDialog item={renamed} onClose={() => { setRenamed(null); }} />}
      <MoveDialog flow={flow} />
      <MergeDialog flow={mergeFlow} />
    </ItemActionsContext>
  );
}

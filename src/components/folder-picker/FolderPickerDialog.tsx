import { FolderPlusIcon } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { ErrorState, ListSkeleton } from '@/components/feedback';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import { errorText } from '@/lib/errors';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { NewFolderForm } from './NewFolderForm';
import { SubfolderList } from './SubfolderList';
import { useSubfolders } from './useSubfolders';

interface FolderPickerDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  startId: string;
  /** Folder không được chọn làm đích, ví dụ chính folder đang chuyển */
  blockedIds?: string[];
  /** Folder chứa sẵn các mục, chọn cũng không đổi gì */
  currentId?: string;
  notice?: ReactNode;
  pending: boolean;
  error: Error | null;
  onConfirm: (folderId: string, folderName: string) => void;
  onClose: () => void;
}

const NONE: string[] = [];

export function FolderPickerDialog({
  title, description, confirmLabel, startId, blockedIds = NONE, currentId, notice, pending, error, onConfirm, onClose,
}: FolderPickerDialogProps) {
  const [folderId, setFolderId] = useState(startId);
  const [naming, setNaming] = useState(false);
  const { query, first, items, loadMore } = useSubfolders(folderId);
  const folder = first?.folder;
  const isCurrent = folderId === currentId;
  return (
    <Dialog
      open onOpenChange={(open) => { if (!open && !pending) onClose(); }}
      title={title} description={description}
      footer={(
        <>
          <Button onClick={onClose} disabled={pending}>Huỷ</Button>
          <Button
            variant="primary" loading={pending} disabled={!folder || isCurrent || folderId === 'outside'}
            onClick={() => { if (folder) onConfirm(folderId, folder.name); }}
          >
            {confirmLabel}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-3">
        {notice}
        {error !== null && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
        <div className="flex min-h-9 items-center gap-2">
          <div className="min-w-0 flex-1">
            {folder && <PathBreadcrumb segments={folder.path} current={folder.name} onSelect={setFolderId} />}
          </div>
          {folder && folderId !== 'outside' && !naming && (
            <Button variant="ghost" icon={<FolderPlusIcon size={18} aria-hidden="true" />} onClick={() => { setNaming(true); }}>Folder mới</Button>
          )}
        </div>
        {naming && folder && folderId !== 'outside' && (
          <NewFolderForm
            key={folderId} parentId={folderId} onClose={() => { setNaming(false); }}
            onCreated={(id) => { setNaming(false); setFolderId(id); }}
          />
        )}
        <div className="flex h-72 flex-col overflow-hidden rounded-control border border-border">
          {query.isPending && <ListSkeleton rows={5} />}
          {query.error && !first && <ErrorState error={query.error} onRetry={() => { void query.refetch(); }} />}
          {first && (
            <SubfolderList folders={items} total={first.children.total} blockedIds={blockedIds} onOpen={setFolderId} onMore={loadMore} />
          )}
        </div>
        <p role="status" className="min-h-5 text-muted-foreground">
          {isCurrent && 'Các mục đang nằm ở đây rồi. Hãy mở folder khác.'}
          {!isCurrent && folder?.shared === true && 'Folder này đang chia sẻ, nên người khác cũng sẽ xem được các mục này.'}
        </p>
      </div>
    </Dialog>
  );
}

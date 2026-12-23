import { FolderOpenIcon } from '@phosphor-icons/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { errorText } from '@/lib/errors';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';

export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Cài đặt">
      <DownloadFolderSetting />
    </Dialog>
  );
}

function DownloadFolderSetting() {
  const service = useDriveService();
  const client = useQueryClient();
  const { data: folder, error: loadError } = useQuery({
    queryKey: queryKeys.downloadFolder, queryFn: () => service.getDownloadFolder(),
  });
  const change = useMutation({
    mutationFn: () => service.pickDownloadFolder(),
    onSuccess: (picked) => { client.setQueryData(queryKeys.downloadFolder, picked); },
  });
  const error = change.error ?? loadError;
  return (
    <section aria-labelledby="download-folder" className="flex flex-col gap-2">
      <h3 id="download-folder" className="font-medium">Thư mục tải về</h3>
      <div className="flex items-center gap-3 rounded-control border border-border bg-background p-3">
        <FolderOpenIcon size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 wrap-anywhere select-text">{folder}</span>
        <Button loading={change.isPending} onClick={() => { change.mutate(); }}>Đổi…</Button>
      </div>
      <p className="text-muted-foreground">File tải xuống được lưu thẳng vào đây, app không hỏi lại mỗi lần.</p>
      {error !== null && <Alert tone="error" title={errorText(error).title}>{errorText(error).help}</Alert>}
    </section>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorText } from '@/lib/errors';
import { queryKeys } from '@/lib/queryKeys';
import { useDriveService } from '@/services/DriveServiceContext';
import { Alert } from '@/ui/Alert';
import { Button } from '@/ui/Button';
import { Input } from '@/ui/Input';

interface NewFolderFormProps {
  parentId: string;
  onCreated: (id: string) => void;
  onClose: () => void;
}

/** Tạo folder ngay trong folder đang mở, rồi mở luôn folder đó. */
export function NewFolderForm({ parentId, onCreated, onClose }: NewFolderFormProps) {
  const service = useDriveService();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const create = useMutation({
    mutationFn: () => service.createFolder(parentId, name),
    onSuccess: ({ id }) => {
      void client.invalidateQueries({ queryKey: queryKeys.drive });
      onCreated(id);
    },
  });
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() !== '' && !create.isPending) create.mutate();
      }}
    >
      <div className="flex gap-2">
        <Input
          label="Tên folder mới" placeholder="Tên folder mới" autoFocus className="flex-1"
          value={name} onChange={(event) => { setName(event.target.value); }}
        />
        <Button type="submit" loading={create.isPending} disabled={name.trim() === ''}>Tạo</Button>
        <Button variant="ghost" disabled={create.isPending} onClick={onClose}>Thôi</Button>
      </div>
      {create.error && <Alert tone="error" title={errorText(create.error).title}>{errorText(create.error).help}</Alert>}
    </form>
  );
}

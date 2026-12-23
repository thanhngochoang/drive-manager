import { FileIcon, FolderIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { Button } from '@/ui/Button';
import { Menu, MenuItem } from '@/ui/Menu';
import { useTransfers } from './transfersContext';

export function UploadButton() {
  const { upload } = useTransfers();
  return (
    <Menu trigger={<Button className="w-full" icon={<UploadSimpleIcon size={16} aria-hidden="true" />}>Tải lên</Button>}>
      <MenuItem icon={<FileIcon size={16} aria-hidden="true" />} onSelect={() => { upload('files'); }}>Chọn file…</MenuItem>
      <MenuItem icon={<FolderIcon size={16} aria-hidden="true" />} onSelect={() => { upload('folders'); }}>Chọn folder…</MenuItem>
    </Menu>
  );
}

import type { Column } from '@/components/data-table';
import type { DriveItem, SortKey } from '@/types/drive';
import { FileDate } from './FileDate';
import { FileNameCell } from './FileNameCell';
import { FileSize } from './FileSize';
import { OpenInDriveButton } from './OpenInDriveButton';

type DriveColumn = Column<DriveItem, SortKey>;

interface NameColumnOptions {
  onOpenFolder?: (folderId: string) => void;
  /** Trả về hàm mở nếu bấm được vào tên */
  onOpen?: (item: DriveItem) => (() => void) | undefined;
  /** Dòng phụ dưới tên khi không hiện vị trí */
  detail?: (item: DriveItem) => string | undefined;
}

export const nameColumn = ({ onOpenFolder, onOpen, detail }: NameColumnOptions): DriveColumn => ({
  id: 'name', header: 'Tên', width: 'minmax(0,1fr)', sortKey: 'name',
  render: (item) => (
    <FileNameCell item={item} onOpen={onOpen?.(item)} onOpenFolder={onOpenFolder} detail={detail?.(item)} />
  ),
});

export const sizeColumn: DriveColumn = {
  id: 'size', header: 'Dung lượng', width: '96px', align: 'end', sortKey: 'size',
  render: (item) => <FileSize bytes={item.size} />,
};

export const dateColumn: DriveColumn = {
  id: 'modifiedTime', header: 'Sửa lúc', width: '88px', sortKey: 'modifiedTime',
  render: (item) => <FileDate iso={item.modifiedTime} />,
};

export const openColumn: DriveColumn = {
  id: 'open', header: '', width: '32px',
  render: (item) => (item.id === 'outside' ? null : <OpenInDriveButton id={item.id} name={item.name} />),
};

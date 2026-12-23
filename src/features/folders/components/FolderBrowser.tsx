import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { ConfirmTrashDialog, useSelection, useTrashFlow } from '@/components/bulk-actions';
import { ItemMenu, SelectionActions } from '@/components/item-actions';
import { PageHeader } from '@/components/layout';
import { useNavigation, useRemembered } from '@/components/navigation';
import { PathBreadcrumb } from '@/components/path-breadcrumb';
import { cn } from '@/lib/cn';
import { formatBytes, formatCount } from '@/lib/format';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import type { DriveItem } from '@/types/drive';
import { Input } from '@/ui/Input';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Select } from '@/ui/Select';
import { useFolderContents } from '../hooks/useFolderContents';
import { useFolderDiagram } from '../hooks/useFolderDiagram';
import { ORDERS, useFolderView, type FolderPage } from '../hooks/useFolderView';
import { DiagramCard } from './DiagramCard';
import { FolderContents } from './FolderContents';
import { SelectionPanel } from './SelectionPanel';

interface FolderBrowserProps {
  title: string;
  page: FolderPage;
  folderId?: string;
}

/** Đi qua từng folder; Folder có thêm ô tìm và kiểu xem sơ đồ, Folder nặng mặc định xếp nặng nhất trước. */
export function FolderBrowser({ title, page, folderId = 'root' }: FolderBrowserProps) {
  const { navigate } = useNavigation();
  const searchable = page === 'folders';
  const view = useFolderView(page);
  const [text, setText] = useRemembered('search', '');
  const search = useDebouncedValue(text.trim());
  const contents = useFolderContents(folderId, view.sort, search);
  const selection = useSelection(`${folderId}:${search}`);
  const trash = useTrashFlow({ onTrashed: selection.remove });
  const openFolder = (id: string) => { navigate({ page, folderId: id }); };
  const trashAll = (items: DriveItem[]) => { trash.request({ ids: items.map((item) => item.id) }); };
  const folder = contents.first?.folder;
  // Kết quả tìm nằm rải rác nhiều nhánh nên hiện dạng danh sách
  const isTree = view.layout === 'tree' && search === '';
  const total = contents.first?.children.total;
  const diagram = useFolderDiagram(folderId, view.sort, isTree);
  const located = diagram.selected ?? folder;
  return (
    <>
      <PageHeader
        title={title}
        description={folder && (search !== '' ? `${formatCount(total ?? 0)} mục có tên khớp “${search}”` : `${formatBytes(folder.size)} trong ${formatCount(folder.fileCount)} file, tính cả folder con`)}
      />
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-x-4 gap-y-2">
        <div className={cn('flex h-6 min-w-0 items-center', searchable ? 'basis-full' : 'flex-[1_0_16rem]')}>
          {located && <PathBreadcrumb segments={located.path} current={located.name} onSelect={openFolder} maxVisible={4} />}
        </div>
        {searchable && (
          <Input
            type="search" label="Tìm theo tên" placeholder="Tìm theo tên, cả folder con"
            className="min-w-0 flex-[1_0_12rem]" icon={<MagnifyingGlassIcon size={16} aria-hidden="true" />}
            value={text} onChange={(event) => { setText(event.target.value); }}
          />
        )}
        <Select label="Sắp xếp" value={view.order} options={ORDERS} onChange={view.setOrder} />
        <SegmentedControl label="Kiểu xem" value={view.layout} options={view.layouts} onChange={view.setLayout} />
      </div>
      {diagram.selected && (
        <SelectionPanel
          item={diagram.selected} viewedId={folderId} onOpenFolder={openFolder}
          onTrash={() => { if (diagram.selected) trashAll([diagram.selected]); }}
        />
      )}
      {isTree && <DiagramCard diagram={diagram} itemMenu={(item) => <ItemMenu items={[item]} onTrash={trashAll} />} />}
      {!isTree && <FolderContents
        search={search} view={view} contents={contents} selection={selection.table} onOpenFolder={openFolder}
        rowMenu={(item) => <ItemMenu items={selection.targets(item)} onMoved={selection.remove} onTrash={trashAll} />}
      />}
      {!isTree && <SelectionActions selection={selection} onTrash={trashAll} />}
      <ConfirmTrashDialog flow={trash} />
    </>
  );
}

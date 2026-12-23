import { useNavigation, type Route } from '@/components/navigation';
import { DuplicatesPage } from '@/features/duplicates';
import { FoldersPage, LargeFoldersPage } from '@/features/folders';
import { LargeFilesPage } from '@/features/large-files';
import { OverviewPage } from '@/features/overview';
import { TrashFolderPage, TrashPage } from '@/features/trash';

/** Mỗi lần mở trang là một lần dựng mới; trạng thái cần giữ nằm trong useRemembered. */
export function CurrentPage() {
  const { route, visitId } = useNavigation();
  return <Page key={visitId} route={route} />;
}

function Page({ route }: { route: Route }) {
  switch (route.page) {
    case 'overview': return <OverviewPage />;
    case 'large-files': return <LargeFilesPage minSize={route.minSize} />;
    case 'folders': return <FoldersPage folderId={route.folderId} />;
    case 'large-folders': return <LargeFoldersPage folderId={route.folderId} />;
    case 'duplicates': return <DuplicatesPage />;
    case 'trash': return route.folderId === undefined ? <TrashPage /> : <TrashFolderPage folderId={route.folderId} />;
  }
}

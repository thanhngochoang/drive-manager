import { FolderBrowser } from './components/FolderBrowser';

export function LargeFoldersPage({ folderId }: { folderId?: string }) {
  return <FolderBrowser title="Folder nặng" page="large-folders" folderId={folderId} />;
}

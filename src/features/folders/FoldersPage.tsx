import { FolderBrowser } from './components/FolderBrowser';

export function FoldersPage({ folderId }: { folderId?: string }) {
  return <FolderBrowser title="Folder" page="folders" folderId={folderId} />;
}

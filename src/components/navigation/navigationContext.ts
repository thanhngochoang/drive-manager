import { createContext, use } from 'react';

export type Route =
  | { page: 'overview' }
  | { page: 'large-files'; minSize?: number }
  | { page: 'folders'; folderId?: string }
  | { page: 'large-folders'; folderId?: string }
  | { page: 'duplicates' }
  | { page: 'trash'; folderId?: string };
export type PageId = Route['page'];

export interface Navigation {
  route: Route;
  /** Khác nhau cho mỗi lần mở trang, giữ nguyên khi quay lại */
  visitId: number;
  navigate: (route: Route) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  back: () => void;
  forward: () => void;
}

export const NavigationContext = createContext<Navigation | null>(null);

/** Mở một folder: đang ở trang Folder thì ở lại đó, còn lại mở trong Folder nặng. */
export function useOpenFolder() {
  const { route, navigate } = useNavigation();
  const page = route.page === 'folders' ? 'folders' : 'large-folders';
  return (folderId: string) => { navigate({ page, folderId }); };
}

export function useNavigation(): Navigation {
  const navigation = use(NavigationContext);
  if (navigation === null) throw new Error('useNavigation cần nằm trong NavigationProvider');
  return navigation;
}

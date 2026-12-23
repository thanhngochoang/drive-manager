import { Channel, invoke, convertFileSrc } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { BatchProgress, FileDrag, Swipe, Transfer } from '../types/drive';
import type { DriveService, OnProgress } from './driveService';

function subscribe<T>(event: string, handler: (payload: T) => void): () => void {
  const stop = listen<T>(event, ({ payload }) => { handler(payload); });
  return () => { void stop.then((unlisten) => { unlisten(); }); };
}

function toChannel(onProgress?: OnProgress): Channel<BatchProgress> {
  const channel = new Channel<BatchProgress>();
  if (onProgress) channel.onmessage = onProgress;
  return channel;
}

/** Bản thật: chuyển từng lời gọi sang lệnh cùng tên trong src-tauri/src/commands. */
export const tauriDriveService: DriveService = {
  getSession: () => invoke('get_session'),
  signIn: () => invoke('sign_in'),
  cancelSignIn: () => invoke('cancel_sign_in'),
  signOut: () => invoke('sign_out'),

  startScan: (full, onProgress) => {
    const channel = new Channel<Parameters<typeof onProgress>[0]>();
    channel.onmessage = onProgress;
    return invoke('start_scan', { full, onProgress: channel });
  },
  cancelScan: () => invoke('cancel_scan'),
  getOverview: () => invoke('get_overview'),

  listFiles: (query) => invoke('list_files', { query }),
  listFolder: (folderId, { key, descending }, offset, limit) => (
    invoke('list_folder', { folderId, sortBy: key, descending, offset, limit })
  ),
  searchFolder: (folderId, search, { key, descending }, offset, limit) => (
    invoke('search_folder', { folderId, search, sortBy: key, descending, offset, limit })
  ),
  listSubfolders: (folderId, offset, limit) => invoke('list_subfolders', { folderId, offset, limit }),
  listDuplicates: (offset, limit) => invoke('list_duplicates', { offset, limit }),
  listTrashFolder: (folderId, offset, limit) => invoke('list_trash_folder', { folderId, offset, limit }),
  listTrash: (offset, limit) => invoke('list_trash', { offset, limit }),

  previewTrash: (ids) => invoke('preview_trash', { ids }),
  trashItems: (ids, onProgress) => invoke('trash_items', { ids, onProgress: toChannel(onProgress) }),
  trashDuplicates: (selections, onProgress) => invoke('trash_duplicates', { selections, onProgress: toChannel(onProgress) }),
  restoreItems: (ids, onProgress) => invoke('restore_items', { ids, onProgress: toChannel(onProgress) }),
  emptyTrash: () => invoke('empty_trash'),
  openInDrive: (id) => invoke('open_in_drive', { id }),

  getItemDetails: (id) => invoke('get_item_details', { id }),
  previewFile: (id) => invoke('preview_file', { id }),
  videoUrl: (id) => convertFileSrc(id, 'media'),
  getVideoPoster: (id) => invoke('get_video_poster', { id }),
  getLargeImage: (id) => invoke('get_large_image', { id }),
  getThumbnail: (id) => invoke('get_thumbnail', { id }),
  cancelPreview: () => invoke('cancel_preview'),
  getLog: () => invoke('get_log'),
  clearLog: () => invoke('clear_log'),
  createFolder: (parentId, name) => invoke('create_folder', { parentId, name }),
  renameItem: (id, name) => invoke('rename_item', { id, name }),
  listSameNameFolders: () => invoke('list_same_name_folders'),
  previewMerge: (targets) => invoke('preview_merge', { targets }),
  mergeFolders: (targets, onProgress) => invoke('merge_folders', { targets, onProgress: toChannel(onProgress) }),
  moveItems: (ids, folderId, onProgress) => invoke('move_items', { ids, folderId, onProgress: toChannel(onProgress) }),

  downloadItems: (ids) => invoke('download_items', { ids }),
  getDownloadFolder: () => invoke('get_download_folder'),
  pickDownloadFolder: () => invoke('pick_download_folder'),
  pickUpload: (folders) => invoke('pick_upload', { folders }),
  startUpload: (draftId, folderId, policy) => invoke('start_upload', { draftId, folderId, policy }),
  cancelTransfer: (id) => invoke('cancel_transfer', { id }),
  retryTransfer: (id) => invoke('retry_transfer', { id }),
  clearTransfers: () => invoke('clear_transfers'),
  revealTransfer: (id) => invoke('reveal_transfer', { id }),

  watchTransfers: (onChange) => {
    let active = true;
    const channel = new Channel<Transfer[]>();
    channel.onmessage = (transfers) => { if (active) onChange(transfers); };
    void invoke('watch_transfers', { onChange: channel });
    return () => { active = false; };
  },
  onFileDrag: (handler) => subscribe<FileDrag>('file-drag', handler),
  onSwipe: (handler) => subscribe<Swipe>('swipe', handler),
  onMouseNavigate: (handler) => subscribe<'back' | 'forward'>('mouse-navigate', handler),
};

import type { AppError, ErrorCode } from '@/types/drive';

export interface ErrorText {
  title: string;
  help: string;
}

const MESSAGES: Record<ErrorCode, ErrorText> = {
  NotConfigured: {
    title: 'Ứng dụng chưa được cấu hình đăng nhập Google',
    help: 'Bản cài này thiếu Google OAuth client. Hãy liên hệ người phát hành ứng dụng.',
  },
  SignInCancelled: { title: 'Đã huỷ đăng nhập', help: 'Bấm đăng nhập để thử lại khi bạn sẵn sàng.' },
  SignInTimeout: {
    title: 'Đăng nhập quá thời gian chờ',
    help: 'Hãy đăng nhập lại và hoàn tất trong trình duyệt trong vòng 5 phút.',
  },
  AuthExpired: {
    title: 'Phiên đăng nhập đã hết hạn',
    help: 'Google yêu cầu bạn đăng nhập lại để tiếp tục. File của bạn không bị ảnh hưởng.',
  },
  Offline: {
    title: 'Không kết nối được với Google',
    help: 'Kiểm tra mạng Internet rồi thử lại.',
  },
  RateLimited: {
    title: 'Google đang giới hạn tốc độ',
    help: 'Đợi khoảng một phút rồi thử lại.',
  },
  PermissionDenied: {
    title: 'Bạn không có quyền với mục này',
    help: 'Chỉ chủ sở hữu mới thực hiện được. Hãy kiểm tra quyền trên Google Drive.',
  },
  NotFound: {
    title: 'Không tìm thấy mục này trên Drive',
    help: 'Có thể mục đã bị xoá hoặc di chuyển ở nơi khác. Hãy quét lại.',
  },
  ScanCancelled: { title: 'Đã huỷ quét', help: 'Bấm quét lại khi bạn muốn tiếp tục.' },
  NotScanned: { title: 'Chưa có dữ liệu', help: 'Hãy quét Drive trước.' },
  KeepFileChanged: {
    title: 'Bản giữ lại đã thay đổi',
    help: 'Nhóm này được bỏ qua để tránh mất dữ liệu. Hãy quét lại rồi chọn lại.',
  },
  InvalidSelection: {
    title: 'Lựa chọn không hợp lệ',
    help: 'Mỗi nhóm trùng phải giữ lại ít nhất một bản. Hãy quét lại rồi chọn lại.',
  },
  InvalidMove: {
    title: 'Không chuyển được vào folder này',
    help: 'Folder không thể nằm trong chính nó. Hãy chọn folder khác.',
  },
  BadRequest: {
    title: 'Google từ chối thao tác này',
    help: 'Hãy bấm Cập nhật để lấy dữ liệu mới rồi thử lại. Nếu vẫn lỗi, thử thao tác đó trên Google Drive.',
  },
  MoveBlocked: {
    title: 'Google không cho chuyển mục này khỏi chỗ cũ',
    help: 'Nếu mục nằm trong folder của người khác, nhờ chủ folder cấp quyền Người chỉnh sửa. Cách khác là tải xuống rồi tải lên Drive của bạn.',
  },
  FolderNotEmpty: {
    title: 'Folder cũ còn mục khác nên được giữ lại',
    help: 'Bên trong có file của người khác hoặc file vừa thêm. Mở folder trên Drive để xem, hoặc bấm Cập nhật rồi gộp lại.',
  },
  NestedFolders: {
    title: 'Có folder nằm trong folder khác được chọn',
    help: 'Bỏ chọn folder bên trong, hoặc chọn các folder không lồng nhau, rồi gộp lại.',
  },
  NameTaken: {
    title: 'Trong folder này đã có tên đó',
    help: 'Hãy chọn tên khác. Muốn dồn hai folder vào một thì chọn cả hai rồi bấm Gộp.',
  },
  OlderThanDrive: {
    title: 'Bản trên Drive mới hơn hoặc cùng lúc',
    help: 'File trên máy có nội dung khác và chưa được tải lên. Muốn có cả hai, hãy tải lại và chọn Giữ cả hai.',
  },
  PreviewCancelled: { title: 'Đã dừng xem trước', help: 'Mở lại file để xem.' },
  StorageFull: {
    title: 'Drive không còn đủ dung lượng',
    help: 'Dọn bớt file rồi dọn sạch thùng rác, sau đó thử lại.',
  },
  NotDownloadable: {
    title: 'Google không cho tải mục này',
    help: 'Loại file này không tải về được, hoặc quá lớn để xuất. Hãy mở trên Drive.',
  },
  LocalFile: {
    title: 'Không đọc hoặc ghi được file trên máy',
    help: 'Kiểm tra ổ đĩa còn chỗ trống và bạn có quyền với folder đó, rồi thử lại.',
  },
  DownloadFolderMissing: {
    title: 'Không thấy thư mục tải về',
    help: 'Cắm lại ổ đĩa, hoặc chọn thư mục khác trong Cài đặt ở menu tài khoản.',
  },
  SecureStorage: {
    title: 'Không truy cập được kho lưu trữ bảo mật của máy',
    help: 'Mở khoá Keychain hoặc Credential Manager, cho phép Drive Manager truy cập rồi thử lại.',
  },
  Unknown: { title: 'Đã xảy ra lỗi', help: 'Hãy thử lại. Nếu vẫn lỗi, khởi động lại ứng dụng.' },
};

export function toAppError(error: unknown): AppError {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error;
    if (typeof code === 'string' && Object.hasOwn(MESSAGES, code)) {
      const detail = 'detail' in error && typeof error.detail === 'string' ? error.detail : '';
      return { code: code as ErrorCode, detail };
    }
  }
  return { code: 'Unknown', detail: error instanceof Error ? error.message : '' };
}

export function errorText(error: unknown): ErrorText {
  return MESSAGES[toAppError(error).code];
}

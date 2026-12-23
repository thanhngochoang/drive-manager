import { TrustBadges } from '@/components/trust-badges';
import { Dialog } from '@/ui/Dialog';

export function AboutDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog
      open={open} onOpenChange={onOpenChange}
      title="Giới thiệu Drive Manager"
      description="Phân tích và dọn dẹp Google Drive ngay trên máy của bạn."
    >
      <TrustBadges />
      <p className="mt-5 text-muted-foreground">
        Danh sách file được mã hoá và lưu trên máy này, xoá khi bạn đăng xuất. App kết nối trực tiếp với Google và không có máy chủ riêng.
      </p>
    </Dialog>
  );
}

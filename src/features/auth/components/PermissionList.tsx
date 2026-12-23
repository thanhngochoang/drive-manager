import { CheckCircleIcon } from '@phosphor-icons/react';

const REASONS = [
  { title: 'Xem danh sách file', detail: 'để tính dung lượng và tìm file trùng' },
  { title: 'Xem trước, di chuyển, tải xuống và tải lên', detail: 'khi bạn chọn' },
  { title: 'Chuyển file vào thùng rác', detail: 'chỉ khi bạn chọn và xác nhận' },
  { title: 'Khôi phục hoặc dọn sạch thùng rác', detail: 'chỉ khi bạn yêu cầu' },
];

export function PermissionList() {
  return (
    <section aria-labelledby="permissions">
      <h2 id="permissions" className="font-medium">Google sẽ hỏi quyền quản lý Drive, dùng để:</h2>
      <ul className="mt-2 flex flex-col gap-1.5">
        {REASONS.map(({ title, detail }) => (
          <li key={title} className="flex items-start gap-2">
            <CheckCircleIcon size={18} className="mt-px shrink-0 text-success" aria-hidden="true" />
            <span>{title} <span className="text-muted-foreground">{detail}</span></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

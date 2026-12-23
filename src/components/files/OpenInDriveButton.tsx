import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { IconButton } from '@/ui/IconButton';
import { useOpenInDrive } from './useOpenInDrive';

export function OpenInDriveButton({ id, name }: { id: string; name: string }) {
  const openInDrive = useOpenInDrive();
  return (
    <IconButton
      label={`Mở ${name} trên Drive`}
      icon={<ArrowSquareOutIcon size={18} />}
      onClick={() => { openInDrive(id); }}
    />
  );
}

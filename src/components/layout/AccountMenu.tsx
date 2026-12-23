import { ArrowsClockwiseIcon, CaretUpDownIcon, GearIcon, InfoIcon, ListBulletsIcon, SignOutIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FailureLogDialog } from '@/components/failure-log';
import { useScan } from '@/components/scan-control';
import { SettingsDialog } from '@/components/settings';
import { useTheme } from '@/components/theme';
import { THEME_CHOICES } from '@/lib/theme';
import type { Account } from '@/types/drive';
import { Menu, MenuItem, MenuRadioGroup, MenuSeparator } from '@/ui/Menu';
import { AboutDialog } from './AboutDialog';
import { useSignOut } from './useSignOut';

export function AccountMenu({ account }: { account: Account }) {
  const { choice, setChoice } = useTheme();
  const { startFull } = useScan();
  const signOut = useSignOut();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  return (
    <>
      <Menu trigger={(
        <button type="button" aria-label={`Tài khoản ${account.email}`} className="flex w-full items-center gap-2 rounded-control px-2 py-2 text-left hover:bg-hover">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-on-primary">
            {(account.name || account.email).charAt(0).toLocaleUpperCase('vi')}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{account.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{account.email}</span>
          </span>
          <CaretUpDownIcon size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
      )}>
        <MenuRadioGroup label="Giao diện" value={choice} options={THEME_CHOICES} onChange={setChoice} />
        <MenuSeparator />
        <MenuItem icon={<GearIcon size={16} aria-hidden="true" />} onSelect={() => { setSettingsOpen(true); }}>Cài đặt…</MenuItem>
        <MenuItem icon={<ArrowsClockwiseIcon size={16} aria-hidden="true" />} onSelect={startFull}>Quét lại toàn bộ</MenuItem>
        <MenuItem icon={<ListBulletsIcon size={16} aria-hidden="true" />} onSelect={() => { setLogOpen(true); }}>Nhật ký lỗi…</MenuItem>
        <MenuItem icon={<InfoIcon size={16} aria-hidden="true" />} onSelect={() => { setAboutOpen(true); }}>Giới thiệu</MenuItem>
        <MenuItem icon={<SignOutIcon size={16} aria-hidden="true" />} onSelect={() => { signOut.mutate(); }}>Đăng xuất</MenuItem>
      </Menu>
      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      {logOpen && <FailureLogDialog onClose={() => { setLogOpen(false); }} />}
      <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
    </>
  );
}

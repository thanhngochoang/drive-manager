import { useNavigation } from '@/components/navigation';
import { UploadButton } from '@/components/transfers';
import { cn } from '@/lib/cn';
import type { Account } from '@/types/drive';
import { AccountMenu } from './AccountMenu';
import { BrandMark } from './BrandMark';
import { NAV_ITEMS } from './navItems';
import { QuotaMeter } from './QuotaMeter';
import { useOverview } from '@/components/scan-control';

export function Sidebar({ account }: { account: Account }) {
  const { route, navigate } = useNavigation();
  const { data: overview } = useOverview();
  return (
    <aside className="flex w-56 shrink-0 flex-col gap-4 border-r border-border bg-sidebar p-3">
      <div className="flex items-center gap-2.5 px-2 pt-2 text-base font-semibold"><BrandMark />Drive Manager</div>
      <UploadButton />
      <nav aria-label="Màn hình" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-0.5">
        {NAV_ITEMS.map(({ page, label, icon: Glyph }) => {
          const active = route.page === page;
          return (
            <button
              key={page} type="button" aria-current={active ? 'page' : undefined}
              onClick={() => { navigate({ page }); }}
              className={cn(
                'flex h-9 shrink-0 items-center gap-2.5 rounded-control px-2.5 text-left transition-colors duration-150',
                active ? 'bg-selected font-semibold text-primary' : 'text-muted-foreground hover:bg-hover hover:text-foreground',
              )}
            >
              <Glyph size={18} weight={active ? 'fill' : 'regular'} aria-hidden="true" />{label}
            </button>
          );
        })}
      </nav>
      {overview && <QuotaMeter quota={overview.quota} />}
      <div className="border-t border-border pt-2"><AccountMenu account={account} /></div>
    </aside>
  );
}

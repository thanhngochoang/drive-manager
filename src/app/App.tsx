import { ItemActionsProvider } from '@/components/item-actions';
import { JobsProvider } from '@/components/jobs';
import { AppShell } from '@/components/layout';
import { NavigationProvider } from '@/components/navigation';
import { ScanProvider } from '@/components/scan-control';
import { TransfersProvider } from '@/components/transfers';
import { AuthGate } from '@/features/auth';
import { ScanGate } from '@/features/scan';
import type { DriveService } from '@/services/driveService';
import { AppProviders } from './AppProviders';
import { CurrentPage } from './CurrentPage';

export function App({ service }: { service: DriveService }) {
  return (
    <AppProviders service={service}>
      <AuthGate>
        {(account) => (
          <JobsProvider>
            <ScanProvider>
              <ScanGate>
                <NavigationProvider>
                  <TransfersProvider>
                    <ItemActionsProvider>
                      <AppShell account={account}><CurrentPage /></AppShell>
                    </ItemActionsProvider>
                  </TransfersProvider>
                </NavigationProvider>
              </ScanGate>
            </ScanProvider>
          </JobsProvider>
        )}
      </AuthGate>
    </AppProviders>
  );
}

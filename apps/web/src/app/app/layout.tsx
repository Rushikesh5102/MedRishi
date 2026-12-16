import { PharmacyShell } from '@/components/pharmacy-shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <PharmacyShell>{children}</PharmacyShell>;
}

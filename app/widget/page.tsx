import { DesktopWidgetView } from '@/components/DesktopWidgetView';

export default async function WidgetPage({
  searchParams,
}: {
  searchParams: Promise<{ expand?: string }>;
}) {
  const sp = await searchParams;
  const initialExpanded = sp?.expand === '1' || sp?.expand === 'playlist' || sp?.expand === 'true';
  return <DesktopWidgetView initialExpanded={initialExpanded} />;
}

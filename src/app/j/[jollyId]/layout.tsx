import { AppFooter } from "@/components/app-footer";
import { AppHeader } from "@/components/app-header";
import { loadJollyShell } from "@/lib/jolly-shell";

export default async function JollyLayout({ children, params }: LayoutProps<"/j/[jollyId]">) {
  const { jollyId } = await params;
  const shell = await loadJollyShell(jollyId);
  return (
    <>
      <AppHeader
        jolly={{ id: shell.jolly.id, name: shell.jolly.name }}
        myJollies={shell.myJollies}
        displayName={shell.displayName}
        balance={shell.balance}
        isMarketMaker={shell.isMarketMaker}
        rank={{ rank: shell.rank, of: shell.memberCount }}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      <AppFooter />
    </>
  );
}

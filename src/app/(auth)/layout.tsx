import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
      <Logo size="md" />
      <div className="mt-8 w-full max-w-sm">{children}</div>
      <p className="mt-10 text-caption text-muted">
        Need a hand? <a className="underline" href="mailto:hello@jollymarket.fyi">hello@jollymarket.fyi</a>
      </p>
    </main>
  );
}

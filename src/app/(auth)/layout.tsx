import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
      <Logo size="md" />
      <div className="mt-8 w-full max-w-sm">{children}</div>
      <footer className="mt-10 flex flex-wrap items-center justify-center gap-x-4 text-caption text-muted">
        <span>Fictional tokens, real bragging rights.</span>
        <span>
          Need a hand?{" "}
          <a className="inline-flex min-h-11 items-center underline underline-offset-4 sm:min-h-0" href="mailto:hello@jollymarket.fyi">
            hello@jollymarket.fyi
          </a>
        </span>
      </footer>
    </main>
  );
}

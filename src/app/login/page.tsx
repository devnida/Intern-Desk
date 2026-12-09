import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata = { title: "Log in · Intern Desk" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-panel p-8 shadow-xl">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-ink text-sm font-bold text-white">
            I
          </span>
          <span className="text-lg font-semibold">Intern Desk</span>
        </div>
        <h1 className="mb-1 text-xl font-semibold">Log in</h1>
        <p className="mb-6 text-sm text-muted">Enter the password.</p>
        <Suspense>
          <LoginForm searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

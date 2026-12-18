import { Outlet } from 'react-router';

export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-8 flex items-center gap-2.5">
        <img src="/favicon.svg" alt="" className="size-10" />
        <span className="text-2xl font-bold tracking-tight">
          FitCircle <span className="text-primary">AI</span>
        </span>
      </div>
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 shadow-xs sm:p-8">
        <Outlet />
      </div>
    </div>
  );
}

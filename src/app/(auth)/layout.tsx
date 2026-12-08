export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-center justify-center gap-6 px-4 py-10">{children}</main>;
}

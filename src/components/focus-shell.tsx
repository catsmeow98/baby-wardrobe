/**
 * Covers the page, tab bar included, so a task such as the goal survey gets the whole screen. pr-0!: the app gives a page's
 * first row room for the gear in its corner (see the app layout); a full-screen page takes none.
 */
export function FocusShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto overflow-x-hidden bg-bg pr-0! pt-[var(--safe-top)]">
      <div className={`mx-auto flex flex-col gap-4 px-4 pb-[calc(4rem+var(--safe-bottom))] pt-3 ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>{children}</div>
    </div>
  );
}

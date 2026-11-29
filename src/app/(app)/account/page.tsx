import { redirect } from 'next/navigation';

/** Account is called Settings now. Old links and bookmarks land there. */
export default function AccountRedirect() {
  return redirect('/settings');
}

import { redirect } from 'next/navigation';

/**
 * Rating each item's fit is hidden for now (the ratings and the forecast math are kept). To bring it back, restore this page
 * from git history (commit "Hide brand fit for now").
 */
export default function BrandItemsPage() {
  redirect('/brands');
}

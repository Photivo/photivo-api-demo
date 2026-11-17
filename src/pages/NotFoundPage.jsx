import { Link } from 'react-router';

import { leadClass, secondaryButtonClass, titleClass } from '../styles.js';
import { usePageTitle } from '../title.js';

export function NotFoundPage() {
  usePageTitle('Not found');

  return (
    <div className="max-w-xl">
      <h1 className={titleClass}>That page is not in this demo</h1>
      <p className={leadClass}>The gallery screens are Galleries, New gallery, and Connection.</p>
      <Link to="/galleries" className={`${secondaryButtonClass} mt-6`}>Go to galleries</Link>
    </div>
  );
}

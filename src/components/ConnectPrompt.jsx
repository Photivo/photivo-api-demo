import { Link } from 'react-router';

import { leadClass, secondaryButtonClass, titleClass } from '../styles.js';

export function ConnectPrompt() {
  return (
    <div className="max-w-xl">
      <h1 className={titleClass}>Connect a studio first</h1>
      <p className={leadClass}>This page reads from the studio you connect with OAuth.</p>
      <Link to="/" className={`${secondaryButtonClass} mt-5`}>Review the connection</Link>
    </div>
  );
}

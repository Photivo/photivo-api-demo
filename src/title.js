import { useEffect } from 'react';

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Photivo API Demo` : 'Photivo API Demo';
  }, [title]);
}

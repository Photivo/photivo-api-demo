import { Route, Routes } from 'react-router';

import { Shell } from './components/Shell.jsx';
import { ConnectPage } from './pages/ConnectPage.jsx';
import { GalleriesPage } from './pages/GalleriesPage.jsx';
import { GalleryPage } from './pages/GalleryPage.jsx';
import { NewGalleryPage } from './pages/NewGalleryPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { PublishPage } from './pages/PublishPage.jsx';
import { UploadPage } from './pages/UploadPage.jsx';
import { SessionProvider } from './session.jsx';

export function App() {
  return (
    <SessionProvider>
      <Shell>
        <Routes>
          <Route path="/" element={<ConnectPage />} />
          <Route path="/galleries" element={<GalleriesPage />} />
          <Route path="/galleries/new" element={<NewGalleryPage />} />
          <Route path="/galleries/:galleryId" element={<GalleryPage />} />
          <Route path="/galleries/:galleryId/upload" element={<UploadPage />} />
          <Route path="/galleries/:galleryId/publish" element={<PublishPage key="publish" mode="publish" />} />
          <Route path="/galleries/:galleryId/unpublish" element={<PublishPage key="unpublish" mode="unpublish" />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Shell>
    </SessionProvider>
  );
}

import { formatWhen } from '../format.js';

export function PhotoGrid({ media }) {
  if (!media?.length) {
    return null;
  }

  const heroIndex = media.findIndex((item) => item.thumbUrl);

  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {media.map((item, index) => (
        <li key={item.mediaId} className="min-w-0">
          <PhotoTile item={item} isHero={index === heroIndex} />
        </li>
      ))}
    </ul>
  );
}

function PhotoTile({ item, isHero }) {
  const when = formatWhen(item.dateTaken || item.dateCreated);
  const alt = when ? `Photo, ${when}` : 'Photo, date unknown';
  const width = item.width || 320;
  const height = item.height || 320;

  if (!item.mediaReady || !item.thumbUrl) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-md bg-sheet px-2 text-center text-xs text-muted">
        {item.mediaReady ? 'Ready, but the image host is missing.' : 'Processing'}
      </div>
    );
  }

  const image = (
    <img
      src={item.thumbUrl}
      alt={alt}
      width={width}
      height={height}
      className="aspect-square h-auto w-full rounded-md bg-sheet object-cover"
      loading={isHero ? 'eager' : 'lazy'}
      fetchPriority={isHero ? 'high' : 'auto'}
      decoding="async"
    />
  );

  if (!item.largeUrl) {
    return image;
  }

  return (
    <a href={item.largeUrl} target="_blank" rel="noreferrer" className="block rounded-md text-ink transition-opacity hover:opacity-90">
      {image}
    </a>
  );
}

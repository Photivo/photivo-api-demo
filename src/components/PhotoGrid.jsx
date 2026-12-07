import { formatWhen } from '../format.js';

export function PhotoGrid({ media, selectable = false, selected, onToggle }) {
  if (!media?.length) {
    return null;
  }

  const heroIndex = media.findIndex((item) => item.thumbUrl);

  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {media.map((item, index) => {
        const isSelected = Boolean(selected?.has(item.mediaId));

        return (
          <li key={item.mediaId} className="relative min-w-0">
            <PhotoTile item={item} isHero={index === heroIndex} isSelected={isSelected} selectable={selectable} />
            {selectable ? (
              <label className="absolute left-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-line-strong bg-card shadow-card">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={isSelected}
                  onChange={() => onToggle?.(item.mediaId)}
                  aria-label="Select photo"
                />
              </label>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function PhotoTile({ item, isHero, isSelected, selectable }) {
  const when = formatWhen(item.dateTaken || item.dateCreated);
  const alt = when ? `Photo, ${when}` : 'Photo, date unknown';
  const width = item.width || 320;
  const height = item.height || 320;
  const ring = isSelected ? 'ring-2 ring-gold-ring' : '';

  if (!item.mediaReady || !item.thumbUrl) {
    return (
      <div className={`flex aspect-square items-center justify-center rounded-md bg-sheet px-2 text-center text-xs text-muted ${ring}`}>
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
      className={`aspect-square h-auto w-full rounded-md bg-sheet object-cover ${ring}`}
      loading={isHero ? 'eager' : 'lazy'}
      fetchPriority={isHero ? 'high' : 'auto'}
      decoding="async"
    />
  );

  if (!item.largeUrl || selectable) {
    return image;
  }

  return (
    <a href={item.largeUrl} target="_blank" rel="noreferrer" className="block rounded-md text-ink transition-opacity hover:opacity-90">
      {image}
    </a>
  );
}

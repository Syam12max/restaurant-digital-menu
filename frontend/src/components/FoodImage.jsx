import { useState } from 'react';
import { getFoodImageState } from '../services/imageUrl.js';

export default function FoodImage({
  src,
  alt = '',
  className = '',
  fallbackClassName = 'food-image-fallback',
  fallbackLabel = 'Image unavailable',
}) {
  const [failedImageUrl, setFailedImageUrl] = useState('');
  const image = getFoodImageState(src, failedImageUrl);

  if (image.type === 'fallback') {
    return (
      <div
        className={fallbackClassName}
        role="img"
        aria-label={alt ? `${alt} image unavailable` : fallbackLabel}
      >
        {fallbackLabel}
      </div>
    );
  }

  return <img src={image.src} alt={alt} className={className} onError={() => setFailedImageUrl(image.src)} />;
}

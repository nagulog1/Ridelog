import { cn } from '../lib/utils';

/* Free photos from Unsplash (Unsplash License), served from Unsplash's CDN at the size each screen needs. */
export const photos = {
  wetStreet: { id: '1767642321103-13dce9cf7590', by: 'Jonathan Borba', page: 'https://unsplash.com/photos/YsPawg-oIyU', alt: 'A motorcyclist riding along a wet street at night' },
  cityLights: { id: '1766910342961-fd0c105f5573', by: 'Héctor J. Rivas', page: 'https://unsplash.com/photos/pf_gooKdOD0', alt: 'A motorcyclist riding through blurred city lights' },
  bikeMilan: { id: '1550418871-e077978367bf', by: 'Andrea Ferrario', page: 'https://unsplash.com/photos/dFjqwauDaK0', alt: 'A cyclist riding down a street in Milan at night' },
  lightTrails: { id: '1755137994588-270567a6d761', by: 'Joey Zhou', page: 'https://unsplash.com/photos/sMnbkGmCuNw', alt: 'Light trails on a dark winding road' },
  openRoad: { id: '1643024258032-0ca2b2d0a11d', by: 'Chandan Shastri', page: 'https://unsplash.com/photos/VQbkvrhY7S0', alt: 'A rider on an open road at night' },
  vegas: { id: '1720401110107-bc052557f613', by: 'Samuel Branch', page: 'https://unsplash.com/photos/WyejKgcq4t8', alt: 'A rider on a sports bike in a city street at night' },
} as const;
export type PhotoKey = keyof typeof photos;

const src = (id: string, w: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=60`;

/** A photo graded into the night palette: black and white, pulled down, so the lime and white UI stays the only colour. */
export function Photo({ k, className, sizes = '100vw', eager, grade = 'dark' }: { k: PhotoKey; className?: string; sizes?: string; eager?: boolean; grade?: 'dark' | 'deep' }) {
  const p = photos[k];
  return (
    <img
      src={src(p.id, 1200)}
      srcSet={[640, 960, 1600, 2200].map(w => `${src(p.id, w)} ${w}w`).join(', ')}
      sizes={sizes}
      alt={p.alt}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
      className={cn('h-full w-full object-cover', grade === 'deep' ? 'photo-deep' : 'photo-dark', className)}
    />
  );
}

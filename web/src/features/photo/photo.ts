import { api, ApiError, errorMessage } from '../../api/client';
import { createStore, useStore } from '../../api/store';
import type { Recognition } from '../../api/types';

/** The last photo and what it may be. `unavailable`: the service does not answer. */
export interface Photo {
  picture: string | null;
  state: 'sending' | 'done' | 'unavailable' | 'failed';
  result?: Recognition;
  problem?: string;
}

// Outside of the page, so that the proposals are still there when coming back from one of them.
const store = createStore<Photo | null>(null);
export const usePhoto = () => useStore(store);

const maxSide = 1280;
let latest = 0;

function show(photo: Photo | null) {
  const old = store.get()?.picture;
  if (old && old !== photo?.picture) URL.revokeObjectURL(old);
  store.set(photo);
}

export function clearPhoto() {
  latest++;
  show(null);
}

export async function sendPhoto(file: File) {
  const mine = ++latest;
  show({ picture: null, state: 'sending' });
  let next: Photo;
  let picture: string | null = null;
  try {
    const photo = await reduce(file);
    if (mine !== latest) return;
    picture = URL.createObjectURL(photo);
    show({ picture, state: 'sending' });
    next = { picture, state: 'done', result: await api<Recognition>('POST', '/recognitions', photo) };
  } catch (error) {
    next = error instanceof ApiError && error.code === 'recognition_unavailable' ? { picture, state: 'unavailable' } : { picture, state: 'failed', problem: errorMessage(error) };
  }
  if (mine === latest) show(next);
}

/** Smaller, so that it leaves quickly. Drawing it again also leaves out the hidden data, such as the place. */
async function reduce(file: File): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new ApiError(400, 'invalid_photo'); });
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new ApiError(400, 'invalid_photo'))), 'image/jpeg', 0.85));
}

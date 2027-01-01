import { AppError } from '../../utils/app-error.js';
import { deleteStoredPhoto } from './photo.storage.js';

export async function commitPhotoChange<T>(options: {
  previous: string | null;
  next: string | null;
  commit: (previous: string | null, next: string | null) => Promise<T | null>;
}): Promise<T> {
  let saved: T | null;
  try {
    saved = await options.commit(options.previous, options.next);
  } catch (error) {
    if (options.next) await deleteStoredPhoto(options.next).catch(() => undefined);
    throw error;
  }
  if (!saved) {
    if (options.next) await deleteStoredPhoto(options.next).catch(() => undefined);
    throw new AppError(409, 'Conflict', 'The photo changed while it was being saved. Try again.');
  }
  if (options.previous && options.previous !== options.next) {
    await deleteStoredPhoto(options.previous).catch(() => undefined);
  }
  return saved;
}

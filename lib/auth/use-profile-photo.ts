import { useEffect, useState } from 'react';

import { profilePhotoUri } from '@/lib/family/photos';

export function useProfilePhoto(user: { photoUrl: string | null; updatedAt: string } | null): string | null {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.photoUrl) {
      setUri(null);
      return;
    }
    if (typeof user.photoUrl === 'string' && (user.photoUrl.startsWith('http') || user.photoUrl.startsWith('data:'))) {
      setUri(user.photoUrl);
      return;
    }
    let active = true;
    void profilePhotoUri(user.updatedAt)
      .then((next) => {
        if (active) setUri(next);
      })
      .catch(() => {
        if (active) setUri(null);
      });
    return () => {
      active = false;
    };
  }, [user?.photoUrl, user?.updatedAt]);

  return uri;
}

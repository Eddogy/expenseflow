import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { useFeedback } from '@/components/Feedback';

import { CameraPermissionError, pickReceiptPhoto, type PhotoSource } from './photo';

/** Takes or chooses a photo and explains what to do when the camera does not open; otherwise the button would seem broken. */
export function useReceiptPhoto(): (source: PhotoSource) => Promise<string | null> {
  const { t } = useTranslation();
  const { toast, confirm } = useFeedback();
  return useCallback(
    async (source) => {
      try {
        return await pickReceiptPhoto(source);
      } catch (e) {
        if (e instanceof CameraPermissionError) {
          const open = await confirm({
            title: t('The camera is not allowed'),
            text: t('Allow it in Settings → Apps → ExpenseFlow → Permissions.'),
            confirmLabel: t('Open settings'),
          });
          if (open) void Linking.openSettings();
        } else {
          toast(source === 'camera' ? t('The camera cannot be reached. Try again or choose a photo from the gallery.') : t('Could not open the photo. Choose another one.'), 'danger');
        }
        return null;
      }
    },
    [t, toast, confirm],
  );
}

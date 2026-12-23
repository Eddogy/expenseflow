import { t } from '../i18n/index.ts';
import { showToast } from './toast.ts';

/** Copies and says so. Without permission of the browser the person is asked to copy by hand. */
export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(done);
  } catch {
    showToast(t('Could not copy. Select the link and copy it yourself.'), 'danger');
  }
}

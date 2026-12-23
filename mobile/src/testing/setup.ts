import { changeLanguage } from 'i18next';

import '@/i18n';

// Tests expect English texts whatever the language of the computer; a test of Lithuanian switches to it itself
beforeEach(() => changeLanguage('en'));

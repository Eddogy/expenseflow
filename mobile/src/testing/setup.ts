import { changeLanguage } from 'i18next';

import '@/i18n';

// Tests expect English texts whatever the language of the computer; a test of Lithuanian switches to it itself
beforeEach(() => changeLanguage('en'));

// The server of the tests, instead of the one a person types at the first start
process.env.EXPO_PUBLIC_API_URL = 'http://localhost:8080';

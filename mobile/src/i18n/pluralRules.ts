// Hermes, the JavaScript engine of the app, may lack Intl.PluralRules, and i18next needs it to choose between
// "1 išlaida", "2 išlaidos" and "10 išlaidų". Only the two languages of the app are described, for whole numbers.

type Form = 'one' | 'few' | 'other';

export function pluralForm(language: string, count: number): Form {
  if (!language.startsWith('lt')) return count === 1 ? 'one' : 'other';
  const last = count % 10;
  const isTeen = count % 100 >= 11 && count % 100 <= 19;
  if (last === 1 && !isTeen) return 'one';
  return last >= 2 && !isTeen ? 'few' : 'other';
}

class PluralRules {
  private readonly language: string;

  constructor(language: string) {
    this.language = language;
  }

  select(count: number): Form {
    return pluralForm(this.language, count);
  }

  resolvedOptions() {
    return { pluralCategories: this.language.startsWith('lt') ? ['one', 'few', 'other'] : ['one', 'other'] };
  }
}

if (typeof Intl.PluralRules === 'undefined') {
  Object.defineProperty(Intl, 'PluralRules', { value: PluralRules });
}

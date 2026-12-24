import { isWordCut, shorten } from './shorten';

describe('shorten', () => {
  it('leaves a text that fits', () => {
    expect(shorten('Kelio degalai, UAB', 40)).toBe('Kelio degalai, UAB');
  });

  it('stops after a whole word', () => {
    expect(shorten('Projektą turiu nurodyti ataskaitoje.', 27)).toBe('Projektą turiu nurodyti…');
  });

  it('leaves no comma or full stop before the dots', () => {
    expect(shorten('Pas kurį klientą, kada ir kodėl', 18)).toBe('Pas kurį klientą…');
  });

  it('cuts one very long word', () => {
    expect(shorten('IMG_20261218_121945_receipt_from_the_shop.pdf', 20)).toBe('IMG_20261218_121945_…');
  });
});

describe('isWordCut', () => {
  it('sees a word that goes on in the next line', () => {
    expect(isWordCut('Dienpinigiai: Danija', ['Dienpi', 'nigiai: ', 'Danija'])).toBe(true);
  });

  it('allows lines that end between words', () => {
    expect(isWordCut('Juodos pupelės, UAB', ['Juodos ', 'pupelės, UAB'])).toBe(false);
    expect(isWordCut('Juodos pupelės, UAB', ['Juodos', 'pupelės, UAB'])).toBe(false);
  });
});

import { afterEach } from 'vitest';

// Bendri komponentų testų nustatymai. Funkcijų testai veikia „node“ aplinkoje (document nėra) – jiems čia nieko nereikia.
if (typeof document !== 'undefined') {
  // jsdom nemoka slinkti (scrollIntoView neįgyvendintas), o formos po klaidos kviečia scrollToFirstError – užkemšame
  Element.prototype.scrollIntoView = () => {};

  // Po kiekvieno testo išvalome nupieštą komponentą, kad kito testo ekranas būtų švarus
  // (įprastai tai daro pati biblioteka, bet tik su visuotiniais testų kintamaisiais, kurių neįjungiame)
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => cleanup());
}

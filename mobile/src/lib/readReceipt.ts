import type { ExpenseFormLookups } from '@/api/types';
import type { ReceiptPhoto } from '@/api/upload';
import { t } from '@/i18n';

import { valuesFromReceipt, type ExpenseFormValues } from './expenseForm';
import { RECEIPT_NUMBER, validateExpenseDate } from './format';
import { isBlurred, parseReceipt } from './receiptParser';
import { canRecognizeText, recognizeText } from './textRecognition';

interface Reading {
  photo: ReceiptPhoto;
  /** What to put into the empty fields of the form. */
  updates: Partial<ExpenseFormValues>;
  /** What to tell the person; null when this phone cannot read receipts at all. */
  message: string | null;
}

/** Reads the photo on the phone itself (ML Kit) and suggests values. The person sees everything and can correct it. */
export async function readReceipt(uri: string, current: () => ExpenseFormValues, lookups: ExpenseFormLookups, today: string): Promise<Reading> {
  const nothing: Reading = { photo: { uri, recognition: null }, updates: {}, message: null };
  if (!canRecognizeText()) return nothing; // Expo Go or a phone without Google Play services

  const result = await recognizeText(uri);
  switch (result.kind) {
    case 'unavailable':
      return { ...nothing, message: t('Reading receipts does not work on this phone. Fill in the form yourself.') };
    case 'modelLoading':
      return { ...nothing, message: t('The phone is still downloading what it needs to read receipts. Tap "Again" in a minute, or fill in the form yourself.') };
    case 'failed':
      return {
        ...nothing,
        photo: { uri, recognition: { amount: null, date: null, vendor: null, status: 'Failed' } },
        // The real reason, so that nobody blames the photo
        message: t('Could not read the receipt ({{value}}). Fill in the form yourself.', { value: result.reason.slice(0, 80) }),
      };
    case 'text':
      break;
  }

  const read = parseReceipt(result.texts, lookups.vendors, lookups.company);
  // An empty amount asks to be typed in; a wrong one is easily overlooked
  const blurred = read.amount !== null && isBlurred(read);
  const guess = blurred ? { ...read, amount: null } : read;
  const { updates, filled } = valuesFromReceipt(
    current(), // read now: the person may have typed something in the meantime
    guess,
    lookups.vendors,
    today,
    (date) => validateExpenseDate(date, today, null, lookups.hireDate) === true,
    (number) => RECEIPT_NUMBER.test(number),
  );
  const found = guess.amount !== null || guess.date !== null || guess.vendorId !== null;
  return {
    photo: { uri, recognition: { amount: guess.amount, date: guess.date, vendor: guess.vendorText, status: found ? 'Recognized' : 'Failed' } },
    updates,
    message: blurred
      ? t('The photo is blurred, so the amount is left empty. Take the photo again or type the amount yourself.')
      : filled.length > 0
        ? t('Filled in from the receipt: {{value}}. Check it.', { value: filled.join(', ') })
        : found
          ? t('The receipt was read, but the form was already filled in, so nothing changed.')
          : result.texts.join('').trim() === ''
            ? t('No text found in the photo. Take it closer and in better light, or fill in the form yourself.')
            : t('Could not read the receipt. Fill in the form yourself.'),
  };
}

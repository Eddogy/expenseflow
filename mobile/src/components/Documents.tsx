import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { refreshExpenses } from '@/api/queries';
import type { ExpenseDetails, ReceiptDto } from '@/api/types';
import { uploadReceipt } from '@/api/upload';
import type { PhotoSource } from '@/lib/photo';
import { isPicture, receiptFileQuery } from '@/lib/receiptFiles';
import { shorten } from '@/lib/shorten';
import { useReceiptPhoto } from '@/lib/useReceiptPhoto';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Icon } from './Icon';
import { Notice } from './Notice';
import { PictureViewer } from './PictureViewer';

/** At most 5 documents for an expense (the server checks the same). */
export const MAX_RECEIPTS = 5;

/** The documents of an expense. A missing one can be photographed right here, without opening the form. */
export function Documents({ expense, isMine }: { expense: ExpenseDetails; isMine: boolean }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { toast } = useFeedback();
  const client = useQueryClient();
  const takePhoto = useReceiptPhoto();
  const { receipts } = expense;

  const upload = useMutation({
    mutationFn: (uri: string) => uploadReceipt(expense.id, { uri, recognition: null }),
    onSuccess: async () => {
      toast(t('The document is added.'));
      await refreshExpenses(client);
    },
    onError: (error) => toast(errorMessage(error), 'danger'),
  });
  async function add(source: PhotoSource) {
    const uri = await takePhoto(source);
    if (uri) upload.mutate(uri);
  }

  return (
    <View style={styles.group}>
      {receipts.map((receipt) => (
        <Document key={receipt.id} receipt={receipt} />
      ))}
      {receipts.length === 0 && <Notice tone="warning" text={isMine ? t('There is no document yet, and without one your manager cannot approve the expense.') : t('There is no document, so the expense cannot be approved. Ask for it.')} />}
      {expense.permissions.canEdit && receipts.length < MAX_RECEIPTS && (
        <View style={styles.add}>
          <Button
            title={receipts.length === 0 ? t('Photograph a receipt') : t('Add one more document')}
            icon="camera"
            variant={receipts.length === 0 ? 'main' : 'second'}
            busy={upload.isPending}
            onPress={() => void add('camera')}
          />
          <Button title={t('Choose from the gallery')} variant="quiet" disabled={upload.isPending} onPress={() => void add('library')} />
        </View>
      )}
    </View>
  );
}

function Document({ receipt }: { receipt: ReceiptDto }) {
  const { t } = useTranslation();
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const picture = isPicture(receipt);
  const file = useQuery({ ...receiptFileQuery(receipt), enabled: picture });

  /** A PDF opens in the program of the phone that shows them. */
  async function openPdf() {
    const { data, error } = await file.refetch();
    if (!data) return toast(errorMessage(error), 'danger');
    const pdf = new File(data);
    if (await pdf.canPreview()) await pdf.preview();
    else toast(t('This phone has no program that opens PDF files.'), 'danger');
  }

  if (!picture) {
    return (
      <Pressable onPress={() => void openPdf().catch((e: unknown) => toast(errorMessage(e), 'danger'))} accessibilityRole="button" style={({ pressed }) => [styles.pdf, pressed && styles.pressed]}>
        {file.isFetching ? <ActivityIndicator color={colors.accent} /> : <Icon name="document" size={26} color={colors.accent} />}
        <View style={styles.pdfWords}>
          <Text style={type.strong}>{shorten(receipt.fileName, 60)}</Text>
          <Text style={type.meta}>{t('Open the PDF')}</Text>
        </View>
        <Icon name="chevronRight" size={18} color={colors.muted} />
      </Pressable>
    );
  }
  return (
    <>
      <Pressable onPress={() => file.data && setOpen(true)} accessibilityRole="button" accessibilityLabel={t('Open the document {{name}}', { name: receipt.fileName })} style={styles.tray}>
        {file.data ? (
          <Image source={{ uri: file.data }} style={styles.picture} resizeMode="contain" />
        ) : file.isError ? (
          <View style={styles.failed}>
            <Text style={type.meta}>{errorMessage(file.error)}</Text>
            <Button title={t('Try again')} variant="second" small icon="again" onPress={() => void file.refetch()} />
          </View>
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Pressable>
      <PictureViewer uri={open ? (file.data ?? null) : null} label={receipt.fileName} onClose={() => setOpen(false)} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: 12 },
  tray: { height: 280, borderRadius: 12, overflow: 'hidden', backgroundColor: t.colors.tray, alignItems: 'center', justifyContent: 'center' },
  picture: { width: '100%', height: '100%' },
  failed: { alignItems: 'center', gap: 10, padding: 20 },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 12, backgroundColor: t.colors.surface },
  pdfWords: { flex: 1, gap: 1 },
  pressed: { backgroundColor: t.colors.pressed },
  add: { gap: 4 },
}));

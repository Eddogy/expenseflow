import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';

import { api, ensureOk } from '@/api/client';
import { errorMessage } from '@/api/errors';
import { refreshExpenses } from '@/api/queries';
import type { ExpenseDetails } from '@/api/types';
import { formatDateTimeLt } from '@/lib/format';
import { makeStyles, useTheme } from '@/theme';

import { Button } from './Button';
import { useFeedback } from './Feedback';
import { Icon } from './Icon';

const MIN = 2;
const MAX = 300;

/** The manager's open question and the field for the answer. It stands first: nothing moves until it is answered. */
export function ManagerQuestion({ expense }: { expense: ExpenseDetails }) {
  const { t } = useTranslation();
  const { colors, common, type, scheme } = useTheme();
  const styles = useStyles();
  const { toast } = useFeedback();
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const question = expense.messages.filter((m) => m.kind === 'Question').pop();

  const answer = useMutation({
    mutationFn: () => ensureOk(api.POST('/api/v1/expenses/{id}/answer', { params: { path: { id: expense.id } }, body: { text: text.trim() } })),
    onSuccess: async () => {
      toast(t('Your answer is sent. The expense waits for your manager again.'));
      await refreshExpenses(client);
    },
  });
  if (!question) return null;

  const problem = tooShort ? t('Write {{min}} to {{max}} characters.', { min: MIN, max: MAX }) : answer.isError ? errorMessage(answer.error) : null;
  return (
    <View style={styles.sheet}>
      <View style={styles.head}>
        <Icon name="talk" size={24} color={colors.accent} style={styles.icon} />
        <View style={styles.words}>
          <Text style={type.meta}>
            {t('{{name}} asks', { name: question.authorName })}, {formatDateTimeLt(question.sentAt)}
          </Text>
          <Text style={styles.question}>{question.text}</Text>
        </View>
      </View>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setTooShort(false);
        }}
        multiline
        maxLength={MAX}
        placeholder={t('Your answer')}
        placeholderTextColor={colors.placeholder}
        accessibilityLabel={t('Your answer')}
        cursorColor={colors.accent}
        selectionHandleColor={colors.accent}
        selectionColor={colors.selection}
        keyboardAppearance={scheme}
      />
      {problem && (
        <Text style={common.error} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button title={t('Send the answer')} busy={answer.isPending} onPress={() => (text.trim().length < MIN ? setTooShort(true) : answer.mutate())} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  sheet: { gap: 14, padding: 16, borderRadius: 12, backgroundColor: t.colors.surface },
  head: { flexDirection: 'row', gap: 12 },
  icon: { marginTop: 1 },
  words: { flex: 1, gap: 3 },
  question: { fontSize: 18, fontWeight: '600', lineHeight: 26, color: t.colors.textStrong },
  input: {
    minHeight: 78,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: 'top',
    fontSize: 16,
    lineHeight: 23,
    color: t.colors.textStrong,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: t.colors.inputLine,
    borderBottomColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
}));

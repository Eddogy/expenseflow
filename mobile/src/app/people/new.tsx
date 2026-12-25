import { useLocalSearchParams } from 'expo-router';

import { PersonFormScreen } from '@/components/PersonFormScreen';

export default function NewPersonScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <PersonFormScreen email={email} />;
}

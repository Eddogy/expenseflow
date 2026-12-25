import { useLocalSearchParams } from 'expo-router';

import { PersonFormScreen } from '@/components/PersonFormScreen';

export default function EditPersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PersonFormScreen id={Number(id)} />;
}

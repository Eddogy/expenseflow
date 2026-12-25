/** The first letters of a person's name, so that people are found in a list by the eye. The full name always stands next to it. */
export function Initials({ name }: { name: string }) {
  const words = name.split(/\s+/).filter(Boolean);
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : undefined].map((word) => word?.charAt(0) ?? '').join('');
  return (
    <span className="initials" aria-hidden="true">
      {letters.toLocaleUpperCase('lt')}
    </span>
  );
}

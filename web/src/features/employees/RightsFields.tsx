import { useTranslation } from 'react-i18next';
import type { Role } from '../../api/types.ts';
import type { TextKey } from '../../i18n/index.ts';
import { roleLabel } from '../../lib/labels.ts';
import type { Extra, Rights } from './rights.ts';

// What a person may do besides submitting their own expenses. Each right says in one sentence what it opens.

const extras: readonly { right: Exclude<Extra, ''>; text: TextKey }[] = [
  { right: 'Accountant', text: 'Pays expenses, prepares reports, looks after vendors and projects.' },
  { right: 'Administrator', text: 'Looks after people, their rights and the audit log.' },
];

interface RightsFieldsProps {
  value: Rights;
  onChange: (rights: Rights) => void;
  /** A manager with people under them cannot lose the right: nobody would approve those people's expenses. */
  team: number;
}

export function RightsFields({ value, onChange, team }: RightsFieldsProps) {
  const { t } = useTranslation();
  return (
    <fieldset className="rights">
      <legend>{t('Everyone submits their own expenses. Tick what else this person does.')}</legend>
      <Right
        name="Manager"
        checked={value.manager}
        disabled={team > 0}
        text={
          team > 0
            ? t('Has a team of {{count}}. To take this right away, first give the team another manager.', { count: team })
            : t('Approves the expenses of their team: the people who have them chosen as their manager.')
        }
        onChange={(manager) => onChange({ ...value, manager })}
      />
      {extras.map(({ right, text }) => {
        // Whoever hands out rights must not also pay out money, so the second one is closed while the first is ticked
        const taken = value.extra !== '' && value.extra !== right;
        return (
          <Right
            key={right}
            name={right}
            checked={value.extra === right}
            disabled={taken}
            text={taken ? t('One person cannot be both an accountant and an administrator.') : t(text)}
            onChange={(on) => onChange({ ...value, extra: on ? right : '' })}
          />
        );
      })}
    </fieldset>
  );
}

interface RightProps {
  name: Exclude<Role, 'Employee'>;
  text: string;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}

/** The name is the label and the sentence is its description, so a screen reader reads them in the right order. */
function Right({ name, text, checked, disabled, onChange }: RightProps) {
  const id = `right-${name}`;
  return (
    <div className="right">
      <input type="checkbox" id={id} aria-describedby={`${id}-text`} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id}>{roleLabel(name)}</label>
      <small id={`${id}-text`}>{text}</small>
    </div>
  );
}

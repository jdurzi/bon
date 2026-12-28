import { formats } from '../../shared/account-formats';
import type { Account, AccountKind } from '../../shared/accounts';
import { useCopy } from '../i18n';

const parse = (kind: AccountKind, text: string) => {
  const value = formats[kind].tidy(text);
  return formats[kind].isValid(value) ? value : null;
};
/** What is wrong with an account as it is typed; leaving it empty is fine. */
export function problemWith(kind: AccountKind, { value, name }: Account): 'value' | 'name' | null {
  if (!value.trim()) return null;
  if (parse(kind, value) === null) return 'value';
  return name.trim() ? null : 'name';
}

export function AccountFields(props: {
  kind: AccountKind;
  account: Account;
  onChange: (account: Account) => void;
}) {
  const { kind, account, onChange } = props;
  const { t } = useCopy();
  const copy = t.accounts[kind];
  const problem = problemWith(kind, account);
  const neaten = () => {
    const value = parse(kind, account.value);
    if (value) onChange({ ...account, value: formats[kind].present(value).shown });
  };
  return (
    <>
      <h3>{copy.title}</h3>
      <input
        className="field"
        aria-label={copy.value}
        placeholder={copy.example}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        aria-invalid={problem === 'value'}
        value={account.value}
        onChange={(e) => onChange({ ...account, value: e.target.value })}
        onBlur={neaten}
      />
      {account.value.trim() && (
        <input
          className="field"
          aria-label={copy.name}
          placeholder={copy.name}
          autoComplete="name"
          maxLength={140}
          value={account.name}
          onChange={(e) => onChange({ ...account, name: e.target.value })}
        />
      )}
      <p className="note warn" role="status">
        {problem && copy.problems[problem]}
      </p>
    </>
  );
}

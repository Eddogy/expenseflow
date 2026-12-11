import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Field } from '../../components/Field.tsx';
import { PageHeader } from '../../components/PageHeader.tsx';

// Bandomoji forma (/dev/forma, tik kūrimo režime): duomenys niekur nesiunčiami.
interface DemoValues {
  name: string;
  note: string;
}

export function FormDemoPage() {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DemoValues>({ defaultValues: { name: '', note: '' }, mode: 'onSubmit', reValidateMode: 'onChange' });

  const [saved, setSaved] = useState<DemoValues | null>(null);

  return (
    <>
      <PageHeader title="Bandomoji forma" subtitle="Tik kūrimo režimas: čia matome, kaip veikia formos laukai ir klaidos." />

      <section className="panel panel-body narrow">
        {/* noValidate – klaidos lietuviškai prie laukų, ne naršyklės burbulai */}
        <form noValidate onSubmit={handleSubmit((values) => setSaved(values))}>
          <Field label="Pavadinimas" htmlFor="demo-name" required error={errors.name?.message} hint="Bent 3 ženklai.">
            {(a11y) => (
              <input
                {...a11y}
                type="text"
                className="input"
                autoComplete="off"
                {...register('name', {
                  required: 'Įveskite pavadinimą.',
                  minLength: { value: 3, message: 'Pavadinimą turi sudaryti bent 3 ženklai.' },
                })}
              />
            )}
          </Field>

          <Field label="Pastaba" htmlFor="demo-note" error={errors.note?.message} hint="Neprivaloma, iki 100 ženklų.">
            {(a11y) => (
              <textarea
                {...a11y}
                className="input"
                rows={3}
                {...register('note', { maxLength: { value: 100, message: 'Pastaba negali būti ilgesnė nei 100 ženklų.' } })}
              />
            )}
          </Field>

          <div className="form-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                reset();
                setSaved(null);
              }}
            >
              Išvalyti
            </button>
            <button type="submit" className="btn btn-primary">
              Išsaugoti
            </button>
          </div>
        </form>

        {saved && (
          <p className="field-hint" role="status">
            Forma tinka (niekur nesiųsta): „{saved.name}“.
          </p>
        )}
      </section>
    </>
  );
}

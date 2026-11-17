import type { FormEvent } from 'react'

export default function PilotAccess({ busy, onSignIn }: { busy: boolean; onSignIn: (key: string) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSignIn(String(new FormData(event.currentTarget).get('key') ?? '').trim())
  }

  return <section className="panel pilot-access">
    <div className="panel-heading"><div><h2>Доступ перевозчика</h2><p>Введите ключ, который выдал координатор пилота.</p></div></div>
    <form className="form-grid" onSubmit={submit}>
      <label className="span-2">Ключ доступа<input type="password" name="key" required autoComplete="off" maxLength={300}/></label>
      <div className="form-actions span-2"><button type="submit" className="button primary" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button></div>
    </form>
  </section>
}

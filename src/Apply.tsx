import { ArrowLeft, Check } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { pilotToday, pilotWindows } from './pilot-request'
import { Link } from './routes'
import { Brand } from './ui'

export default function Apply() {
  const requestKey = useRef('')
  const [receipt, setReceipt] = useState<{ id: number; hasContact: boolean }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const today = pilotToday()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const contact = String(form.get('contact')).trim()
    requestKey.current ||= crypto.randomUUID()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestKey: requestKey.current, baseName: String(form.get('baseName')).trim(), contact,
          volume: Number(form.get('volume')), date: String(form.get('date')), window: String(form.get('window')),
        }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok || !Number.isSafeInteger(body.id)) {
        throw new Error(body.error || 'Не удалось отправить заявку. Попробуйте ещё раз.')
      }
      setReceipt({ id: body.id, hasContact: Boolean(contact) })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось отправить заявку.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="landing apply-page">
    <header className="landing-nav">
      <Link page="landing" aria-label="EcoShalkar"><Brand/></Link>
      <Link className="text-link" page="landing"><ArrowLeft size={16}/> На главную</Link>
    </header>
    <main className="apply-content">
      <div className="apply-intro">
        <h1>Подать заявку на вывоз</h1>
        <p>Для турбаз Имантау-Шалкарской курортной зоны. Укажите, сколько отходов нужно вывезти и когда машина сможет подъехать.</p>
      </div>
      {receipt ? <section className="panel apply-card">
        <div className="apply-receipt" role="status">
          <h2><Check size={20} aria-hidden="true"/> Заявка №{receipt.id} получена</h2>
          <p>Сохраните номер заявки. Диспетчер рассмотрит её и согласует вывоз.{receipt.hasContact && ' Для связи он увидит указанный контакт.'}</p>
        </div>
        <button type="button" className="button secondary" onClick={() => { requestKey.current = ''; setReceipt(undefined) }}>Подать ещё заявку</button>
      </section> : <form className="panel form-grid apply-card" onSubmit={submit}>
        <label className="span-2">Название турбазы<input name="baseName" required minLength={2} maxLength={70} disabled={busy}/></label>
        <label>Объём отходов, м³<input name="volume" type="number" min=".1" max="100" step=".1" inputMode="decimal" required disabled={busy}/></label>
        <label>Дата вывоза<input name="date" type="date" min={today} max="9999-12-31" defaultValue={today} required disabled={busy}/></label>
        <label className="span-2">Интервал вывоза<select name="window" disabled={busy}>{pilotWindows.map((window) => <option key={window}>{window}</option>)}</select></label>
        <label className="span-2">Телефон или Telegram <span className="muted">По желанию, для связи с диспетчером</span>
          <input name="contact" maxLength={80} disabled={busy}/></label>
        {error && <p className="warning span-2" role="alert">{error}</p>}
        <div className="form-actions span-2">
          <button className="button primary" type="submit" disabled={busy}>{busy ? 'Отправляем…' : 'Отправить заявку'}</button>
        </div>
      </form>}
    </main>
  </div>
}

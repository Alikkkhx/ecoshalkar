import { ArrowDown, ArrowRight, ClipboardList, MapPinned, Route, Truck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { makeDemo } from './data'
import { juryIds } from './model'
import { estimate, optimize } from './optimizer'
import { pilotMetrics, pilotStages } from './pilot'
import RouteMap from './RouteMap'
import { Link } from './routes'
import { Brand, Comparison, PageHeading } from './ui'

const source = 'https://www.inform.kz/ru/chto-meshaet-razvitiyu-turizma-vsko-8e7ad18c'
const process = [
  { title: 'База подаёт заявку', description: 'Указывает объём отходов, дату и удобный интервал вывоза.', Icon: ClipboardList },
  { title: 'Система собирает рейс', description: 'Группирует совместимые заявки по вместимости машины и предлагает порядок остановок.', Icon: Route },
  { title: 'Перевозчик выполняет рейс', description: 'Видит загрузку и маршрут, обновляет статус рейса и связанных заявок.', Icon: Truck },
]
function RegionProblem() {
  return <p>В сентябре 2026 года Казинформ со ссылкой на региональную палату предпринимателей сообщал, что 48 баз Имантау-Шалкарской зоны возят отходы примерно за 90 км. Возможности координации заявок и совместных рейсов предстоит проверить в пилоте. <a href={source} target="_blank" rel="noreferrer">Сообщение Казинформа</a></p>
}

export function Landing() {
  const data = useMemo(() => makeDemo(), [])
  const vehicle = data.vehicles[0]
  const preview = optimize(data.requests.filter((r) => juryIds.includes(r.id)), data.bases, vehicle.capacity, vehicle.rate)
  return <div className="landing">
    <header className="landing-nav"><Link page="landing" aria-label="EcoShalkar"><Brand/></Link><Link className="button secondary" page="dashboard">Открыть платформу <ArrowRight size={16}/></Link></header>
    <main className="landing-content">
      <section className="landing-hero">
        <div><div className="landing-location"><MapPinned size={16}/> Имантау-Шалкарская курортная зона</div>
          <h1>Умная логистика<br className="desktop-break"/> для чистого туризма.</h1>
          <p>Объединяем туристические базы и перевозчиков в единую цифровую систему управления отходами.</p>
          <div className="heading-actions"><Link className="button primary" page="dashboard">Посмотреть платформу <ArrowRight size={17}/></Link><button className="button secondary" onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ block: 'start', behavior: 'instant' })}>Как это работает <ArrowDown size={16}/></button></div>
          <small>Концептуальный демонстрационный прототип</small>
        </div>
        <div className="landing-preview">
          <div className="preview-top"><Route size={18}/> Совместный рейс</div>
          <RouteMap compact bases={data.bases} trip={preview.trips[0]}/>
          <div className="preview-foot"><span>Остановки <strong>{preview.trips[0].stops.length}</strong></span><span>Расчётный пробег <strong>{preview.afterKm} км</strong></span></div>
        </div>
      </section>
      <section className="landing-split"><h2>Почему важен каждый рейс</h2><div><RegionProblem/><p>EcoShalkar помогает планировать законный вывоз отходов с учётом работы действующих перевозчиков и разрешённых пунктов приёма.</p></div></section>
      <section className="landing-section" id="how-it-works"><h2>Как работает EcoShalkar</h2><div className="feature-grid">{process.map(({ title, description, Icon }) => <article className="panel" key={title}><Icon size={24}/><h3>{title}</h3><p>{description}</p></article>)}</div></section>
      <section className="landing-split"><h2>Что даёт координация</h2><p>Когда заявки совместимы, базы могут разделить поездку и её расчётную стоимость. Перевозчики видят загрузку машин и порядок остановок, а участники получают общий статус вывоза.</p></section>
      <section className="landing-split"><h2>Для кого</h2><p>Для управляющих туристических баз и компаний по вывозу отходов. Районные координаторы смогут оценивать результаты пилота по агрегированным показателям.</p></section>
      <section className="landing-split"><h2>Что дальше</h2><p>Пилот в Имантау-Шалкарской зоне, проверка дорожных маршрутов и тарифов, затем подключение новых объектов при подтверждённом эффекте. <Link page="about">О проекте</Link></p></section>
      <section className="landing-cta"><div><h2>Проверьте сценарий совместного вывоза</h2><p>Начните с пяти демонстрационных заявок.</p></div><Link className="button primary" page="jury">Запустить демонстрацию <ArrowRight size={17}/></Link></section>
    </main>
    <footer className="landing-nav"><Brand/><span>IDEA BATTLE · DIGITAL AIMAQ</span></footer>
  </div>
}

export function About() {
  return <>
    <PageHeading title="О проекте" description="Действующий прототип для IDEA BATTLE — DIGITAL AIMAQ">
      <Link className="button primary" page="jury">Демо для жюри <ArrowRight size={16}/></Link>
    </PageHeading>
    <section className="panel about-panel"><h2>Вывоз отходов в курортной зоне</h2><RegionProblem/><p>EcoShalkar объединяет заявки туристических баз и помогает перевозчикам составлять совместные рейсы. Цель пилота в Айыртауском районе — проверить, при каких условиях такой подход сокращает пробег и расходы.</p></section>
    <div className="feature-grid">
      <article className="panel"><h3>Для туризма</h3><p>Базы видят дату и статус заявки и могут планировать вывоз в периоды высокой загрузки.</p></article>
      <article className="panel"><h3>Для бизнеса</h3><p>Перевозчики сравнивают сценарии, оценивают загрузку машин и ведут журнал рейсов.</p></article>
      <article className="panel"><h3>Для окружающей среды</h3><p>Сокращение пробега может снизить расход топлива. Этот эффект предстоит измерить в пилоте.</p></article>
    </div>
    <section className="panel about-panel"><h2>Чем отличается подход</h2><p>Телефон и мессенджеры помогают принять заявку. Платформы маршрутизации планируют работу автопарка. EcoShalkar ведёт заявки нескольких турбаз в одном месте, предлагает совместный рейс и показывает расчётную долю затрат каждой базы.</p></section>
    <section className="panel about-panel"><h2>План пилота</h2><p>Прототип доступен. Этапы ниже запланированы, показатели пилота ещё предстоит измерить.</p><ol className="pilot-list">
      {pilotStages.map(({ period, title, description }) => <li key={title}><strong>{title}</strong> <small className="muted">{period}</small><p>{description}</p></li>)}
    </ol></section>
    <section className="panel about-panel"><h2>Как измерим эффект</h2>
      <dl className="detail-list">{pilotMetrics.map(([metric, description]) => <div key={metric}><dt>{metric}</dt><dd>{description}</dd></div>)}</dl>
      <Link className="text-link" page="calculator">Сравнить с фактическим вывозом <ArrowRight size={14}/></Link>
    </section>
    <section className="panel about-panel"><h2>Кто согласует рейс и кто платит</h2><p>Базы подтверждают объём и интервал. Перевозчик проверяет маршрут, приём отходов и возможность выполнить заказ, затем согласует цену с базами. Стартовый вариант распределения — по объёму каждой базы. Участники могут договориться о другой схеме до выезда.</p><p>Гипотеза монетизации — B2B-подписка за управление заявками и рейсами для перевозчика или объединения баз. Тариф подписки предстоит проверить на интервью. Обмен данными между организациями появится при подготовке пилота.</p></section>
  </>
}

const fields = [
  { key: 'bases', name: 'Количество баз', unit: 'баз', initial: '5', min: 1, max: 10000, step: 1 },
  { key: 'volume', name: 'Объём на одну базу', unit: 'м³', initial: '2', min: .1, max: 100, step: .1 },
  { key: 'capacity', name: 'Вместимость автомобиля', unit: 'м³', initial: '12', min: .1, max: 100, step: .1 },
  { key: 'distance', name: 'До пункта приёма в одну сторону', unit: 'км', initial: '90', min: .1, max: 2000, step: .1 },
  { key: 'rate', name: 'Стоимость километра', unit: '₸/км', initial: '380', min: 0, max: 100000, step: 1 },
  { key: 'detour', name: 'Дополнительный пробег на совместный рейс', unit: 'км', initial: '40', min: 0, max: 2000, step: .1 },
]

export function Calculator() {
  const [values, setValues] = useState(() => fields.map((f) => f.initial))
  const [measured, setMeasured] = useState(false)
  const [observed, setObserved] = useState({ trips: '', km: '', cost: '' })
  const parsed = values.map((v) => v.trim() === '' ? NaN : Number(v))
  const baseline = measured ? {
    trips: Number(observed.trips),
    km: Number(observed.km),
    cost: observed.cost.trim() === '' ? NaN : Number(observed.cost),
  } : undefined
  let result, error
  try {
    if (fields.some((f, i) => !Number.isFinite(parsed[i]) || parsed[i] < f.min || parsed[i] > f.max ||
      Math.abs(parsed[i] / f.step - Math.round(parsed[i] / f.step)) > 1e-7)) {
      throw new Error('Заполните все поля допустимыми значениями.')
    }
    result = estimate(parsed[0], parsed[1], parsed[2], parsed[3], parsed[4], parsed[5], baseline)
  } catch (cause) {
    error = cause instanceof Error ? cause.message : 'Не удалось рассчитать расходы.'
  }
  return <>
    <PageHeading title="Калькулятор экономии" description="Сравните отдельные рейсы с совместным вывозом при одинаковых объёмах отходов"/>
    <div className="calculator-grid">
      <section className="panel calculator-fields">
        <div className="panel-heading"><div><h2>Параметры сценария</h2><p>Результат пересчитывается при изменении полей</p></div></div>
        <div className="form-grid">
          {fields.map((f, i) => <label key={f.key}>{f.name}<div className="unit-input"><input type="number" aria-label={f.name} min={f.min} max={f.max} step={f.step} value={values[i]} onChange={(e) => setValues(values.map((v, index) => index === i ? e.target.value : v))}/><span>{f.unit}</span></div></label>)}
        </div>
        <div className="calculator-baseline">
          <label className="baseline-toggle"><input type="checkbox" checked={measured} onChange={(e) => setMeasured(e.target.checked)}/> Использовать фактические рейсы для сравнения</label>
          {measured && <>
            <p className="muted">Возьмите общий пробег и фактическую стоимость за тот же объём отходов. Данные остаются на этой странице до обновления.</p>
            <div className="form-grid">
              {([['trips', 'Фактическое число рейсов', 1, 10000], ['km', 'Фактический пробег, км', 0.1, 1000000], ['cost', 'Фактические расходы, ₸', 1, 1000000000]] as const).map(([key, label, step, max]) =>
                <label key={key}>{label}<input type="number" min={key === 'cost' ? 0 : step} max={max} step={step} value={observed[key]} onChange={(e) => setObserved({ ...observed, [key]: e.target.value })}/></label>,
              )}
            </div>
          </>}
        </div>
      </section>
      {result ? <Comparison result={result} volume={parsed[0] * parsed[1]} measured={measured}/> : <section className="panel"><p className="warning calculator-error" role="alert">{error}</p></section>}
    </div>
    <p className="model-note">Математическая модель предполагает общий пункт приёма и одинаковый объём на каждой базе. Дополнительный пробег применяется к рейсам, которые обслуживают несколько баз. Для пилота потребуется проверить фактический маршрут и допустимость совместного вывоза.</p>
  </>
}

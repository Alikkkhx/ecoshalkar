import { ArrowUpRight, Calculator as CalculatorIcon, ClipboardList, Info, LayoutDashboard, MapPinned, Menu, MessageSquare, Plus, RotateCcw, Route, Truck, X } from 'lucide-react'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './styles.css'
import Carrier from './Carrier'
import { About, Calculator, Landing } from './Content'
import Dashboard from './Dashboard'
import { loadDemo, makeDemo, saveDemo } from './data'
import Logistics from './Logistics'
import { Bases, Requests } from './Management'
import type { Run } from './model'
import PilotDesk from './PilotDesk'
import PilotCarrier from './PilotCarrier'
import { go, Link, readPage, routeChange } from './routes'
import { Brand, Dialog } from './ui'

const navigation = [
  { key: 'dashboard', title: 'Обзор', Icon: LayoutDashboard },
  { key: 'requests', title: 'Заявки', Icon: ClipboardList },
  { key: 'bases', title: 'Базы отдыха', Icon: MapPinned },
  { key: 'logistics', title: 'Логистика', Icon: Route },
  { key: 'calculator', title: 'Калькулятор', Icon: CalculatorIcon },
  { key: 'carrier', title: 'Для перевозчиков', Icon: Truck },
  { key: 'pilot', title: 'Кабинет пилота', Icon: MessageSquare },
  { key: 'about', title: 'О проекте', Icon: Info },
] as const
function App() {
  const [page, setPage] = useState(readPage)
  const [initial] = useState(loadDemo)
  const [data, setData] = useState(initial.data)
  const [juryData, setJuryData] = useState(() => makeDemo())
  const [notice, setNotice] = useState('')
  const [warning, setWarning] = useState(initial.warning)
  const [createOpen, setCreateOpen] = useState(false)
  const [pilotCreateOpen, setPilotCreateOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [reset, setReset] = useState(false)
  const [revision, setRevision] = useState(0)
  const [pilotKey, setPilotKey] = useState('')

  useEffect(() => {
    function navigate() {
      const next = readPage()
      setPage(next)
      setMenu(false)
      setCreateOpen(false)
      if (next !== 'pilot') setPilotCreateOpen(false)
      setReset(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('popstate', navigate)
    window.addEventListener(routeChange, navigate)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('popstate', navigate)
      window.removeEventListener(routeChange, navigate)
    }
  }, [])

  useEffect(() => {
    try {
      saveDemo(data)
    } catch {
      setWarning('Хранилище браузера недоступно. Изменения сохраняются только до закрытия страницы.')
    }
  }, [data])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 4600)
    return () => window.clearTimeout(timer)
  }, [notice])

  function openRequest() {
    if (page !== 'requests') go('requests')
    setCreateOpen(true)
  }

  function openPilotRequest() {
    if (page !== 'pilot') go('pilot')
    setPilotCreateOpen(true)
  }

  function startJury() {
    setJuryData(makeDemo())
    go('jury')
  }

  function addRuns(runs: Run[]) {
    const ids = new Set(runs.flatMap((run) => run.stops.flatMap((s) => s.requestIds)))
    if (data.requests.filter((r) => ids.has(r.id) && r.status === 'Новая').length !== ids.size) {
      setNotice('Часть заявок уже запланирована. Пересчитайте маршруты.')
      return
    }
    setData((old) => ({
      ...old,
      runs: [...runs, ...old.runs],
      requests: old.requests.map((r) => ids.has(r.id) ? { ...r, status: 'Запланирована' } : r),
    }))
    setNotice(`Рейсы сохранены в кабинете перевозчика · ${runs.length}`)
  }

  if (page === 'landing') return <Landing/>
  const active = navigation.find((item) => item.key === page)
  const serverPilot = page === 'pilot' || page === 'pilot-carrier'
  const screen = {
    dashboard: () => <Dashboard data={data} startJury={startJury}/>,
    requests: () => <Requests data={data} change={setData} notice={setNotice} createOpen={createOpen} setCreateOpen={setCreateOpen} openPilotRequest={openPilotRequest}/>,
    bases: () => <Bases data={data} change={setData} notice={setNotice}/>,
    logistics: () => <Logistics data={data} jury={false} leaveJury={() => go('dashboard')} saveRuns={addRuns}/>,
    jury: () => <Logistics data={juryData} jury leaveJury={() => go('dashboard')} saveRuns={addRuns}/>,
    calculator: () => <Calculator/>,
    carrier: () => <Carrier data={data} change={setData} notice={setNotice}/>,
    pilot: () => <PilotDesk bases={data.bases} vehicles={data.vehicles} pilotKey={pilotKey} setPilotKey={setPilotKey}
      createOpen={pilotCreateOpen} setCreateOpen={setPilotCreateOpen}/>,
    'pilot-carrier': () => <PilotCarrier pilotKey={pilotKey} setPilotKey={setPilotKey}/>,
    about: () => <About/>,
  }[page]()

  return <div className="app">
    <a className="skip" href="#main-content" onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus() }}>К содержимому</a>
    {menu && <button className="nav-backdrop" onClick={() => setMenu(false)} aria-label="Закрыть навигацию"/>}
    <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><Link page="landing" aria-label="Главная EcoShalkar"><Brand/></Link><button className="icon-button nav-close" onClick={() => setMenu(false)} aria-label="Закрыть меню"><X size={20}/></button></div>
      <div className="workspace"><div className="workspace-icon"><MapPinned size={17}/></div><span><strong>Имантау–Шалкар</strong><small>{serverPilot ? 'Пространство пилота' : 'Демо-пространство'}</small></span></div>
      <nav className="nav" aria-label="Основная навигация">
        {navigation.map(({ key, title, Icon }) => <Link key={key} page={key} className={page === key || (page === 'jury' && key === 'logistics') ? 'selected' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => setMenu(false)}><Icon size={18}/>{title}</Link>)}
      </nav>
      <div className="sidebar-bottom">
        <Link page="landing" className="sidebar-link">Открыть сайт проекта <ArrowUpRight size={15}/></Link>
        {!serverPilot && <button className="sidebar-link" onClick={() => { setMenu(false); setReset(true) }}><RotateCcw size={16}/> Сбросить демо</button>}
      </div>
    </aside>
    <div className="app-body">
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button nav-toggle" aria-label="Открыть меню" onClick={() => setMenu(true)}><Menu size={21}/></button><span>Платформа</span><i>/</i><strong>{page === 'pilot-carrier' ? 'Рейсы пилота' : active?.title ?? 'Демо для жюри'}</strong></div>
        {!serverPilot && <div className="top-actions"><span className="demo-label"><i/> Демонстрационные данные</span><button className="button secondary compact-button" onClick={openRequest}><Plus size={17}/><span>Новая заявка</span></button></div>}
      </header>
      <main className="page-content" id="main-content" tabIndex={-1}>
        {warning && <div className="warning storage-warning" role="alert">{warning}<button className="icon-button" onClick={() => setWarning('')} aria-label="Закрыть предупреждение"><X size={17}/></button></div>}
        <div className="page-inner" key={page + revision}>{screen}</div>
      </main>
    </div>
    {notice && <div className="toast" role="status">{notice}<button className="icon-button" aria-label="Закрыть уведомление" onClick={() => setNotice('')}><X size={17}/></button></div>}
    {reset && <Dialog title="Восстановить исходное демо?" close={() => setReset(false)}>
      <p className="muted">Изменения баз, заявок, автомобилей и рейсов в этом браузере будут удалены.</p>
      <div className="form-actions"><button className="button secondary" onClick={() => setReset(false)}>Отмена</button><button className="button primary" onClick={() => {
        setData(makeDemo()); setJuryData(makeDemo()); setRevision(revision + 1); setReset(false); setNotice('Исходный демосценарий восстановлен')
      }}>Сбросить демо</button></div>
    </Dialog>}
  </div>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)

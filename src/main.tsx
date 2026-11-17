import { ArrowUpRight, Calculator as CalculatorIcon, ClipboardList, Info, LayoutDashboard, MapPinned, Menu, Plus, RotateCcw, Route, Truck, X } from 'lucide-react'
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
import { Brand, Dialog } from './ui'

const navigation = [
  { key: 'dashboard', title: 'Обзор', Icon: LayoutDashboard },
  { key: 'requests', title: 'Заявки', Icon: ClipboardList },
  { key: 'bases', title: 'Базы отдыха', Icon: MapPinned },
  { key: 'logistics', title: 'Логистика', Icon: Route },
  { key: 'calculator', title: 'Калькулятор', Icon: CalculatorIcon },
  { key: 'carrier', title: 'Для перевозчиков', Icon: Truck },
  { key: 'about', title: 'О проекте', Icon: Info },
] as const
type Page = typeof navigation[number]['key'] | 'landing' | 'jury'

function readPage(): Page {
  const key = location.hash.slice(1)
  return key === 'landing' || key === 'jury' ? key : navigation.find((item) => item.key === key)?.key ?? 'dashboard'
}

function App() {
  const [page, setPage] = useState(readPage)
  const [initial] = useState(loadDemo)
  const [data, setData] = useState(initial.data)
  const [juryData, setJuryData] = useState(() => makeDemo())
  const [notice, setNotice] = useState('')
  const [warning, setWarning] = useState(initial.warning)
  const [createOpen, setCreateOpen] = useState(false)
  const [menu, setMenu] = useState(false)
  const [reset, setReset] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    function navigate() {
      setPage(readPage())
      setMenu(false)
      setCreateOpen(false)
      setReset(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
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
    if (page !== 'requests') {
      setPage('requests')
      history.pushState(null, '', '#requests')
      window.scrollTo(0, 0)
    }
    setCreateOpen(true)
  }

  function startJury() {
    setJuryData(makeDemo())
    location.hash = 'jury'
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
  const screen = {
    dashboard: () => <Dashboard data={data} startJury={startJury}/>,
    requests: () => <Requests data={data} change={setData} notice={setNotice} createOpen={createOpen} setCreateOpen={setCreateOpen}/>,
    bases: () => <Bases data={data} change={setData} notice={setNotice}/>,
    logistics: () => <Logistics data={data} jury={false} leaveJury={() => { location.hash = 'dashboard' }} saveRuns={addRuns}/>,
    jury: () => <Logistics data={juryData} jury leaveJury={() => { location.hash = 'dashboard' }} saveRuns={addRuns}/>,
    calculator: () => <Calculator/>,
    carrier: () => <Carrier data={data} change={setData} notice={setNotice}/>,
    about: () => <About/>,
  }[page]()

  return <div className="app">
    <a className="skip" href="#main-content" onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus() }}>К содержимому</a>
    {menu && <button className="nav-backdrop" onClick={() => setMenu(false)} aria-label="Закрыть навигацию"/>}
    <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand"><a href="#landing" aria-label="Главная EcoShalkar"><Brand/></a><button className="icon-button nav-close" onClick={() => setMenu(false)} aria-label="Закрыть меню"><X size={20}/></button></div>
      <div className="workspace"><div className="workspace-icon"><MapPinned size={17}/></div><span><strong>Имантау–Шалкар</strong><small>Демо-пространство</small></span></div>
      <nav className="nav" aria-label="Основная навигация">
        {navigation.map(({ key, title, Icon }) => <a key={key} className={page === key || (page === 'jury' && key === 'logistics') ? 'selected' : ''} aria-current={page === key ? 'page' : undefined} href={'#' + key} onClick={() => setMenu(false)}><Icon size={18}/>{title}</a>)}
      </nav>
      <div className="sidebar-bottom">
        <a href="#landing" className="sidebar-link">Открыть сайт проекта <ArrowUpRight size={15}/></a>
        <button className="sidebar-link" onClick={() => { setMenu(false); setReset(true) }}><RotateCcw size={16}/> Сбросить демо</button>
      </div>
    </aside>
    <div className="app-body">
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button nav-toggle" aria-label="Открыть меню" onClick={() => setMenu(true)}><Menu size={21}/></button><span>Платформа</span><i>/</i><strong>{active?.title ?? 'Демо для жюри'}</strong></div>
        <div className="top-actions"><span className="demo-label"><i/> Демо-данные</span><button className="button secondary compact-button" onClick={openRequest}><Plus size={17}/><span>Новая заявка</span></button></div>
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

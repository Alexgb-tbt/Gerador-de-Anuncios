import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import seedHistory from './data/historico_anuncios.json'
import { extractPdfText } from './lib/pdf-text'
import { supabase } from './lib/supabase'
import './App.css'

const STORAGE_KEY = 'gerador-anuncios-historico-v1'
const DRAFT_KEY = 'gerador-anuncios-rascunho-v1'
const NEEDS_KEY = 'gerador-anuncios-necessidades-v1'
const NEEDS_HEADER_KEY = 'gerador-anuncios-cabecalho-necessidades-v1'
const BASE_PDFS_KEY = 'gerador-anuncios-base-pdfs-v1'
const SYNC_KEY = 'gerador-anuncios-ultima-sincronizacao-v1'
const BACKUP_KEY = 'gerador-anuncios-copia-antes-da-nuvem-v1'

// Marca o que já foi gravado na nuvem, para saber se há alterações pendentes.
function syncMark(userId, state) {
  const text = JSON.stringify(state)
  let hash = 5381
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0
  return `${userId}:${text.length}:${hash}`
}

async function saveWorkspace(userId, state) {
  const { error } = await withTimeout(
    supabase
      .from('congregation_workspaces')
      .upsert({ user_id: userId, state, updated_at: new Date().toISOString() }),
  )
  if (error) throw error
  localStorage.setItem(SYNC_KEY, syncMark(userId, state))
}

const defaultNeeds = [
  { texto: 'Prepare sua mochila de emergência', feito: false },
  { texto: 'Você pode ajudar no trabalho de fazer discípulos? w21.07 págs. 2-', feito: false },
  { texto: 'Importância de nos preparar para as reuniões', feito: false },
  { texto: '→ Você está cuidando do seu “grande escudo da fé”? w19.11 págs. 14-19', feito: false },
  { texto: '→ Achegue-se mais aos seus irmãos', feito: false },
]

const navigation = [
  ['Visão geral', 'grid'],
  ['Editor de anúncios', 'edit'],
  ['Histórico', 'clock'],
  ['Necessidades locais', 'check'],
]

function Icon({ name, size = 19 }) {
  const shapes = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    edit: <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    check: <><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    download: <><path d="M12 3v12m0 0 5-5m-5 5-5-5"/><path d="M5 21h14"/></>,
    upload: <><path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M5 20h14"/></>,
    printer: <><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v7H6z"/></>,
    trash: <><path d="M3 6h18"/><path d="M8 6V4h8v2m3 0-1 14H6L5 6"/><path d="M10 11v5m4-5v5"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/></>,
    copy: <><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
    x: <><path d="m18 6-12 12M6 6l12 12"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]}</svg>
}

function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function today() {
  return new Intl.DateTimeFormat('pt-BR').format(new Date())
}

function newBulletin() {
  return {
    id: newId(),
    titulo_geral: 'Anúncios',
    subtitulo: '',
    data: today(),
    oracao_inicial: '',
    oracao_final: '',
    assuntos: 'Assuntos',
    anuncios: [{ id: newId(), titulo: '', corpo: '', negrito_spans: [] }],
  }
}

function getStoredJson(key, fallback) {
  const value = localStorage.getItem(key)
  return value ? JSON.parse(value) : fallback
}

function withTimeout(request, milliseconds = 15000) {
  let timer
  return Promise.race([
    request,
    new Promise((_, reject) => {
      timer = window.setTimeout(
        () => reject(new Error('O Supabase não respondeu em 15 segundos. Verifique a conexão e tente novamente.')),
        milliseconds,
      )
    }),
  ]).finally(() => window.clearTimeout(timer))
}

function formatDate(dateString) {
  if (!dateString) return 'Sem data'
  return dateString
}

function parseDateTimestamp(text) {
  if (!text || typeof text !== 'string') return 0
  const brMatch = text.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/)
  if (brMatch) {
    const day = Number(brMatch[1])
    const month = Number(brMatch[2]) - 1
    const rawYear = Number(brMatch[3])
    const year = rawYear < 100 ? 2000 + rawYear : rawYear
    const ts = new Date(year, month, day).getTime()
    if (!Number.isNaN(ts)) return ts
  }
  const isoMatch = text.match(/(\d{4})[./-](\d{1,2})[./-](\d{1,2})/)
  if (isoMatch) {
    const ts = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])).getTime()
    if (!Number.isNaN(ts)) return ts
  }
  return 0
}

function bulletinSortTimestamp(item) {
  const fromField = parseDateTimestamp(item?.data)
  if (fromField) return fromField
  const fromHeader = parseDateTimestamp(`${item?.titulo_geral || ''} ${item?.subtitulo || ''}`)
  if (fromHeader) return fromHeader
  const fromAnnouncements = (item?.anuncios || [])
    .map((a) => parseDateTimestamp(`${a?.titulo || ''} ${a?.corpo || ''} ${a?.pdf_name || ''}`))
    .find((ts) => ts > 0)
  return fromAnnouncements || 0
}

function basePdfSortTimestamp(pdf) {
  return (
    parseDateTimestamp(pdf?.pdf_name) ||
    parseDateTimestamp(pdf?.bulletin_date) ||
    parseDateTimestamp(pdf?.bulletin_title) ||
    0
  )
}

function buildBulletinPdfName(bulletin) {
  const baseTitle = (bulletin?.titulo_geral || 'Anuncios').trim()
  const sub = bulletin?.subtitulo?.trim() ? ` - ${bulletin.subtitulo.trim()}` : ''
  const datePart = bulletin?.data?.trim() ? ` (${bulletin.data.trim().replace(/\//g, '-')})` : ''
  const raw = `${baseTitle}${sub}${datePart}.pdf`
  return raw.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim()
}

function mergeSpan(spans, start, end) {
  const sorted = [...spans, [start, end]].sort((a, b) => a[0] - b[0])
  return sorted.reduce((merged, current) => {
    const last = merged[merged.length - 1]
    if (last && current[0] <= last[1]) last[1] = Math.max(last[1], current[1])
    else merged.push([...current])
    return merged
  }, [])
}

function toggleBoldSpan(spans, start, end) {
  if (start >= end) return spans
  const covered = spans.some(([from, to]) => from <= start && to >= end)
  if (!covered) return mergeSpan(spans, start, end)
  return spans.flatMap(([from, to]) => {
    if (to <= start || from >= end) return [[from, to]]
    const remainder = []
    if (from < start) remainder.push([from, start])
    if (to > end) remainder.push([end, to])
    return remainder
  })
}

function FormattedText({ text, spans = [] }) {
  let offset = 0
  return text.split('\n').map((line, lineIndex) => {
    const start = offset
    const end = start + line.length
    const boundaries = new Set([start, end])
    spans.forEach(([from, to]) => {
      if (from < end && to > start) {
        boundaries.add(Math.max(from, start))
        boundaries.add(Math.min(to, end))
      }
    })
    const positions = [...boundaries].sort((a, b) => a - b)
    const pieces = positions.slice(0, -1).map((from, index) => {
      const to = positions[index + 1]
      const value = line.slice(from - start, to - start)
      return spans.some(([boldStart, boldEnd]) => boldStart <= from && boldEnd >= to)
        ? <strong key={`${lineIndex}-${index}`}>{value}</strong>
        : <Fragment key={`${lineIndex}-${index}`}>{value}</Fragment>
    })
    offset = end + 1
    return <Fragment key={lineIndex}>{pieces}{lineIndex < text.split('\n').length - 1 && <br />}</Fragment>
  })
}

function bulletinLabel(item) {
  const title = item.titulo_geral || 'Anúncios'
  const suffix = item.subtitulo?.trim() ? ` · ${item.subtitulo.trim()}` : ''
  return `${formatDate(item.data)} — ${title}${suffix}`
}

function AnnouncementCard({ item, index, canRemove, onChange, onRemove, onExtract, onOpenPdf }) {
  const bodyRef = useRef(null)
  const [message, setMessage] = useState('')

  function formatSelection() {
    const field = bodyRef.current
    const start = field.selectionStart
    const end = field.selectionEnd
    if (start === end) {
      setMessage('Selecione um trecho do texto antes de aplicar negrito.')
      field.focus()
      return
    }
    onChange({ negrito_spans: toggleBoldSpan(item.negrito_spans || [], start, end) })
    setMessage('')
    field.focus()
  }

  return (
    <article className="announcement-card">
      <div className="announcement-card-heading">
        <div className="number-badge">{String(index + 1).padStart(2, '0')}</div>
        <div className="card-heading-text"><strong>Anúncio {index + 1}</strong><span>Preencha título e conteúdo do anúncio</span></div>
        <div className="card-tools">
          <label className="small-button upload-label"><Icon name="upload" size={15} /> Importar arquivo<input type="file" accept=".pdf,.txt,.md,.csv,.json,application/pdf,text/plain,application/json" onChange={(event) => onExtract(event, item)} /></label>
          <button type="button" className="small-button bold-button" title="Negrito (Ctrl+B)" onMouseDown={(event) => event.preventDefault()} onClick={formatSelection}>B</button>
          {canRemove && <button type="button" className="small-button remove-button" title="Remover anúncio" onClick={onRemove}><Icon name="trash" size={15} /></button>}
        </div>
      </div>
      {item.pdf_path && <div className="pdf-attachment"><Icon name="file" size={14} /><span>{item.pdf_name || 'PDF original anexado'}</span><button type="button" onClick={() => onOpenPdf(item.pdf_path)}>Abrir PDF original</button></div>}
      <label className="field-label">Título do anúncio
        <input value={item.titulo} onChange={(event) => onChange({ titulo: event.target.value })} placeholder="Ex.: Reunião especial da congregação" />
      </label>
      <label className="field-label">Texto do anúncio
        <textarea ref={bodyRef} rows="5" value={item.corpo} onChange={(event) => onChange({ corpo: event.target.value })} onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
            event.preventDefault()
            formatSelection()
          }
        }} placeholder="Digite ou cole aqui o texto do anúncio..." />
      </label>
      <div className="field-hint">{message || 'Selecione um trecho e use B ou Ctrl+B para colocar em negrito.'}</div>
    </article>
  )
}

function App() {
  const [history, setHistory] = useState(() => getStoredJson(STORAGE_KEY, seedHistory))
  const [draft, setDraft] = useState(() => getStoredJson(DRAFT_KEY, null) || newBulletin())
  const [activePage, setActivePage] = useState('Visão geral')
  const [needs, setNeeds] = useState(() => getStoredJson(NEEDS_KEY, defaultNeeds))
  const [needsHeader, setNeedsHeader] = useState(() => localStorage.getItem(NEEDS_HEADER_KEY) ?? '*Necessidades locais*')
  const [basePdfs, setBasePdfs] = useState(() => getStoredJson(BASE_PDFS_KEY, []))
  const [basePdfsCollapsed, setBasePdfsCollapsed] = useState(false)
  const [previewPdfId, setPreviewPdfId] = useState(null)
  const [previewPdfUrl, setPreviewPdfUrl] = useState('')
  const [previewPdfLoading, setPreviewPdfLoading] = useState(false)
  const [previewBaseEditing, setPreviewBaseEditing] = useState(false)
  const [isWidePreview, setIsWidePreview] = useState(() => typeof window !== 'undefined' ? window.innerWidth >= 1100 : true)
  const [authUser, setAuthUser] = useState(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [authMode, setAuthMode] = useState('login')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [cloudReady, setCloudReady] = useState(false)
  const [cloudStatus, setCloudStatus] = useState(supabase ? 'Conectando à nuvem...' : 'Somente neste navegador')
  const [cloudRetry, setCloudRetry] = useState(0)
  const [toast, setToast] = useState('')
  const [postPdfPrompt, setPostPdfPrompt] = useState(false)
  const [saveStatus, setSaveStatus] = useState('Preencha um anúncio para salvar automaticamente')
  const [historyFilter, setHistoryFilter] = useState('')
  const [previewEditing, setPreviewEditing] = useState(false)
  const skipDraftHistorySyncRef = useRef(false)
  const pendingPrintAfterRenderRef = useRef(false)
  const importBackupRef = useRef(null)
  const importBasePdfRef = useRef(null)
  const userIdRef = useRef(null)

  useEffect(() => {
    const onResize = () => setIsWidePreview(window.innerWidth >= 1100)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!supabase) return undefined
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ?? null)
      setAuthReady(true)
      // O Supabase repete este evento (renovação do login, volta à aba).
      // Só recarrega se o usuário mudar; antes, isso desligava a gravação.
      const userId = session?.user?.id ?? null
      if (userId !== userIdRef.current) {
        userIdRef.current = userId
        setCloudReady(false)
      }
      if (!session) setCloudStatus('Desconectado')
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
  }, [history])

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [draft])

  useEffect(() => {
    localStorage.setItem(NEEDS_KEY, JSON.stringify(needs))
  }, [needs])

  useEffect(() => {
    localStorage.setItem(NEEDS_HEADER_KEY, needsHeader)
  }, [needsHeader])

  useEffect(() => {
    localStorage.setItem(BASE_PDFS_KEY, JSON.stringify(basePdfs))
  }, [basePdfs])

  useEffect(() => {
    if (!pendingPrintAfterRenderRef.current) return
    pendingPrintAfterRenderRef.current = false
    const timer = window.setTimeout(() => {
      window.print()
    }, 120)
    return () => window.clearTimeout(timer)
  }, [draft])

  useEffect(() => {
    if (!supabase || !authUser) return undefined
    let current = true
    setCloudReady(false)
    setCloudStatus('Carregando seus dados da nuvem...')

    async function loadWorkspace() {
      const { data, error } = await withTimeout(
        supabase
          .from('congregation_workspaces')
          .select('state')
          .eq('user_id', authUser.id)
          .maybeSingle(),
      )
      if (error) throw error

      if (!current) return
      const local = { history, draft, needs, needsHeader, basePdfs }
      const lastSync = localStorage.getItem(SYNC_KEY)
      const hasPending = lastSync?.startsWith(`${authUser.id}:`) && lastSync !== syncMark(authUser.id, local)

      if (data?.state && !hasPending) {
        const remote = data.state
        if (!Array.isArray(remote.history) || !Array.isArray(remote.needs) || !remote.draft) {
          throw new Error('Os dados da nuvem estão incompletos. Seus dados locais foram mantidos.')
        }
        const next = {
          history: remote.history,
          draft: remote.draft,
          needs: remote.needs,
          needsHeader: remote.needsHeader ?? '*Necessidades locais*',
          basePdfs: Array.isArray(remote.basePdfs) ? remote.basePdfs : [],
        }
        // Guarda uma cópia do que estava no navegador antes de substituir.
        if (!lastSync) localStorage.setItem(BACKUP_KEY, JSON.stringify(local))
        setHistory(next.history)
        setDraft(next.draft)
        setNeeds(next.needs)
        setNeedsHeader(next.needsHeader)
        setBasePdfs(next.basePdfs)
        localStorage.setItem(SYNC_KEY, syncMark(authUser.id, next))
      } else {
        // Há alterações que não chegaram à nuvem (ou a nuvem está vazia).
        await saveWorkspace(authUser.id, local)
      }

      if (current) {
        setCloudReady(true)
        setCloudStatus('Sincronizado com a nuvem')
      }
    }

    loadWorkspace().catch((error) => {
      if (current) setCloudStatus(`Falha na sincronização: ${error.message}`)
    })
    return () => { current = false }
  }, [authUser?.id, cloudRetry])

  useEffect(() => {
    if (!supabase || !authUser || !cloudReady) return undefined
    const timer = window.setTimeout(async () => {
      setCloudStatus('Sincronizando...')
      try {
        await saveWorkspace(authUser.id, { history, draft, needs, needsHeader, basePdfs })
        setCloudStatus(`Sincronizado às ${new Date().toLocaleTimeString('pt-BR')}`)
      } catch (error) {
        setCloudStatus(`Falha na sincronização: ${error.message}`)
      }
    }, 700)
    return () => window.clearTimeout(timer)
  }, [authUser?.id, cloudReady, history, draft, needs, needsHeader, basePdfs])

  useEffect(() => {
    if (skipDraftHistorySyncRef.current) {
      skipDraftHistorySyncRef.current = false
      return undefined
    }
    const ready = draft.anuncios.filter((item) => item.titulo.trim() || item.corpo.trim())
    if (!ready.length || ready.some((item) => !item.titulo.trim() || !item.corpo.trim())) {
      setSaveStatus(ready.length
        ? 'Rascunho salvo automaticamente — complete o título e o texto para incluir no histórico'
        : 'Rascunho salvo automaticamente neste navegador')
      return undefined
    }
    setSaveStatus('Salvando anúncios...')
    const timer = window.setTimeout(() => {
      const record = {
        id: draft.id,
        titulo_geral: draft.titulo_geral,
        subtitulo: draft.subtitulo,
        data: draft.data,
        oracao_inicial: draft.oracao_inicial,
        oracao_final: draft.oracao_final,
        assuntos: draft.assuntos,
        anuncios: draft.anuncios.map((item) => ({
          titulo: item.titulo,
          corpo: item.corpo,
          negrito_spans: item.negrito_spans || [],
          ...(item.pdf_path ? { pdf_path: item.pdf_path, pdf_name: item.pdf_name } : {}),
        })),
        atualizado_em: new Date().toLocaleString('pt-BR'),
      }
      setHistory((current) => [record, ...current.filter((item) => item.id !== record.id)])
      setSaveStatus(`Salvo automaticamente às ${new Date().toLocaleTimeString('pt-BR')}`)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [draft])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 3600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const sortedHistory = useMemo(() => [...history].sort((a, b) => {
    const diff = bulletinSortTimestamp(b) - bulletinSortTimestamp(a)
    if (diff !== 0) return diff
    return buildBulletinPdfName(a).localeCompare(buildBulletinPdfName(b), 'pt-BR')
  }), [history])

  const filteredHistory = useMemo(() => sortedHistory.filter((item) => (
    `${item.titulo_geral} ${item.subtitulo || ''} ${item.data || ''}`.toLowerCase().includes(historyFilter.toLowerCase())
  )), [sortedHistory, historyFilter])

  const sortedBasePdfs = useMemo(() => [...basePdfs].sort((a, b) => {
    const tsA = basePdfSortTimestamp(a)
    const tsB = basePdfSortTimestamp(b)
    if (tsA && tsB && tsB !== tsA) return tsB - tsA
    if (tsA && !tsB) return -1
    if (!tsA && tsB) return 1
    return (b.pdf_name || '').localeCompare(a.pdf_name || '', 'pt-BR', { sensitivity: 'base' })
  }), [basePdfs])

  const previewPdfRecord = useMemo(
    () => basePdfs.find((item) => item.id === previewPdfId) || null,
    [basePdfs, previewPdfId],
  )

  const totalAnnouncements = history.reduce((total, record) => total + (record.anuncios?.length || 0), 0)
  const completedNeeds = needs.filter((item) => item.feito).length
  const recentHistory = sortedHistory.slice(0, 4)

  async function submitAuth(event) {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    setAuthNotice('')
    try {
      const result = authMode === 'signup'
        ? await supabase.auth.signUp({ email: authEmail, password: authPassword })
        : await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword })
      if (result.error) throw result.error
      if (authMode === 'signup' && !result.data.session) {
        setAuthNotice('Conta criada. Confira seu e-mail para confirmar o cadastro e depois entre.')
      } else if (authMode === 'signup') {
        setAuthNotice('Conta criada e conectada.')
      }
    } catch (error) {
      setAuthError(error.message || 'Não foi possível entrar. Tente novamente.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) setToast(`Não foi possível sair: ${error.message}`)
  }

  function updateDraft(patch) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  function addAnnouncement() {
    updateDraft({ anuncios: [...draft.anuncios, { id: newId(), titulo: '', corpo: '', negrito_spans: [] }] })
  }

  function updateAnnouncement(id, patch) {
    updateDraft({ anuncios: draft.anuncios.map((item) => item.id === id ? { ...item, ...patch } : item) })
  }

  function removeAnnouncement(id) {
    if (draft.anuncios.length < 2) return
    updateDraft({ anuncios: draft.anuncios.filter((item) => item.id !== id) })
  }

  function startNewBulletin() {
    setPostPdfPrompt(false)
    setDraft(newBulletin())
    setSaveStatus('Novo anúncio — preencha os campos para salvar')
    setActivePage('Editor de anúncios')
  }

  function openBulletin(item) {
    setPostPdfPrompt(false)
    setDraft({
      ...item,
      anuncios: (item.anuncios || []).map((announcement) => ({ ...announcement, id: newId(), negrito_spans: announcement.negrito_spans || [] })),
    })
    setSaveStatus('Anúncios carregados — alterações serão salvas automaticamente')
    setActivePage('Editor de anúncios')
  }

  function removeBulletin(id) {
    const item = history.find((entry) => entry.id === id)
    if (!item || !window.confirm(`Apagar do histórico "${bulletinLabel(item)}"?`)) return
    setHistory((current) => current.filter((entry) => entry.id !== id))
    if (draft.id === id) {
      skipDraftHistorySyncRef.current = true
      setDraft(newBulletin())
    }
    setToast('Anúncio removido do histórico.')
  }

  async function extractExistingBulletinPdf(item) {
    const attached = (item.anuncios || []).find((announcement) => announcement.pdf_path)

    if (!attached?.pdf_path) {
      setToast('Este anúncio não tem PDF original anexado para extrair.')
      return
    }

    if (!supabase || !authUser) {
      setToast('Entre na conta sincronizada para extrair o PDF da base.')
      return
    }

    const { data, error } = await supabase.storage
      .from('bulletin-pdfs')
      .createSignedUrl(attached.pdf_path, 300)

    if (error) {
      setToast(`Não foi possível extrair o PDF: ${error.message}`)
      return
    }

    const fileName = attached.pdf_name || buildBulletinPdfName(item)
    const entry = {
      id: newId(),
      bulletin_id: item.id,
      bulletin_title: item.titulo_geral || 'Anúncios',
      bulletin_date: item.data || '',
      pdf_path: attached.pdf_path,
      pdf_name: fileName,
      extraido_em: new Date().toLocaleString('pt-BR'),
    }

    setBasePdfs((current) => {
      const exists = current.some(
        (row) => row.bulletin_id === item.id && row.pdf_path === attached.pdf_path,
      )
      return exists ? current : [entry, ...current]
    })

    try {
      const response = await fetch(data.signedUrl)
      if (!response.ok) throw new Error('Falha ao baixar o ficheiro.')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()
      URL.revokeObjectURL(url)
      setToast('PDF extraído e guardado na base sem alterar o anúncio.')
    } catch {
      const link = document.createElement('a')
      link.href = data.signedUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.click()
      setToast('PDF aberto para extração; registo mantido na base sem alterar o anúncio.')
    }
  }

  function sendDraftToBaseAndExit() {
    const attached = (draft.anuncios || []).find((announcement) => announcement.pdf_path)
    const pdfName = attached?.pdf_name || buildBulletinPdfName(draft)
    const snapshot = {
      id: draft.id,
      titulo_geral: draft.titulo_geral,
      subtitulo: draft.subtitulo,
      data: draft.data,
      oracao_inicial: draft.oracao_inicial,
      oracao_final: draft.oracao_final,
      assuntos: draft.assuntos,
      anuncios: (draft.anuncios || []).map((item) => ({
        titulo: item.titulo,
        corpo: item.corpo,
        negrito_spans: item.negrito_spans || [],
        ...(item.pdf_path ? { pdf_path: item.pdf_path, pdf_name: item.pdf_name } : {}),
      })),
    }

    const entry = {
      id: newId(),
      bulletin_id: draft.id,
      bulletin_title: draft.titulo_geral || 'Anúncios',
      bulletin_date: draft.data || '',
      pdf_path: attached?.pdf_path || null,
      pdf_name: pdfName,
      bulletin_snapshot: snapshot,
      extraido_em: new Date().toLocaleString('pt-BR'),
    }

    setBasePdfs((current) => [
      entry,
      ...current.filter((row) => row.bulletin_id !== draft.id && (row.pdf_name !== pdfName || row.pdf_path !== entry.pdf_path)),
    ])
    setHistory((current) => current.filter((item) => item.id !== draft.id))
    skipDraftHistorySyncRef.current = true
    setDraft(newBulletin())
    setPostPdfPrompt(false)
    setBasePdfsCollapsed(false)
    setActivePage('Histórico')
    setToast(`"${pdfName}" movido para PDFs guardados na base.`)
  }

  async function importPdfToBase(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setToast('Selecione um arquivo em formato PDF.')
      return
    }

    if (!supabase || !authUser) {
      setToast('Entre na conta sincronizada para guardar o PDF na base.')
      return
    }

    if (file.size > 20 * 1024 * 1024) {
      setToast('O PDF deve ter no máximo 20 MB.')
      return
    }

    try {
      const path = `${authUser.id}/base/${newId()}.pdf`
      const { error } = await supabase.storage
        .from('bulletin-pdfs')
        .upload(path, file, { contentType: 'application/pdf', upsert: false })
      if (error) throw error

      const entry = {
        id: newId(),
        pdf_path: path,
        pdf_name: file.name,
        extraido_em: new Date().toLocaleString('pt-BR'),
      }

      setBasePdfs((current) => [entry, ...current])
      setBasePdfsCollapsed(false)
      setToast(`PDF "${file.name}" guardado na base sem alterar nenhum anúncio.`)
    } catch (error) {
      setToast(`Não foi possível importar o PDF: ${error.message}`)
    }
  }

  async function extractText(event, item) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['pdf', 'txt', 'md', 'csv', 'json'].includes(extension)) {
      setToast('A extração aceita PDF, TXT, MD, CSV e JSON. Para DOCX, copie o texto e cole no campo.')
      return
    }
    try {
      let text = extension === 'pdf' ? await extractPdfText(file) : await file.text()
      if (extension === 'json') text = JSON.stringify(JSON.parse(text), null, 2)
      let attachment = {}
      if (extension === 'pdf') {
        if (!supabase || !authUser) {
          setToast('Entre na conta sincronizada para guardar o PDF original com segurança.')
          return
        }
        if (file.size > 20 * 1024 * 1024) {
          setToast('O PDF deve ter no máximo 20 MB.')
          return
        }
        const path = `${authUser.id}/${draft.id}/${item.id}/${newId()}.pdf`
        const { error } = await supabase.storage
          .from('bulletin-pdfs')
          .upload(path, file, { contentType: 'application/pdf', upsert: false })
        if (error) throw error
        attachment = { pdf_path: path, pdf_name: file.name }
      }
      updateAnnouncement(item.id, {
        ...attachment,
        ...(text.trim() ? { corpo: text.trim() } : {}),
      })
      setToast(extension === 'pdf'
        ? text.trim()
          ? `PDF original guardado e texto importado de ${file.name}.`
          : `PDF original guardado. Não havia texto selecionável; o texto pode ser digitado no campo.`
        : `Texto importado de ${file.name}.`)
    } catch (error) {
      setToast(`Não foi possível ler o arquivo: ${error.message}`)
    }
  }

  async function openPdfPreview(pdf) {
    if (previewPdfId === pdf.id) {
      setPreviewPdfId(null)
      setPreviewPdfUrl('')
      setPreviewBaseEditing(false)
      return
    }

    setPreviewPdfId(pdf.id)
    setPreviewPdfUrl('')
    setPreviewBaseEditing(false)

    if (!pdf.pdf_path) return

    if (!supabase || !authUser) {
      setToast('Entre na conta para carregar a prévia do PDF na nuvem.')
      return
    }

    setPreviewPdfLoading(true)
    const { data, error } = await supabase.storage
      .from('bulletin-pdfs')
      .createSignedUrl(pdf.pdf_path, 300)
    setPreviewPdfLoading(false)

    if (error) {
      setToast(`Não foi possível carregar a prévia: ${error.message}`)
      return
    }
    setPreviewPdfUrl(data.signedUrl)
  }

  function updateBaseSnapshot(pdfId, patch) {
    setBasePdfs((current) => current.map((row) => {
      if (row.id !== pdfId || !row.bulletin_snapshot) return row
      const nextSnapshot = { ...row.bulletin_snapshot, ...patch }
      return {
        ...row,
        bulletin_title: nextSnapshot.titulo_geral || row.bulletin_title,
        bulletin_date: nextSnapshot.data || row.bulletin_date,
        bulletin_snapshot: nextSnapshot,
        extraido_em: new Date().toLocaleString('pt-BR'),
      }
    }))
  }

  function updateBaseSnapshotAnnouncement(pdfId, index, patch) {
    setBasePdfs((current) => current.map((row) => {
      if (row.id !== pdfId || !row.bulletin_snapshot) return row
      const list = [...(row.bulletin_snapshot.anuncios || [])]
      list[index] = { ...(list[index] || {}), ...patch }
      return {
        ...row,
        bulletin_snapshot: { ...row.bulletin_snapshot, anuncios: list },
        extraido_em: new Date().toLocaleString('pt-BR'),
      }
    }))
  }

  function printSnapshot(snapshot) {
    if (!snapshot) return
    skipDraftHistorySyncRef.current = true
    setDraft({
      ...snapshot,
      anuncios: (snapshot.anuncios || []).map((announcement) => ({
        ...announcement,
        id: newId(),
        negrito_spans: announcement.negrito_spans || [],
      })),
    })
    pendingPrintAfterRenderRef.current = true
    setToast('Abrindo visualização de impressão do boletim.')
  }

  async function openPdfAttachment(path, record = null) {
    if (!path) {
      const snapshot = record?.bulletin_snapshot || history.find((item) => item.id === record?.bulletin_id)
      if (snapshot) {
        printSnapshot(snapshot)
        return
      }
      setToast('Este registro antigo não possui arquivo na nuvem nem conteúdo salvo para impressão.')
      return
    }
    if (!supabase || !authUser) {
      setToast('Entre na conta para abrir o PDF original salvo na nuvem.')
      return
    }
    const { data, error } = await supabase.storage
      .from('bulletin-pdfs')
      .createSignedUrl(path, 300)
    if (error) {
      setToast(`Não foi possível abrir o PDF: ${error.message}`)
      return
    }
    const link = document.createElement('a')
    link.href = data.signedUrl
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.click()
  }

  async function extractNeeds(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const extension = file.name.split('.').pop()?.toLowerCase()
    if (!['pdf', 'txt', 'md', 'csv', 'json'].includes(extension)) {
      setToast('A extração de temas aceita PDF, TXT, MD, CSV e JSON. Para DOCX, copie o texto para um arquivo TXT.')
      return
    }
    try {
      const text = extension === 'pdf' ? await extractPdfText(file) : await file.text()
      const lines = text.split(/\r?\n/)
        .map((line) => line.trim().replace(/^(?:→\s*)?Tema\s*\d+\s*:\s*/i, ''))
        .filter((line) => line && line.toLowerCase() !== '*necessidades locais*')
      if (!lines.length) {
        setToast('Nenhum tema foi encontrado no arquivo.')
        return
      }
      setNeeds(lines.map((texto) => ({ texto, feito: false })))
      setToast(`${lines.length} tema(s) importado(s) de ${file.name}.`)
    } catch (error) {
      setToast(`Não foi possível ler o arquivo: ${error.message}`)
    }
  }

  async function copyNeeds() {
    const lines = needs.map((item, index) => {
      const line = `Tema ${index + 1}: ${item.texto.trim()}`
      return item.feito ? `~${line}~` : line
    }).filter((line) => line.trim())
    const content = [needsHeader.trim(), ...lines].filter(Boolean).join('\n\n')
    if (!content) {
      setToast('Adicione pelo menos um tema antes de copiar.')
      return
    }
    try {
      await navigator.clipboard.writeText(content)
      setToast('Texto copiado. Agora é só colar no WhatsApp.')
    } catch (error) {
      setToast(`Não foi possível acessar a área de transferência: ${error.message}`)
    }
  }

  function exportBackup() {
    const content = JSON.stringify(sortedHistory, null, 2)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'historico_anuncios.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function importBackup(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const imported = JSON.parse(await file.text())
      if (!Array.isArray(imported) || imported.some((item) => !item || !Array.isArray(item.anuncios))) {
        throw new Error('O arquivo não tem o formato esperado para histórico de anúncios.')
      }
      const merged = [...imported, ...history.filter((old) => !imported.some((item) => item.id === old.id))]
      setHistory(merged)
      setToast(`${imported.length} anúncio(s) importado(s).`)
    } catch (error) {
      setToast(`Falha ao importar o histórico: ${error.message}`)
    }
  }

  function printBulletin() {
    const valid = draft.anuncios.filter((item) => item.titulo.trim() && item.corpo.trim())
    if (!valid.length || valid.length !== draft.anuncios.filter((item) => item.titulo.trim() || item.corpo.trim()).length) {
      setToast('Preencha título e texto de todos os anúncios antes de gerar o PDF.')
      return
    }
    window.print()
    setPostPdfPrompt(true)
  }

  const pageTitle = activePage === 'Visão geral' ? 'Visão geral' : activePage

  if (supabase && !authReady) {
    return <div className="auth-page"><div className="auth-card"><div className="brand-mark"><Icon name="file" size={20} /></div><h1>Conectando com segurança...</h1><p>Aguarde enquanto verificamos sua sessão.</p></div></div>
  }

  if (supabase && !authUser) {
    return (
      <div className="auth-page">
        <form className="auth-card" onSubmit={submitAuth}>
          <div className="auth-brand"><div className="brand-mark"><Icon name="file" size={20} /></div><span>Congregação Alfredo Chaves</span></div>
          <p className="eyebrow">SINCRONIZAÇÃO SEGURA</p>
          <h1>{authMode === 'login' ? 'Entre na sua conta' : 'Crie sua conta'}</h1>
          <p className="auth-description">Acesse seus anúncios e temas em qualquer dispositivo.</p>
          <label className="field-label">E-mail<input type="email" autoComplete="email" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="voce@email.com" /></label>
          <label className="field-label">Senha<input type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength="6" required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder="Sua senha" /></label>
          {authError && <p className="auth-error" role="alert">{authError}</p>}
          {authNotice && <p className="auth-notice" role="status">{authNotice}</p>}
          <button className="primary-button auth-submit" type="submit" disabled={authBusy}>{authBusy ? 'Aguarde...' : authMode === 'login' ? 'Entrar' : 'Criar conta'}</button>
          <button className="auth-mode-button" type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setAuthError(''); setAuthNotice('') }}>
            {authMode === 'login' ? 'Ainda não tem conta? Criar uma conta' : 'Já tem uma conta? Entrar'}
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Icon name="file" size={20} /></div>
          <div><strong>Gerador de</strong><span>Anúncios</span></div>
        </div>
        <nav className="nav">
          <p className="nav-label">ESPAÇO DE TRABALHO</p>
          {navigation.map(([label, icon]) => (
            <button key={label} className={activePage === label ? 'nav-item active' : 'nav-item'} onClick={() => { setPostPdfPrompt(false); setActivePage(label) }}>
              <Icon name={icon} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-note"><span className={supabase && cloudReady ? 'local-indicator cloud-indicator' : 'local-indicator'} />{cloudStatus}</div>
        <div className="sidebar-bottom"><div className="profile"><div className="avatar">AC</div><div><strong>{authUser?.email || 'Congregação'}</strong><span>{supabase ? 'Conta sincronizada' : 'Alfredo Chaves'}</span></div></div>{authUser && <button className="sign-out-button" onClick={signOut}>Sair da conta</button>}</div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div><p className="eyebrow">GERENCIAMENTO DE BOLETINS</p><h1>{pageTitle}</h1></div>
          <div className="topbar-actions">
            {activePage === 'Editor de anúncios' && <span className="save-status">{saveStatus}</span>}
            {activePage === 'Editor de anúncios' && <button className="secondary-button" onClick={printBulletin}><Icon name="printer" size={16} /> Gerar PDF</button>}
            {activePage === 'Editor de anúncios' && <button className="secondary-button" onClick={sendDraftToBaseAndExit}>Guardar na base e sair</button>}
            <button className="primary-button" onClick={startNewBulletin}><Icon name="plus" size={17} /> Novo anúncio</button>
          </div>
        </header>
        {activePage === 'Editor de anúncios' && postPdfPrompt && (
          <div className="cloud-setup-notice" role="status" style={{ margin: '14px 34px 0', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <strong>PDF gerado ({buildBulletinPdfName(draft)}).</strong>
              <span> Deseja levar para PDFs guardados na base e sair do editor?</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="primary-button" onClick={sendDraftToBaseAndExit}>Levar para base e sair</button>
              <button type="button" className="secondary-button" onClick={() => setPostPdfPrompt(false)}>Continuar editando</button>
            </div>
          </div>
        )}
        {cloudStatus.startsWith('Falha na sincronização:') && (
          <div className="cloud-error-banner" role="alert">
            <span>{cloudStatus}. Suas alterações continuam salvas neste navegador.</span>
            <button className="secondary-button" onClick={() => setCloudRetry((value) => value + 1)}>Tentar novamente</button>
          </div>
        )}

        {activePage === 'Visão geral' && (
          <div className="content">
            {!supabase && <div className="cloud-setup-notice"><strong>Sincronização entre dispositivos ainda não configurada.</strong><span>Configure as chaves do seu projeto Supabase para acessar seus dados em outros navegadores e aparelhos.</span></div>}
            <section className="welcome-banner">
              <div className="welcome-mark"><Icon name="file" size={23} /></div>
              <div><p className="eyebrow">BEM-VINDO AO SEU ESPAÇO DE TRABALHO</p><h2>Organize os anúncios da congregação</h2><p>Crie anúncios, acompanhe o histórico e prepare as necessidades locais em um só lugar.</p></div>
              <button className="primary-button" onClick={startNewBulletin}><Icon name="plus" size={17} /> Criar anúncios</button>
            </section>
            <section className="stats-grid">
              <article className="stat-card"><div className="stat-icon blue"><Icon name="file" /></div><div><span>Anúncios salvos</span><strong>{history.length}</strong><small>No histórico local</small></div></article>
              <article className="stat-card"><div className="stat-icon green"><Icon name="edit" /></div><div><span>Anúncios registrados</span><strong>{totalAnnouncements}</strong><small>Em todas as listas</small></div></article>
              <article className="stat-card"><div className="stat-icon violet"><Icon name="check" /></div><div><span>Temas concluídos</span><strong>{completedNeeds}<small className="stat-total"> / {needs.length}</small></strong><small>Necessidades locais</small></div></article>
              <article className="stat-card"><div className="stat-icon orange"><Icon name="clock" /></div><div><span>Anúncio mais recente</span><strong className="date-stat">{sortedHistory[0]?.data || '—'}</strong><small>{sortedHistory[0]?.titulo_geral || 'Ainda não há anúncios'}</small></div></article>
            </section>
            <div className="dashboard-grid">
              <section className="panel">
                <div className="panel-header"><div><h2>Anúncios recentes</h2><p>Abra uma lista para continuar editando</p></div><button className="text-button" onClick={() => setActivePage('Histórico')}>Ver histórico</button></div>
                <div className="bulletin-list">
                  {recentHistory.length ? recentHistory.map((item) => (
                    <div className="bulletin-row" key={item.id}>
                      <div className="bulletin-icon"><Icon name="file" size={18} /></div>
                      <button className="bulletin-main" onClick={() => openBulletin(item)}><strong>{item.titulo_geral || 'Anúncios'}{item.subtitulo ? ` · ${item.subtitulo}` : ''}</strong><span>{formatDate(item.data)} <i>·</i> {item.anuncios?.length || 0} anúncio(s)</span></button>
                      <button className="open-button" aria-label="Abrir anúncios" onClick={() => openBulletin(item)}><Icon name="chevron" size={18} /></button>
                    </div>
                  )) : <div className="empty-state">Suas listas de anúncios aparecerão aqui.</div>}
                </div>
              </section>
              <section className="panel quick-panel">
                <div className="panel-header"><div><h2>Acesso rápido</h2><p>Continue de onde parou</p></div></div>
                <div className="quick-actions">
                  <button onClick={startNewBulletin}><span className="quick-icon blue"><Icon name="plus" /></span><span><strong>Criar novos anúncios</strong><small>Começar uma nova lista</small></span><Icon name="chevron" size={16} /></button>
                  <button onClick={() => setActivePage('Necessidades locais')}><span className="quick-icon green"><Icon name="check" /></span><span><strong>Necessidades locais</strong><small>{needs.length} tema(s) na lista</small></span><Icon name="chevron" size={16} /></button>
                  <button onClick={exportBackup}><span className="quick-icon violet"><Icon name="download" /></span><span><strong>Fazer cópia de segurança</strong><small>Baixar o histórico em JSON</small></span><Icon name="chevron" size={16} /></button>
                </div>
              </section>
            </div>
          </div>
        )}

        {activePage === 'Editor de anúncios' && (
          <div className="content editor-content">
            <div className="editor-toolbar">
              <div><span className="status-dot" />{saveStatus}</div>
              <div className="editor-toolbar-actions"><button className="secondary-button" onClick={() => setActivePage('Histórico')}><Icon name="clock" size={16} /> Histórico</button><button className="secondary-button" onClick={addAnnouncement}><Icon name="plus" size={16} /> Adicionar anúncio</button></div>
            </div>
            <div className="editor-grid">
              <section className="editor-column">
                <section className="panel form-panel">
                  <div className="panel-header"><div><h2>Informações dos anúncios</h2><p>Dados que aparecem no cabeçalho</p></div></div>
                  <div className="bulletin-fields">
                    <label className="field-label">Título<input value={draft.titulo_geral} onChange={(event) => updateDraft({ titulo_geral: event.target.value })} placeholder="Anúncios" /></label>
                    <label className="field-label">Subtítulo<input value={draft.subtitulo} onChange={(event) => updateDraft({ subtitulo: event.target.value })} placeholder="Opcional" /></label>
                    <label className="field-label">Data<input value={draft.data} onChange={(event) => updateDraft({ data: event.target.value })} placeholder="DD/MM/AAAA" /></label>
                    <label className="field-label">Oração inicial<input value={draft.oracao_inicial} onChange={(event) => updateDraft({ oracao_inicial: event.target.value })} placeholder="Nome (opcional)" /></label>
                    <label className="field-label">Oração final<input value={draft.oracao_final} onChange={(event) => updateDraft({ oracao_final: event.target.value })} placeholder="Nome (opcional)" /></label>
                    <label className="field-label field-wide">Assuntos<input value={draft.assuntos} onChange={(event) => updateDraft({ assuntos: event.target.value })} placeholder="Assuntos" /></label>
                  </div>
                </section>
                <section className="announcement-section">
                  <div className="section-heading"><div><h2>Anúncios</h2><p>Adicione o título e o texto de cada item</p></div><span className="item-count">{draft.anuncios.length}</span></div>
                  {draft.anuncios.map((item, index) => <AnnouncementCard key={item.id} item={item} index={index} canRemove={draft.anuncios.length > 1} onChange={(patch) => updateAnnouncement(item.id, patch)} onRemove={() => removeAnnouncement(item.id)} onExtract={extractText} onOpenPdf={openPdfAttachment} />)}
                  <button className="add-card-button" onClick={addAnnouncement}><Icon name="plus" size={17} /> Adicionar outro anúncio</button>
                </section>
              </section>
              <aside className="preview-panel">
                <div className="preview-heading">
                  <div><h2>Prévia dos anúncios</h2><p>{previewEditing ? 'Edite os campos diretamente nesta prévia' : 'Visualização para impressão'}</p></div>
                  <div className="preview-heading-actions">
                    <button type="button" className="small-button" onClick={() => setPreviewEditing((editing) => !editing)}>{previewEditing ? 'Concluir edição' : 'Editar prévia'}</button>
                    <button className="icon-button" title="Gerar PDF" onClick={printBulletin}><Icon name="printer" size={17} /></button>
                  </div>
                </div>
                <article className="bulletin-preview">
                  <h2>{previewEditing
                    ? <input className="preview-edit-field preview-edit-main-title" aria-label="Título geral" value={draft.titulo_geral} onChange={(event) => updateDraft({ titulo_geral: event.target.value })} />
                    : draft.titulo_geral || 'Anúncios'}</h2>
                  {(previewEditing || draft.subtitulo) && (previewEditing
                    ? <h3><input className="preview-edit-field preview-edit-subtitle" aria-label="Subtítulo" value={draft.subtitulo} onChange={(event) => updateDraft({ subtitulo: event.target.value })} /></h3>
                    : <h3>{draft.subtitulo}</h3>)}
                  {(previewEditing || draft.data) && (previewEditing
                    ? <div className="preview-date"><input className="preview-edit-field preview-edit-date" aria-label="Data" value={draft.data} onChange={(event) => updateDraft({ data: event.target.value })} /></div>
                    : <div className="preview-date">{draft.data}</div>)}
                  {(previewEditing || draft.oracao_inicial) && <p className="preview-prayer"><strong>Oração inicial:</strong> {previewEditing
                    ? <input className="preview-edit-field preview-edit-inline" aria-label="Oração inicial" value={draft.oracao_inicial} onChange={(event) => updateDraft({ oracao_inicial: event.target.value })} />
                    : draft.oracao_inicial}</p>}
                  {(previewEditing || draft.oracao_final) && <p className="preview-prayer"><strong>Oração final:</strong> {previewEditing
                    ? <input className="preview-edit-field preview-edit-inline" aria-label="Oração final" value={draft.oracao_final} onChange={(event) => updateDraft({ oracao_final: event.target.value })} />
                    : draft.oracao_final}</p>}
                  {(previewEditing || draft.assuntos) && (previewEditing
                    ? <h4><input className="preview-edit-field preview-edit-subjects" aria-label="Assuntos" value={draft.assuntos} onChange={(event) => updateDraft({ assuntos: event.target.value })} /></h4>
                    : <h4>{draft.assuntos}</h4>)}
                  {draft.anuncios.filter((item) => previewEditing || item.titulo.trim() || item.corpo.trim()).map((item, index) => (
                    <section className="preview-announcement" key={item.id}>
                      <h5>{previewEditing
                        ? <label className="preview-announcement-title"><span>{index + 1})</span><input className="preview-edit-field" aria-label={`Título do anúncio ${index + 1}`} value={item.titulo} onChange={(event) => updateAnnouncement(item.id, { titulo: event.target.value })} placeholder="Título do anúncio" /></label>
                        : `${index + 1}) ${item.titulo || '(Sem título)'}`}</h5>
                      {previewEditing
                        ? <textarea className="preview-edit-field preview-edit-body" aria-label={`Texto do anúncio ${index + 1}`} rows="5" value={item.corpo} onChange={(event) => updateAnnouncement(item.id, { corpo: event.target.value })} placeholder="Texto do anúncio..." />
                        : <p><FormattedText text={item.corpo} spans={item.negrito_spans || []} /></p>}
                    </section>
                  ))}
                  {!previewEditing && !draft.anuncios.some((item) => item.titulo || item.corpo) && <p className="preview-empty">Digite os anúncios ao lado para visualizar a página.</p>}
                </article>
                <div className="preview-footer"><span>Formato A4 · Margens para impressão</span><button className="text-button" onClick={printBulletin}>Gerar PDF</button></div>
              </aside>
            </div>
          </div>
        )}

        {activePage === 'Histórico' && (
          <div className="content">
            <section className="panel table-panel">
              <div className="history-toolbar">
                <div><h2>Histórico de anúncios</h2><p>Ordenado pela data dos anúncios e nome do PDF</p></div>
                <div className="history-actions">
                  <div className="search-box"><Icon name="search" size={17} /><input value={historyFilter} onChange={(event) => setHistoryFilter(event.target.value)} placeholder="Buscar anúncios..." /></div>
                  <button className="secondary-button" onClick={exportBackup}><Icon name="download" size={16} /> Backup</button>
                  <button className="secondary-button" onClick={() => importBackupRef.current?.click()}><Icon name="upload" size={16} /> Importar</button>
                  <input ref={importBackupRef} className="visually-hidden" type="file" accept=".json,application/json" onChange={importBackup} />
                  <button type="button" className="secondary-button" onClick={() => importBasePdfRef.current?.click()}><Icon name="upload" size={16} /> Importar PDF para a base</button>
                  <input ref={importBasePdfRef} className="visually-hidden" type="file" accept=".pdf,application/pdf" onChange={importPdfToBase} />
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Anúncios</th><th>Data</th><th>Itens</th><th>Atualizado</th><th>Ações</th></tr></thead>
                  <tbody>{filteredHistory.map((item) => (
                    <tr key={item.id}>
                      <td><button className="client-cell" onClick={() => openBulletin(item)}><span className="table-file-icon"><Icon name="file" size={16} /></span><span className="table-title"><strong>{item.titulo_geral || 'Anúncios'}</strong><small>{item.subtitulo || 'Sem subtítulo'}</small></span></button></td>
                      <td>{formatDate(item.data)}</td><td>{item.anuncios?.length || 0}</td><td>{item.atualizado_em || 'Importado do histórico'}</td>
                      <td>
                        <div className="table-actions">
                          <button className="text-button" onClick={() => openBulletin(item)}>Abrir</button>
                          <button type="button" className="text-button" onClick={() => extractExistingBulletinPdf(item)} title="Extrair PDF para a base sem alterar o anúncio">Extrair PDF</button>
                          <button className="row-menu" title="Apagar anúncio" onClick={() => removeBulletin(item.id)}><Icon name="trash" size={16} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
                {!filteredHistory.length && <div className="empty-state">Nenhum anúncio encontrado.</div>}
              </div>
            </section>
            {sortedBasePdfs.length > 0 && (
              <section className="panel table-panel" style={{ marginTop: 14 }}>
                <div className="history-toolbar">
                  <div><h2>PDFs guardados na base</h2><p>Ordenados pela data descrita no nome do PDF (mais nova no topo)</p></div>
                  <div className="history-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setBasePdfsCollapsed((prev) => {
                          const next = !prev
                          if (next) {
                            setPreviewPdfId(null)
                            setPreviewPdfUrl('')
                            setPreviewBaseEditing(false)
                          }
                          return next
                        })
                      }}
                    >
                      {basePdfsCollapsed ? 'Expandir lista' : 'Recolher'}
                    </button>
                  </div>
                </div>
                {!basePdfsCollapsed && (
                  <div
                    style={previewPdfRecord ? {
                      display: 'grid',
                      gridTemplateColumns: isWidePreview ? 'minmax(0, 1fr) minmax(380px, 480px)' : 'minmax(0, 1fr)',
                      gap: 16,
                      alignItems: 'start',
                    } : undefined}
                  >
                    <div className="table-wrap">
                      <table>
                        <thead><tr><th>Arquivo</th><th>Salvo em</th><th>Ações</th></tr></thead>
                        <tbody>{sortedBasePdfs.map((pdf) => (
                          <tr key={pdf.id}>
                            <td><div className="client-cell"><span className="table-file-icon"><Icon name="file" size={16} /></span><span className="table-title"><strong>{pdf.pdf_name}</strong></span></div></td>
                            <td>{pdf.extraido_em}</td>
                            <td>
                              <div className="table-actions">
                                <button type="button" className="text-button" onClick={() => openPdfAttachment(pdf.pdf_path, pdf)}>Abrir PDF</button>
                                <button type="button" className="text-button" onClick={() => openPdfPreview(pdf)}>
                                  {previewPdfId === pdf.id ? 'Fechar prévia' : 'Prévia'}
                                </button>
                                <button
                                  type="button"
                                  className="row-menu"
                                  title="Remover da lista"
                                  onClick={() => {
                                    if (previewPdfId === pdf.id) {
                                      setPreviewPdfId(null)
                                      setPreviewPdfUrl('')
                                      setPreviewBaseEditing(false)
                                    }
                                    setBasePdfs((current) => current.filter((item) => item.id !== pdf.id))
                                  }}
                                >
                                  <Icon name="trash" size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                    {previewPdfRecord && (
                      <aside className="panel" style={{ padding: 18, maxHeight: '76vh', overflowY: 'auto' }}>
                        <div className="panel-header" style={{ marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
                          <div>
                            <h3>Prévia: {previewPdfRecord.pdf_name}</h3>
                            <p>Salvo em {previewPdfRecord.extraido_em}</p>
                          </div>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {previewPdfRecord.bulletin_snapshot && (
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => setPreviewBaseEditing((editing) => !editing)}
                              >
                                {previewBaseEditing ? 'Concluir edição' : 'Editar'}
                              </button>
                            )}
                            {previewPdfRecord.bulletin_snapshot && (
                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() => printSnapshot(previewPdfRecord.bulletin_snapshot)}
                              >
                                Imprimir / PDF
                              </button>
                            )}
                            <button type="button" className="secondary-button" onClick={() => openPdfAttachment(previewPdfRecord.pdf_path, previewPdfRecord)}>
                              Abrir PDF
                            </button>
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => {
                                setPreviewPdfId(null)
                                setPreviewPdfUrl('')
                                setPreviewBaseEditing(false)
                              }}
                            >
                              Fechar
                            </button>
                          </div>
                        </div>
                        {previewPdfLoading ? (
                          <p className="empty-state">Carregando prévia do PDF...</p>
                        ) : previewPdfUrl ? (
                          <iframe
                            src={previewPdfUrl}
                            title={`Prévia de ${previewPdfRecord.pdf_name}`}
                            style={{ width: '100%', height: 520, border: '1px solid var(--border, #e2e8f0)', borderRadius: 10 }}
                          />
                        ) : previewPdfRecord.bulletin_snapshot ? (
                          <article className="bulletin-preview" style={{ maxWidth: '100%' }}>
                            <h2>{previewBaseEditing
                              ? <input className="preview-edit-field preview-edit-main-title" aria-label="Título geral" value={previewPdfRecord.bulletin_snapshot.titulo_geral || ''} onChange={(event) => updateBaseSnapshot(previewPdfRecord.id, { titulo_geral: event.target.value })} />
                              : previewPdfRecord.bulletin_snapshot.titulo_geral || 'Anúncios'}</h2>
                            {(previewBaseEditing || previewPdfRecord.bulletin_snapshot.subtitulo) && (previewBaseEditing
                              ? <h3><input className="preview-edit-field preview-edit-subtitle" aria-label="Subtítulo" value={previewPdfRecord.bulletin_snapshot.subtitulo || ''} onChange={(event) => updateBaseSnapshot(previewPdfRecord.id, { subtitulo: event.target.value })} /></h3>
                              : <h3>{previewPdfRecord.bulletin_snapshot.subtitulo}</h3>)}
                            {(previewBaseEditing || previewPdfRecord.bulletin_snapshot.data) && (previewBaseEditing
                              ? <div className="preview-date"><input className="preview-edit-field preview-edit-date" aria-label="Data" value={previewPdfRecord.bulletin_snapshot.data || ''} onChange={(event) => updateBaseSnapshot(previewPdfRecord.id, { data: event.target.value })} /></div>
                              : <div className="preview-date">{previewPdfRecord.bulletin_snapshot.data}</div>)}
                            {(previewBaseEditing || previewPdfRecord.bulletin_snapshot.oracao_inicial) && (
                              <p className="preview-prayer"><strong>Oração inicial:</strong> {previewBaseEditing
                                ? <input className="preview-edit-field preview-edit-inline" aria-label="Oração inicial" value={previewPdfRecord.bulletin_snapshot.oracao_inicial || ''} onChange={(event) => updateBaseSnapshot(previewPdfRecord.id, { oracao_inicial: event.target.value })} />
                                : previewPdfRecord.bulletin_snapshot.oracao_inicial}</p>
                            )}
                            {(previewBaseEditing || previewPdfRecord.bulletin_snapshot.oracao_final) && (
                              <p className="preview-prayer"><strong>Oração final:</strong> {previewBaseEditing
                                ? <input className="preview-edit-field preview-edit-inline" aria-label="Oração final" value={previewPdfRecord.bulletin_snapshot.oracao_final || ''} onChange={(event) => updateBaseSnapshot(previewPdfRecord.id, { oracao_final: event.target.value })} />
                                : previewPdfRecord.bulletin_snapshot.oracao_final}</p>
                            )}
                            {(previewBaseEditing || previewPdfRecord.bulletin_snapshot.assuntos) && (previewBaseEditing
                              ? <h4><input className="preview-edit-field preview-edit-subjects" aria-label="Assuntos" value={previewPdfRecord.bulletin_snapshot.assuntos || ''} onChange={(event) => updateBaseSnapshot(previewPdfRecord.id, { assuntos: event.target.value })} /></h4>
                              : <h4>{previewPdfRecord.bulletin_snapshot.assuntos}</h4>)}
                            {(previewPdfRecord.bulletin_snapshot.anuncios || []).map((item, idx) => (
                              <section className="preview-announcement" key={idx}>
                                <h5>{previewBaseEditing
                                  ? <label className="preview-announcement-title"><span>{idx + 1})</span><input className="preview-edit-field" aria-label={`Título do anúncio ${idx + 1}`} value={item.titulo || ''} onChange={(event) => updateBaseSnapshotAnnouncement(previewPdfRecord.id, idx, { titulo: event.target.value })} placeholder="Título do anúncio" /></label>
                                  : `${idx + 1}) ${item.titulo || '(Sem título)'}`}</h5>
                                {previewBaseEditing
                                  ? <textarea className="preview-edit-field preview-edit-body" aria-label={`Texto do anúncio ${idx + 1}`} rows="5" value={item.corpo || ''} onChange={(event) => updateBaseSnapshotAnnouncement(previewPdfRecord.id, idx, { corpo: event.target.value })} placeholder="Texto do anúncio..." />
                                  : <p><FormattedText text={item.corpo || ''} spans={item.negrito_spans || []} /></p>}
                              </section>
                            ))}
                          </article>
                        ) : (
                          <p className="empty-state">Este registro antigo não possui arquivo na nuvem nem conteúdo salvo para prévia.</p>
                        )}
                      </aside>
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {activePage === 'Necessidades locais' && (
          <div className="content needs-content">
            <section className="needs-intro">
              <div className="needs-intro-icon"><Icon name="check" size={23} /></div>
              <div><h2>Necessidades locais</h2><p>Organize os temas e copie uma versão pronta para compartilhar no WhatsApp.</p></div>
              <button className="primary-button" onClick={copyNeeds}><Icon name="copy" size={16} /> Copiar para WhatsApp</button>
            </section>
            <section className="panel needs-panel">
              <div className="needs-toolbar">
                <label className="field-label">Cabeçalho para WhatsApp<input value={needsHeader} onChange={(event) => setNeedsHeader(event.target.value)} /></label>
                <div className="needs-actions">
                  <label className="secondary-button upload-label"><Icon name="upload" size={15} /> Extrair de arquivo<input type="file" accept=".txt,.md,.csv,.json,text/plain,application/json" onChange={extractNeeds} /></label>
                  <button className="secondary-button" onClick={() => setNeeds((current) => [...current, { texto: '', feito: false }])}><Icon name="plus" size={16} /> Adicionar tema</button>
                </div>
              </div>
              <div className="needs-list">
                {needs.map((item, index) => (
                  <article className={item.feito ? 'need-row completed' : 'need-row'} key={index}>
                    <div className="need-number">{String(index + 1).padStart(2, '0')}</div>
                    <label className="need-check"><input type="checkbox" checked={Boolean(item.feito)} onChange={(event) => setNeeds((current) => current.map((need, idx) => idx === index ? { ...need, feito: event.target.checked } : need))} /><span><Icon name="check" size={14} /></span></label>
                    <input className="need-input" value={item.texto} onChange={(event) => setNeeds((current) => current.map((need, idx) => idx === index ? { ...need, texto: event.target.value } : need))} placeholder={`Descreva o tema ${index + 1}`} />
                    <span className="need-state">{item.feito ? 'Concluído' : 'Pendente'}</span>
                    {needs.length > 1 && <button className="row-menu" title="Remover tema" onClick={() => setNeeds((current) => current.filter((_, idx) => idx !== index))}><Icon name="trash" size={16} /></button>}
                  </article>
                ))}
                {!needs.length && <div className="empty-state">Nenhum tema cadastrado. Adicione um para começar.</div>}
              </div>
              <div className="needs-footer"><span>{completedNeeds} de {needs.length} temas concluídos</span><span>Temas salvos automaticamente neste navegador</span></div>
            </section>
          </div>
        )}
      </main>

      <article className="printable-bulletin">
        <h1>{draft.titulo_geral || 'Anúncios'}</h1>
        {draft.subtitulo && <h2>{draft.subtitulo}</h2>}
        {draft.data && <div className="print-date">{draft.data}</div>}
        {draft.oracao_inicial && <p><strong>Oração inicial:</strong> {draft.oracao_inicial}</p>}
        {draft.oracao_final && <p><strong>Oração final:</strong> {draft.oracao_final}</p>}
        {draft.assuntos && <h3>{draft.assuntos}</h3>}
        {draft.anuncios.filter((item) => item.titulo.trim() || item.corpo.trim()).map((item, index) => (
          <section key={item.id} className="print-announcement">
            <h4>{index + 1}) {item.titulo || '(Sem título)'}</h4>
            <p><FormattedText text={item.corpo} spans={item.negrito_spans || []} /></p>
          </section>
        ))}
      </article>
      {toast && <div className="toast" role="status"><span>{toast}</span><button onClick={() => setToast('')} aria-label="Fechar aviso"><Icon name="x" size={16} /></button></div>}
    </div>
  )
}

export default App

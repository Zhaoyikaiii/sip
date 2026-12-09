import { useEffect, useRef } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { native } from './api/client'
import { events } from './api/generated'
import { FocusView } from './components/focus/FocusView'
import { HistoryView } from './components/history/HistoryView'
import { FooterBar } from './components/layout/FooterBar'
import { Header } from './components/layout/Header'
import { LoadState } from './components/layout/LoadState'
import { PageHeading } from './components/layout/PageHeading'
import { ToastBanner } from './components/layout/ToastBanner'
import { MemoView } from './components/memo/MemoView'
import { SettingsView } from './components/settings/SettingsView'
import { TodayView } from './components/today/TodayView'
import { useHydration } from './hooks/useHydration'
import { useUpdater } from './hooks/useUpdater'
import { cn } from './lib/cn'
import { useUI } from './store/uiStore'

export default function App() {
  const tab = useUI((s) => s.tab)
  const memoSubTab = useUI((s) => s.memoSubTab)
  const select = useUI((s) => s.select)
  const openMemoQuickAdd = useUI((s) => s.openMemoQuickAdd)
  const openSettingsGroup = useUI((s) => s.openSettingsGroup)
  const updater = useUpdater()
  const {
    data,
    query,
    drink,
    remove,
    refill,
    refilling,
    setDND,
    startMeeting,
    endMeeting,
  } = useHydration()
  const scrollArea = useRef<HTMLElement>(null)

  useEffect(() => {
    scrollArea.current?.scrollTo(0, 0)
    // Clear stale focus (e.g. a previous tab button) so Enter/arrows work immediately.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }, [tab])

  useEffect(() => {
    const onWindowFocus = () => {
      const active = document.activeElement
      if (active instanceof HTMLElement && active.getAttribute('role') === 'tab') {
        active.blur()
      }
    }
    window.addEventListener('focus', onWindowFocus)
    return () => window.removeEventListener('focus', onWindowFocus)
  }, [])

  useEffect(() => {
    if (!native) return
    const offToday = events.sipShowToday.on(() => {
      select('today')
      scrollArea.current?.scrollTo(0, 0)
    })
    const offMemos = events.sipShowMemos.on(() => {
      openMemoQuickAdd()
      scrollArea.current?.scrollTo(0, 0)
    })
    const offFocus = events.sipShowFocus.on(() => {
      select('focus')
      scrollArea.current?.scrollTo(0, 0)
    })
    const offUpdates = events.sipShowUpdates.on(() => {
      openSettingsGroup('updates')
      requestAnimationFrame(() => {
        document.getElementById('settings-updates')?.scrollIntoView({ behavior: 'smooth', block: 'end' })
      })
    })
    return () => {
      offToday()
      offMemos()
      offFocus()
      offUpdates()
    }
  }, [select, openMemoQuickAdd, openSettingsGroup])

  // Raycast-style keyboard shortcuts when not typing in form fields.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const recording = Boolean(target?.closest?.('[data-shortcut-recorder="true"]'))
      if (recording) return

      // Alt+1..5 switches tabs from anywhere inside the panel (even inside inputs).
      if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        if (e.code === 'Digit1' || e.key === '1') {
          e.preventDefault()
          select('today')
          return
        }
        if (e.code === 'Digit2' || e.key === '2') {
          e.preventDefault()
          select('focus')
          return
        }
        if (e.code === 'Digit3' || e.key === '3') {
          e.preventDefault()
          select('history')
          return
        }
        if (e.code === 'Digit4' || e.key === '4') {
          e.preventDefault()
          openMemoQuickAdd()
          return
        }
        if (e.code === 'Digit5' || e.key === '5') {
          e.preventDefault()
          select('settings')
          return
        }
      }

      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable ||
        Boolean(target?.closest?.('[data-memo-composer="true"]'))
      if (typing) return

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const inMenu = Boolean(target?.closest?.('[role="menu"], [role="menuitem"]'))
        if (
          (tab !== 'memos' || memoSubTab === 'meetings') &&
          !inMenu &&
          (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'PageDown' || e.key === 'PageUp')
        ) {
          const el = scrollArea.current
          if (el && el.scrollHeight > el.clientHeight) {
            e.preventDefault()
            const step =
              e.key === 'ArrowDown'
                ? 72
                : e.key === 'ArrowUp'
                  ? -72
                  : e.key === 'PageDown'
                    ? 260
                    : -260
            el.scrollBy({ top: step, behavior: e.repeat ? 'auto' : 'smooth' })
          }
          return
        }
        if (e.key.toLowerCase() === 't' && tab !== 'memos') {
          e.preventDefault()
          openMemoQuickAdd()
          return
        }
        if (e.key.toLowerCase() === 'f' && tab !== 'focus') {
          e.preventDefault()
          select('focus')
          return
        }
        if (e.key === '1') {
          e.preventDefault()
          select('today')
        } else if (e.key === '2') {
          e.preventDefault()
          select('focus')
        } else if (e.key === '3') {
          e.preventDefault()
          select('history')
        } else if (e.key === '4') {
          e.preventDefault()
          openMemoQuickAdd()
        } else if (e.key === '5') {
          e.preventDefault()
          select('settings')
        } else if (tab === 'today' && data) {
          if (e.key.toLowerCase() === 'a') {
            e.preventDefault()
            drink('sip')
          } else if (e.key.toLowerCase() === 'c') {
            e.preventDefault()
            drink('cup')
          } else if (e.key.toLowerCase() === 'h') {
            e.preventDefault()
            drink('half')
          } else if (e.key.toLowerCase() === 'r') {
            e.preventDefault()
            refill()
          } else if (e.key.toLowerCase() === 'd') {
            e.preventDefault()
            const inDND =
              data.pausedToday || data.status.mode === 'dnd' || data.status.mode === 'paused'
            setDND(inDND ? 0 : 60)
          }
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && tab === 'today') {
        const latest = data?.records[0]
        if (latest) {
          e.preventDefault()
          remove(latest.id)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [tab, memoSubTab, data, drink, remove, refill, setDND, select, openMemoQuickAdd])

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={cn(
          'flex h-full flex-col bg-background text-foreground',
          !native &&
            'sm:mx-auto sm:my-7 sm:h-[528px] sm:w-[388px] sm:overflow-hidden sm:rounded-xl sm:border sm:border-border sm:shadow-2xl',
        )}
      >
        <Header
          savedLanguage={data?.settings.language}
          hasUpdate={updater.hasUpdate}
          focus={data?.focus}
        />
        <PageHeading data={data} />

        <main ref={scrollArea} className="raycast-scroll flex-1 overflow-y-auto">
          {data ? (
            <motion.div
              id={'page-' + tab}
              role="tabpanel"
              aria-labelledby={'tab-' + tab}
              key={tab}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.1 }}
              className="flex min-h-full flex-col"
            >
              {tab === 'today' && (
                <TodayView
                  data={data}
                  drink={drink}
                  remove={remove}
                  refill={refill}
                  refilling={refilling}
                  setDND={setDND}
                  startMeeting={startMeeting}
                  endMeeting={endMeeting}
                />
              )}
              {tab === 'focus' && <FocusView data={data} onSip={() => drink('sip')} />}
              {tab === 'history' && <HistoryView data={data} remove={remove} />}
              {tab === 'memos' && <MemoView memos={data.memos} meetings={data.meetings} />}
              {tab === 'settings' && (
                <SettingsView
                  saved={data.settings}
                  windowPos={data.windowPos}
                  updater={updater}
                />
              )}
            </motion.div>
          ) : (
            <LoadState failed={query.isError} retry={() => void query.refetch()} />
          )}
        </main>

        {tab !== 'settings' && (
          <FooterBar tab={tab} data={data} onDone={() => drink('sip')} />
        )}
        <ToastBanner remove={remove} />
      </div>
    </MotionConfig>
  )
}

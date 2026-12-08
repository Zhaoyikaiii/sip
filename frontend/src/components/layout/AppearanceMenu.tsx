import { useEffect } from 'react'
import { Check, Laptop, Moon, Sun } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { applyTheme, useUI, type Theme } from '../../store/uiStore'
import { Button } from '../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'

const appearances = [
  { id: 'system', icon: Laptop },
  { id: 'light', icon: Sun },
  { id: 'dark', icon: Moon },
] as const

export function AppearanceMenu() {
  const { t } = useI18n()
  const { theme, setTheme } = useUI()
  const selected = appearances.find((a) => a.id === theme) ?? appearances[0]

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const update = () => applyTheme(theme, media.matches)
    update()
    if (theme === 'system') {
      media.addEventListener('change', update)
      return () => media.removeEventListener('change', update)
    }
  }, [theme])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${t('appearance')} · ${t(selected.id)}`}
          className="h-7 w-7 text-muted-foreground hover:text-foreground"
        >
          <selected.icon className="h-3.5 w-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {appearances.map((item) => (
          <DropdownMenuItem key={item.id} onSelect={() => setTheme(item.id as Theme)}>
            <item.icon className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{t(item.id)}</span>
            {item.id === theme && <Check className="ml-auto h-3.5 w-3.5 text-foreground" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

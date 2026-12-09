// Platform-aware keyboard shortcut formatting (macOS symbols vs Windows/Linux labels).

export const isMac =
  typeof navigator !== 'undefined' &&
  /mac|iphone|ipad|ipod/i.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      navigator.platform ||
      navigator.userAgent,
  )

export const keys = {
  mod: isMac ? '⌘' : 'Ctrl',
  alt: isMac ? '⌥' : 'Alt',
  shift: isMac ? '⇧' : 'Shift',
  ctrl: isMac ? '⌃' : 'Ctrl',
  enter: isMac ? '⏎' : 'Enter',
  tab: isMac ? '⇥' : 'Tab',
  space: isMac ? '␣' : 'Space',
  backspace: isMac ? '⌫' : 'Backspace',
  del: isMac ? '⌦' : 'Del',
  esc: isMac ? '⎋' : 'Esc',
} as const

export function formatKeyPart(part: string): string {
  const lower = part.toLowerCase()
  if (isMac) {
    switch (lower) {
      case 'cmd':
      case 'command':
      case 'super':
      case 'meta':
      case 'cmdorctrl':
        return '⌘'
      case 'alt':
      case 'option':
        return '⌥'
      case 'shift':
        return '⇧'
      case 'ctrl':
      case 'control':
        return '⌃'
      case 'enter':
      case 'return':
        return '⏎'
      case 'space':
        return '␣'
      case 'tab':
        return '⇥'
      case 'backspace':
        return '⌫'
      case 'delete':
        return '⌦'
      case 'up':
        return '↑'
      case 'down':
        return '↓'
      case 'left':
        return '←'
      case 'right':
        return '→'
      default:
        return part
    }
  }
  switch (lower) {
    case 'cmdorctrl':
    case 'control':
    case 'ctrl':
      return 'Ctrl'
    case 'super':
    case 'cmd':
    case 'command':
    case 'meta':
      return 'Win'
    case 'option':
    case 'alt':
      return 'Alt'
    case 'shift':
      return 'Shift'
    case 'enter':
    case 'return':
      return 'Enter'
    case 'delete':
      return 'Del'
    case 'up':
      return '↑'
    case 'down':
      return '↓'
    case 'left':
      return '←'
    case 'right':
      return '→'
    default:
      return part
  }
}

export function formatAcceleratorParts(acc: string): string[] {
  if (!acc) return []
  return acc
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
    .map(formatKeyPart)
}

export function formatAcceleratorText(acc: string): string {
  const parts = formatAcceleratorParts(acc)
  if (!parts.length) return ''
  return isMac ? parts.join('') : parts.join('+')
}

export function formatTabRange(max = 4): string {
  return isMac ? `⌥1–${max}` : `Alt+1–${max}`
}

export function formatTabShortcut(index: number): string {
  return isMac ? `⌥${index}` : `Alt+${index}`
}

export function formatSaveShortcut(): string {
  return isMac ? '⌘S' : 'Ctrl+S'
}

export function formatUndoParts(): [string, string] {
  return [keys.mod, 'Z']
}

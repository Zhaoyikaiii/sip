import type { Settings } from '../../api/generated'
import type { SettingsDraft } from '../../store/uiStore'

export interface SectionProps {
  values: Settings
  patch: (changes: SettingsDraft) => void
}

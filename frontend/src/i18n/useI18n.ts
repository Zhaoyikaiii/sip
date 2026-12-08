import { useUI } from '../store/uiStore'
import { i18n } from './index'

export function useI18n() {
  return i18n[useUI((state) => state.locale)]
}

import { ContentSection } from '../components/content-section'
import { AppearanceForm } from './appearance-form'

export function SettingsAppearance() {
  return (
    <ContentSection
      title='外观'
      desc='自定义后台外观，可在浅色与深色主题间自动或手动切换。'
    >
      <AppearanceForm />
    </ContentSection>
  )
}

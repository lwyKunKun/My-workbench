import { ContentSection } from '../components/content-section'
import { DisplayForm } from './display-form'

export function SettingsDisplay() {
  return (
    <ContentSection
      title='显示'
      desc='控制界面中展示的内容项。'
    >
      <DisplayForm />
    </ContentSection>
  )
}

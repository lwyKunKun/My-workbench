import { ContentSection } from '../components/content-section'
import { NotificationsForm } from './notifications-form'

export function SettingsNotifications() {
  return (
    <ContentSection
      title='通知偏好'
      desc='配置接收通知的方式。'
    >
      <NotificationsForm />
    </ContentSection>
  )
}

import { toast } from 'sonner'
import { Copy, Globe2 } from 'lucide-react'
import { useSession } from '@/store/session'
import { useT } from '@/store/prefs'
import { Button, Input, Sheet } from '@/components/ui'

/** Online companies: the shareable website link and how staff connect. Nothing is sent automatically. */
export function CompanyWebsite() {
  const t = useT()
  const profile = useSession((s) => s.profile)
  if (profile?.mode !== 'server' || !profile.company || !profile.serverUrl) return null
  const url = `${profile.serverUrl.replace(/\/+$/, '')}/app/${profile.company}`
  return (
    <Sheet title={<span className="inline-flex items-center gap-2"><Globe2 size={15} />{t('موقع الشركة', 'Company website')}</span>} bodyClassName="grid gap-3 p-4">
      <div className="flex gap-2"><Input readOnly dir="ltr" value={url} aria-label={t('رابط موقع الشركة', 'Company website link')} onFocus={(e) => e.currentTarget.select()} /><Button icon={Copy} onClick={() => void navigator.clipboard.writeText(url).then(() => toast.success(t('تم نسخ الرابط', 'Link copied')), () => toast.error(t('تعذر النسخ. حدد الرابط وانسخه يدوياً.', 'Copy failed. Select the link and copy it manually.')))}>{t('نسخ', 'Copy')}</Button></div>
      <ul className="m-0 grid gap-1 ps-5 text-[13px]">
        <li>{t('من المتصفح: افتح الرابط وسجّل الدخول بنفس اسم المستخدم وكلمة المرور.', 'In a browser: open the link and sign in with the same user name and password.')}</li>
        <li>{t('من تطبيق سطح المكتب: فعّل الجهاز، ثم اختر «استخدام شركة أونلاين موجودة» والصق الرابط.', 'In the desktop app: activate the computer, choose “Use an existing online company” and paste the link.')}</li>
        <li className="muted">{t('لا تُرسل رسائل تلقائياً. شارك الرابط مع فريقك بنفسك.', 'No messages are sent automatically. Share the link with your team yourself.')}</li>
      </ul>
    </Sheet>
  )
}

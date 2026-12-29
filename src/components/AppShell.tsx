'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { AsyncFeedbackProvider, AppMainWithLoading } from '@/components/loading/AsyncFeedback'
import { GuidesBag } from '@/components/guides/GuidesBag'

export function AppShell({
  sidebar,
  userId,
  userRole,
  userName,
  cooperativeName,
  children,
}: {
  sidebar: React.ReactNode
  userId?: string
  userRole?: string
  userName?: string
  cooperativeName?: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const fullBleed =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/pivot-generate' ||
    pathname.startsWith('/pivot-generate/') ||
    pathname === '/table-generator' ||
    pathname.startsWith('/table-generator/') ||
    pathname === '/coop-income' ||
    pathname.startsWith('/coop-income/') ||
    pathname === '/farmer-income' ||
    pathname.startsWith('/farmer-income/') ||
    pathname === '/reports/sbfp-narrative' ||
    pathname.startsWith('/reports/sbfp-narrative/') ||
    pathname === '/reports/dswd-narrative' ||
    pathname.startsWith('/reports/dswd-narrative/') ||
    pathname === '/reports/lds-narrative' ||
    pathname.startsWith('/reports/lds-narrative/') ||
    pathname === '/reports/lgu-narrative' ||
    pathname.startsWith('/reports/lgu-narrative/') ||
    pathname === '/reports/others-narrative' ||
    pathname.startsWith('/reports/others-narrative/')

  const isCoopAllowedRoute =
    pathname === '/coop-income' || pathname === '/coop-income/farmers' || pathname.startsWith('/coop-income/farmers/')
  const isCoopBlockedRoute = userRole === 'cooperative' && !isCoopAllowedRoute
  const isFarmerBlockedRoute =
    userRole === 'farmer' && pathname !== '/farmer-income' && !pathname.startsWith('/farmer-income/')

  useEffect(() => {
    if (isCoopBlockedRoute) {
      router.replace('/coop-income')
    } else if (isFarmerBlockedRoute) {
      router.replace('/farmer-income')
    }
  }, [isCoopBlockedRoute, isFarmerBlockedRoute, router])

  useEffect(() => {
    if (!mobileSidebarOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileSidebarOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [mobileSidebarOpen])

  function closeSidebarAfterNavigation(event: React.MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest('a[href]')) {
      setMobileSidebarOpen(false)
    }
  }

  return (
    <AsyncFeedbackProvider>
      <div className="app-shell-root">
        <div
          id="app-navigation"
          className="app-shell-sidebar no-print"
          data-mobile-open={mobileSidebarOpen}
          onClick={closeSidebarAfterNavigation}
        >
          {sidebar}
        </div>
        {mobileSidebarOpen && (
          <button
            type="button"
            className="app-shell-mobile-backdrop no-print"
            aria-label="Close navigation menu"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}
        <AppMainWithLoading
          className="app-shell-main"
          style={{ background: 'var(--gray-50)', position: 'relative' }}
        >
          <header className="app-mobile-header no-print">
            <button
              type="button"
              className="app-mobile-menu-button"
              aria-label={mobileSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-controls="app-navigation"
              aria-expanded={mobileSidebarOpen}
              onClick={() => setMobileSidebarOpen(open => !open)}
            >
              {mobileSidebarOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
            <span>DA-PCC MFP</span>
          </header>
          <div className={`app-shell-content${fullBleed ? ' app-shell-content-full-bleed' : ''}`}>
            {isCoopBlockedRoute ? null : children}
          </div>
        </AppMainWithLoading>
        <GuidesBag
          userId={userId}
          userRole={userRole}
          userName={userName}
          cooperativeName={cooperativeName}
        />
      </div>
    </AsyncFeedbackProvider>
  )
}

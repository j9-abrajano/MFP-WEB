'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  LayoutDashboard, Database, Users,
  Building2, LogOut, ChevronRight, ChevronDown,
  FileBarChart2, BarChart3, BookOpenCheck, HeartHandshake, Church, Milk, Landmark, Layers, Table2, Wallet, Columns3, Briefcase
} from 'lucide-react'
import { OPEN_GUIDES_BAG_EVENT } from '@/components/guides/GuidesBag'
import { sbfpEncoderHomePath, monitoringEncoderHomePath } from '@/lib/center-aliases'
import type { MonitoringProgramId } from '@/lib/monitoring-programs'
import { useAsyncFeedback } from '@/components/loading/AsyncFeedback'
import { Spinner } from '@/components/loading/Spinner'

const navItems = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/data',      icon: Database,         label: 'MFP Data' },
  { href: '/centers',   icon: Building2,         label: 'Centers' },
  { href: '/users',     icon: Users,             label: 'Users' },
]

const monitoringNavItems: { program: MonitoringProgramId; icon: typeof HeartHandshake; label: string }[] = [
  { program: 'dswd', icon: HeartHandshake, label: 'DSWD' },
  { program: 'lds', icon: Church, label: 'LDS' },
  { program: 'lgu', icon: Landmark, label: 'LGU' },
  { program: 'others', icon: Layers, label: 'Others' },
]

const reportItems = [
  { href: '/reports/pimd',           icon: BarChart3,      label: 'Factsheet' },
  { href: '/reports/sbfp-dashboard', icon: Milk,           label: 'SBFP Milk Component Dashboard' },
  { href: '/reports/sbfp-narrative', icon: FileBarChart2,  label: 'SBFP Report' },
  { href: '/reports/dswd-narrative', icon: FileBarChart2,  label: 'DSWD Report' },
  { href: '/reports/lds-narrative',  icon: Church,         label: 'LDS Report' },
  { href: '/reports/lgu-narrative',  icon: FileBarChart2,  label: 'LGU Report' },
  { href: '/reports/others-narrative', icon: Layers, label: 'Others Report' },
  { href: '/reports/summary-deped',  icon: BookOpenCheck,  label: 'Summary DepEd' },
  { href: '/reports/summary-lds',    icon: Church,         label: 'Summary LDS' },
  { href: '/reports/summary-dswd',   icon: HeartHandshake, label: 'Summary DSWD' },
]

const sectionHeaderStyle: React.CSSProperties = {
  padding: '0.85rem 1.25rem 0.35rem',
  fontSize: '0.62rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  color: '#475569',
}

export default function Sidebar({ userRole, userCenter, userName, cooperativeName }: {
  userRole: string
  userCenter: string
  userName: string
  cooperativeName?: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClient()
  const { runAsync } = useAsyncFeedback()
  const [signingOut, setSigningOut] = useState(false)
  const [isMobileViewport, setIsMobileViewport] = useState(false)
  const routeUsesCompactSidebar =
    pathname.includes('/edit') || pathname.includes('/add') || pathname.includes('/new') || pathname.includes('/bulk-edit')
  const isCollapsed = routeUsesCompactSidebar && !isMobileViewport

  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)')
    const updateViewport = () => setIsMobileViewport(media.matches)
    updateViewport()
    media.addEventListener('change', updateViewport)
    return () => media.removeEventListener('change', updateViewport)
  }, [])

  const isInReports = pathname.startsWith('/reports')
  const [reportsOpen, setReportsOpen] = useState(isInReports)

  async function handleSignOut() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await runAsync(
        'Signing out…',
        async () => {
          await supabase.auth.signOut()
          router.push('/login')
          router.refresh()
        },
        { blocking: true },
      )
    } finally {
      setSigningOut(false)
    }
  }

  const visibleItems = navItems.filter(item => {
    if (item.href === '/users'   && userRole !== 'super_admin') return false
    if (item.href === '/centers' && userRole !== 'super_admin') return false
    return true
  })

  const sbfpHref = userRole === 'encoder' ? sbfpEncoderHomePath(userCenter) : '/sbfp'
  const sbfpActive = pathname === '/sbfp' || pathname.startsWith('/sbfp/')
  const pivotActive = pathname === '/pivot-generate' || pathname.startsWith('/pivot-generate/')
  const tableGenActive = pathname === '/table-generator' || pathname.startsWith('/table-generator/')
  const coopPortalActive = pathname === '/coop-income'
  const coopFarmersActive = pathname === '/coop-income/farmers' || pathname.startsWith('/coop-income/farmers/')
  const farmerPortalActive = pathname === '/farmer-income' || pathname.startsWith('/farmer-income/')
  const coopTrackerActive = pathname.startsWith('/coop-income/tracker')
  const isCoopUser = userRole === 'cooperative'
  const isFarmerUser = userRole === 'farmer'
  const canViewCoopTracker = userRole === 'super_admin' || userRole === 'encoder'

  const visibleMonitoringItems = monitoringNavItems.map(item => ({
    ...item,
    href:
      userRole === 'encoder'
        ? monitoringEncoderHomePath(item.program, userCenter)
        : `/monitoring/${item.program}`,
  }))

  // Encoders see the same Reports menu; each report page locks data to their center.
  const visibleReportItems = reportItems.filter(item => {
    if (userRole === 'viewer' && item.href.startsWith('/reports/summary-')) return false
    return true
  })

  return (
    <aside className={`sidebar no-print ${isCollapsed ? 'collapsed' : ''}`} style={{ height: '100vh', overflowY: 'auto', flexShrink: 0, transition: 'width 0.2s ease' }}>
      {/* Logo */}
      <div style={{ padding: '1.5rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{
            width: 40, height: 40, background: 'var(--gold)',
            borderRadius: 10, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: '1.2rem', flexShrink: 0
          }}>🐃</div>
          <div>
            {!isCollapsed && <>
            <div style={{ fontWeight: 800, fontSize: '0.85rem', color: 'white', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              DA-PCC MFP
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Monitoring System</div>
          </>}
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '1rem 0' }}>
        {isFarmerUser ? (
          <Link
            href="/farmer-income"
            className={`sidebar-link ${farmerPortalActive ? 'active' : ''}`}
          >
            <Wallet size={16} />
            {!isCollapsed && <span>My Weekly Income</span>}
            {farmerPortalActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
          </Link>
        ) : isCoopUser ? (
          <>
            <Link
              href="/coop-income"
              className={`sidebar-link ${coopPortalActive ? 'active' : ''}`}
            >
              <LayoutDashboard size={16} />
              {!isCollapsed && <span>Coop Dashboard</span>}
              {coopPortalActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
            </Link>
            <Link
              href="/coop-income/farmers"
              className={`sidebar-link ${coopFarmersActive ? 'active' : ''}`}
            >
              <Users size={16} />
              {!isCollapsed && <span>My Farmers</span>}
              {coopFarmersActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
            </Link>
          </>
        ) : (
        <>
        {visibleItems.map(item => {
          const Icon = item.icon
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={16} />
              {!isCollapsed && <span>{item.label}</span>}
              {isActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
            </Link>
          )
        })}

        {!isCollapsed && (
          <div style={sectionHeaderStyle}>
            Program monitoring
          </div>
        )}

        <Link
          href={sbfpHref}
          className={`sidebar-link ${sbfpActive ? 'active' : ''}`}
        >
          <Milk size={16} />
          {!isCollapsed && <span>SBFP</span>}
          {sbfpActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
        </Link>

        {userRole !== 'viewer' && visibleMonitoringItems.map(item => {
          const Icon = item.icon
          const isActive = pathname.startsWith(`/monitoring/${item.program}`)
          return (
            <Link
              key={item.program}
              href={item.href}
              className={`sidebar-link ${isActive ? 'active' : ''}`}
            >
              <Icon size={16} />
              {!isCollapsed && <span>{item.label}</span>}
              {isActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
            </Link>
          )
        })}

        {!isCollapsed && (
          <div style={sectionHeaderStyle}>
            Analytics &amp; tools
          </div>
        )}

        <Link
          href="/pivot-generate"
          className={`sidebar-link ${pivotActive ? 'active' : ''}`}
        >
          <Table2 size={16} />
          {!isCollapsed && <span>Pivot Generate</span>}
          {pivotActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
        </Link>

        <Link
          href="/table-generator"
          className={`sidebar-link ${tableGenActive ? 'active' : ''}`}
        >
          <Columns3 size={16} />
          {!isCollapsed && <span>Table Generator</span>}
          {tableGenActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
        </Link>

        {canViewCoopTracker && (
          <Link
            href="/coop-income/tracker"
            className={`sidebar-link ${coopTrackerActive ? 'active' : ''}`}
          >
            <Wallet size={16} />
            {!isCollapsed && <span>Coop Income</span>}
            {coopTrackerActive && !isCollapsed && <ChevronRight size={14} style={{ marginLeft: 'auto' }} />}
          </Link>
        )}

        {/* ── Reports Group ── */}
        {!isCollapsed && (
          <div
            style={{
              marginTop: '0.5rem',
              paddingTop: '0.4rem',
              borderTop: '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <button
              type="button"
              onClick={() => setReportsOpen(o => !o)}
              className="sidebar-link"
              aria-expanded={reportsOpen}
              style={{
                width: 'calc(100% - 1.5rem)',
                border: 'none',
                cursor: 'pointer',
                textAlign: 'left',
                background: isInReports ? 'rgba(245,158,11,0.14)' : 'transparent',
                color: isInReports ? 'var(--gold)' : undefined,
              }}
            >
              <FileBarChart2 size={16} />
              <span style={{ flex: 1 }}>Reports</span>
              {reportsOpen
                ? <ChevronDown size={14} />
                : <ChevronRight size={14} />}
            </button>

            {reportsOpen && (
              <div style={{ paddingLeft: '0.75rem' }}>
                {visibleReportItems.map(item => {
                  const Icon = item.icon
                  const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`sidebar-link ${isActive ? 'active' : ''}`}
                      style={{ fontSize: '0.82rem', padding: '0.55rem 0.9rem' }}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                      {isActive && <ChevronRight size={12} style={{ marginLeft: 'auto' }} />}
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Collapsed: show report icons */}
        {isCollapsed && visibleReportItems.map(item => {
          const Icon = item.icon
          const isActive = pathname === item.href
          return (
            <Link key={item.href} href={item.href} className={`sidebar-link ${isActive ? 'active' : ''}`}>
              <Icon size={16} />
            </Link>
          )
        })}
        </>
        )}
      </nav>

      {/* User info */}
      <div style={{ padding: '1rem', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        {userRole !== 'viewer' && (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_GUIDES_BAG_EVENT))}
            className="btn btn-outline"
            title="Open Guides & Manuals Bag"
            style={{
              width: '100%',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              fontSize: '0.8rem',
              color: '#fbbf24',
              borderColor: 'rgba(245,166,35,0.35)',
              background: 'rgba(245,166,35,0.1)',
              marginBottom: '0.6rem',
              cursor: 'pointer',
            }}
          >
            <Briefcase size={14} />
            {!isCollapsed && <span>Guides Bag</span>}
          </button>
        )}
        {!isCollapsed && <div style={{
          background: 'rgba(255,255,255,0.05)', borderRadius: 10,
          padding: '0.75rem', marginBottom: '0.75rem'
        }}>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'white' }}>
            {userName || 'User'}
          </div>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.2rem' }}>
            {(isCoopUser || isFarmerUser) && cooperativeName && <span style={{ color: 'var(--gold)' }}>{cooperativeName} · </span>}
            {!isCoopUser && !isFarmerUser && userCenter && <span style={{ color: 'var(--gold)' }}>{userCenter} · </span>}
            {userRole?.replace('_', ' ')}
          </div>
        </div>}
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="btn btn-outline"
          style={{
            width: '100%',
            justifyContent: 'center',
            fontSize: '0.8rem',
            color: '#94a3b8',
            borderColor: 'rgba(255,255,255,0.1)',
            cursor: signingOut ? 'wait' : 'pointer',
            opacity: signingOut ? 0.75 : 1,
          }}
        >
          {signingOut ? <Spinner size={14} className="border-slate-400 border-t-transparent" /> : <LogOut size={14} />}
          {!isCollapsed && <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>}
        </button>
      </div>
    </aside>
  )
}

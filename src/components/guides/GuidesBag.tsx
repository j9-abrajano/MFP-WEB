'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  BookOpen,
  Briefcase,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'

type GuideTab = 'farmer' | 'cooperative' | 'center'

interface GuideStep {
  title: string
  subtitle?: string
  body: string
  tip?: string
}

const FARMER_STEPS: GuideStep[] = [
  {
    title: '1. Choose Your Reporting Week (Piliin ang Linggo)',
    subtitle: 'Monday to Sunday · Lunes hanggang Linggo',
    body: 'On My Weekly MFP Income (/farmer-income), use the < and > arrows or tap "This Week" to pick the right week. If a green "Already Submitted" badge appears, saving again safely updates that week instead of creating a duplicate.',
    tip: 'Pick one fixed day each week (e.g., Sunday evening or Monday morning) so you never miss a week.',
  },
  {
    title: '2. Enter Milk Production & Farm Costs',
    subtitle: 'Volume (L), Price/L, Lactating Cows & 4 Expenses',
    body: 'Type your Lactating Cows (whole number), Volume Delivered (L), and Price/L (₱). Then enter only what you spent that week for Feeds/Forage, Biologics, Labor, and Other Costs. Leave any cost box blank or 0 if you had no expense.',
    tip: 'Keep your weekly delivery slip handy before entering the numbers.',
  },
  {
    title: '3. Check the Live Auto-Computed Totals',
    subtitle: 'No calculator needed',
    body: 'Look at the dark blue preview box: Gross Income (Volume × Price/L), Total Costs (Sum of the 4 costs), and Net Income (Gross − Total Costs). Green means profit; red (negative) means costs exceeded sales that week—still save the exact numbers!',
    tip: 'Buying bulk feeds or medicine in one week can cause a red week—your monthly total balances it out.',
  },
  {
    title: '4. Submit & Review Your Monthly Summary',
    subtitle: 'Weekly logs automatically accumulate',
    body: 'Tap "Submit Weekly Income" and wait for the green "Saved" confirmation. Scroll down to see your Weekly Submission History (tap Edit to fix any week) and your automatic Monthly Summary.',
    tip: 'Always tap Sign Out when done, especially on a shared cellphone or computer.',
  },
]

const COOP_STEPS: GuideStep[] = [
  {
    title: '1. Set Up Your Farmers (/coop-income/farmers)',
    subtitle: '1 Cooperative → Many Farmers',
    body: 'Open My Farmers and click "Add Farmer". Keep "Create login account" checked to give a farmer their own Email & Password, OR uncheck it to add a Coop-Managed farmer (no email/phone yet) and click "Enable Login" later.',
    tip: 'If a farmer forgets their password, click "Reset Password" right in My Farmers—no Super Admin needed.',
  },
  {
    title: '2. Monitor Your Cooperative Dashboard (/coop-income)',
    subtitle: 'Weekly · Monthly · Quarterly · Yearly',
    body: 'Every weekly submission from your farmers automatically rolls up into your cooperative KPIs, income vs. cost charts, cost breakdown, and exact 13-column Monthly Farmer Income table.',
    tip: 'Check the "Not Yet Submitted" tab regularly to follow up with farmers who still need to report.',
  },
  {
    title: '3. Fill Missed Weeks or Override Monthly Totals',
    subtitle: 'No double-counting guaranteed',
    body: 'If a farmer forgot to report, click "Log Weekly" to record a missed week on their behalf, OR click "Edit Monthly" to save an official "Coop Monthly" override. Overrides replace the weekly sum in reports while preserving weekly history—click "Clear Override" anytime to revert.',
    tip: 'Monthly Lactating Cows uses the LATEST week’s cow count (not summed across weeks).',
  },
  {
    title: '4. Export Live-Formula Excel Reports',
    subtitle: 'Ready for center submission & presentations',
    body: 'Click "Export Excel (.xlsx)" on your dashboard to download a styled workbook with live Excel formulas (=E*F, =SUM(H:K), =G-L) and a GRAND TOTAL row.',
  },
]

const CENTER_STEPS: GuideStep[] = [
  {
    title: '1. Open the Income Tracker (/coop-income/tracker)',
    subtitle: 'Automatic SDO-to-Center Scoping',
    body: 'Center (encoder) accounts are strictly read-only and see only cooperatives participating in SDOs/programs belonging to their assigned Center across SBFP, DSWD/LDS/LGU/Others, and MFP Data (NIZ/NHQ aliases grouped together).',
    tip: 'Look for the blue "Center Scope" badge at the top of the page to confirm your active scope.',
  },
  {
    title: '2. Filter, Compare & Check Compliance',
    subtitle: '4 Charts & 4 Tabs',
    body: 'Switch between Weekly, Monthly, Quarterly, and Yearly views, filter by Region or Cooperative, and review Farmers’ Monthly Income (13 exact columns), Cooperative Summary, Weekly Entries, and Not Yet Submitted Coops.',
  },
  {
    title: '3. Export Excel & Run Custom Analysis',
    subtitle: 'Table Generator & Pivot Generate',
    body: 'Download styled multi-sheet Excel workbooks (.xlsx) directly from the tracker. For custom columns or Excel-style pivot charts, open Table Generator or Pivot Generate and select the "Farmer Income" data source.',
  },
  {
    title: '4. Teach Cooperatives & Farmers in the Field',
    subtitle: 'Use the tabs & PDF handouts in this bag',
    body: 'Switch to the "Cooperative Guide" or "Farmer Guide" tabs right here during workshops, or share the printable Gabay ng Magsasaka PDF directly with farmers.',
  },
]

const PDF_GUIDES = [
  {
    id: 'farmer-pdf',
    title: 'Gabay ng Magsasaka — Weekly Income Guide',
    subtitle: 'Simple, cellphone-friendly handout for dairy farmers (EN / Tagalog)',
    href: '/guides/Gabay-ng-Magsasaka-Weekly-Income.pdf',
    filename: 'Gabay-ng-Magsasaka-Weekly-Income.pdf',
    roles: ['farmer', 'cooperative', 'encoder', 'super_admin'],
    badge: 'Farmer Handout',
  },
  {
    id: 'center-coop-pdf',
    title: 'MFP Income Guide — Center & Cooperative',
    subtitle: 'Complete operations & training manual for Centers, Coops, and Super Admin',
    href: '/guides/MFP-Income-Guide-Center-and-Coop.pdf',
    filename: 'MFP-Income-Guide-Center-and-Coop.pdf',
    roles: ['cooperative', 'encoder', 'super_admin'],
    badge: 'Center & Coop',
  },
]

export const OPEN_GUIDES_BAG_EVENT = 'mfp:open-guides-bag'

const storeListeners = new Set<() => void>()

function subscribeGuideSeen(listener: () => void): () => void {
  storeListeners.add(listener)
  if (typeof window === 'undefined') return () => { storeListeners.delete(listener) }
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith('mfp-guide-seen-v1:')) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    storeListeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function readSeenFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return true
  }
}

function writeSeenFlag(key: string, seen: boolean): void {
  try {
    if (seen) {
      window.localStorage.setItem(key, '1')
    } else {
      window.localStorage.removeItem(key)
    }
  } catch {
    // ignore storage quota/privacy mode failures
  }
  storeListeners.forEach(fn => fn())
}

function defaultTabForRole(role: string): GuideTab {
  if (role === 'farmer') return 'farmer'
  if (role === 'cooperative') return 'cooperative'
  return 'center'
}

export function GuidesBag({
  userId,
  userRole,
  userName,
  cooperativeName,
}: {
  userId?: string
  userRole?: string
  userName?: string
  cooperativeName?: string
}) {
  const role = userRole || 'viewer'
  const isAllowedRole =
    role === 'farmer' || role === 'cooperative' || role === 'encoder' || role === 'super_admin'
  const autoPopupRole = role === 'farmer' || role === 'cooperative'

  const storageKey = `mfp-guide-seen-v1:${role}:${userId || 'anon'}`
  const seen = useSyncExternalStore(
    subscribeGuideSeen,
    () => (autoPopupRole && userId ? readSeenFlag(storageKey) : true),
    () => true,
  )

  const [manualOpen, setManualOpen] = useState(false)
  const [welcomeDismissed, setWelcomeDismissed] = useState(false)
  const [dontShowAgain, setDontShowAgain] = useState(true)
  const [activeTab, setActiveTab] = useState<GuideTab>(() => defaultTabForRole(role))
  const [stepIndex, setStepIndex] = useState(0)

  useEffect(() => {
    if (!isAllowedRole) return
    const handleOpen = () => {
      setActiveTab(defaultTabForRole(role))
      setStepIndex(0)
      setManualOpen(true)
    }
    window.addEventListener(OPEN_GUIDES_BAG_EVENT, handleOpen)
    return () => window.removeEventListener(OPEN_GUIDES_BAG_EVENT, handleOpen)
  }, [isAllowedRole, role])

  const availableTabs = useMemo<Array<{ id: GuideTab; label: string }>>(() => {
    if (role === 'farmer') return [{ id: 'farmer', label: 'Farmer Guide' }]
    if (role === 'cooperative') {
      return [
        { id: 'cooperative', label: 'Cooperative Guide' },
        { id: 'farmer', label: 'Farmer Guide (For Teaching)' },
      ]
    }
    return [
      { id: 'center', label: 'Center / Admin Guide' },
      { id: 'cooperative', label: 'Cooperative Guide' },
      { id: 'farmer', label: 'Farmer Guide' },
    ]
  }, [role])

  const visiblePdfs = useMemo(
    () => PDF_GUIDES.filter(p => p.roles.includes(role)),
    [role],
  )

  if (!isAllowedRole) return null

  const showFirstTimeWelcome = autoPopupRole && !seen && !welcomeDismissed && !manualOpen
  const isBagOpen = manualOpen
  const steps =
    activeTab === 'farmer' ? FARMER_STEPS : activeTab === 'cooperative' ? COOP_STEPS : CENTER_STEPS
  const safeStepIdx = Math.min(stepIndex, steps.length - 1)
  const activeStep = steps[safeStepIdx]

  function dismissWelcome(openFullBag = false) {
    if (dontShowAgain && userId) {
      writeSeenFlag(storageKey, true)
    }
    setWelcomeDismissed(true)
    if (openFullBag) {
      setActiveTab(defaultTabForRole(role))
      setStepIndex(0)
      setManualOpen(true)
    }
  }

  function closeBag() {
    setManualOpen(false)
  }

  return (
    <>
      {/* Floating Guides Bag Pill (bottom-right, always reachable) */}
      <button
        type="button"
        className="no-print"
        onClick={() => {
          setActiveTab(defaultTabForRole(role))
          setStepIndex(0)
          setManualOpen(true)
        }}
        title="Open Guides & Manuals Bag"
        style={{
          position: 'fixed',
          right: 20,
          bottom: 20,
          zIndex: 90,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.6rem 0.95rem',
          borderRadius: 999,
          background: 'var(--navy)',
          color: 'white',
          border: '2px solid var(--gold)',
          boxShadow: '0 10px 25px rgba(10, 22, 40, 0.28)',
          fontSize: '0.8rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <Briefcase size={16} color="#f5a623" />
        <span>Guides Bag</span>
      </button>

      {/* First-Time Login Welcome Pop-up (Cooperative & Farmer only) */}
      {showFirstTimeWelcome && (
        <div
          className="no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome Quick-Start Guide"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 130,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(10, 22, 40, 0.68)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: 540,
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: 0,
              borderTop: '4px solid var(--gold)',
            }}
          >
            <div style={{ background: 'var(--navy)', color: 'white', padding: '1.15rem 1.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(245, 166, 35, 0.2)', color: '#fbbf24', padding: '0.18rem 0.55rem', borderRadius: 999, fontSize: '0.68rem', fontWeight: 700, marginBottom: 6 }}>
                  <Sparkles size={12} /> First-Time Quick Guide
                </div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'white' }}>
                  {role === 'farmer'
                    ? 'Welcome! Maligayang Pagdating'
                    : 'Welcome to Your Cooperative Portal'}
                </h2>
                <p style={{ fontSize: '0.78rem', color: '#cbd5e1', marginTop: 3 }}>
                  {userName ? `${userName}` : ''}
                  {cooperativeName ? ` · ${cooperativeName}` : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close welcome guide"
                onClick={() => dismissWelcome(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.15rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <p style={{ fontSize: '0.84rem', color: '#334155', lineHeight: 1.5 }}>
                {role === 'farmer'
                  ? 'Here is a quick 4-step walkthrough on how to submit your weekly milk deliveries and farm expenses. You can reopen this anytime from the Guides Bag button.'
                  : 'Use your portal to register your farmers, monitor accumulated weekly-to-monthly MFP income, and fill in missed weeks or monthly totals. You can reopen all guides anytime from the Guides Bag button.'}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {(role === 'farmer' ? FARMER_STEPS : COOP_STEPS).map(st => (
                  <div
                    key={st.title}
                    style={{
                      padding: '0.65rem 0.85rem',
                      borderRadius: 8,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy)' }}>
                      {st.title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: 2, lineHeight: 1.45 }}>
                      {st.body}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.2rem' }}>
                {visiblePdfs.map(pdf => (
                  <a
                    key={pdf.id}
                    href={pdf.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline"
                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem' }}
                  >
                    <FileText size={13} /> Open {pdf.badge} PDF
                  </a>
                ))}
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.76rem', color: '#475569', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={e => setDontShowAgain(e.target.checked)}
                />
                Don&apos;t show this welcome pop-up automatically next time I sign in
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => dismissWelcome(true)}
                  className="btn btn-outline"
                  style={{ fontSize: '0.8rem' }}
                >
                  <Briefcase size={14} /> Open Guides Bag
                </button>
                <button
                  type="button"
                  onClick={() => dismissWelcome(false)}
                  className="btn btn-gold"
                  style={{ fontSize: '0.8rem', fontWeight: 700 }}
                >
                  Got it, Start Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Guides Bag Modal */}
      {isBagOpen && (
        <div
          className="no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Guides and Manuals Bag"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 130,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            background: 'rgba(10, 22, 40, 0.66)',
            backdropFilter: 'blur(3px)',
          }}
          onClick={e => {
            if (e.target === e.currentTarget) closeBag()
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: 720,
              maxHeight: '92vh',
              overflowY: 'auto',
              padding: 0,
              borderTop: '4px solid var(--gold)',
            }}
          >
            {/* Header */}
            <div style={{ background: 'var(--navy)', color: 'white', padding: '1rem 1.3rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--gold)', color: 'var(--navy)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Briefcase size={20} />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'white' }}>
                    Guides &amp; Manuals Bag
                  </h2>
                  <p style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
                    Step-by-step tutorials, formula references, and downloadable PDF handouts
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close Guides Bag"
                onClick={closeBag}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.15rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* PDF Guidebooks Download Shelf */}
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748b', marginBottom: '0.5rem' }}>
                  PDF Guidebooks (View or Download)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.65rem' }}>
                  {visiblePdfs.map(pdf => (
                    <div
                      key={pdf.id}
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: 10,
                        padding: '0.8rem 0.9rem',
                        background: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '0.65rem',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <FileText size={15} color="#0a1628" />
                          <span className="badge" style={{ background: '#fef3c7', color: '#92400e', fontSize: '0.64rem', fontWeight: 700 }}>
                            {pdf.badge}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--navy)' }}>
                          {pdf.title}
                        </div>
                        <div style={{ fontSize: '0.73rem', color: '#64748b', marginTop: 2 }}>
                          {pdf.subtitle}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '0.45rem' }}>
                        <a
                          href={pdf.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline"
                          style={{ flex: 1, justifyContent: 'center', fontSize: '0.74rem', padding: '0.32rem 0.5rem' }}
                        >
                          <ExternalLink size={13} /> View PDF
                        </a>
                        <a
                          href={pdf.href}
                          download={pdf.filename}
                          className="btn btn-gold"
                          style={{ flex: 1, justifyContent: 'center', fontSize: '0.74rem', padding: '0.32rem 0.5rem', fontWeight: 700 }}
                        >
                          <Download size={13} /> Download
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Step-by-Step Walkthrough */}
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
                <div style={{ padding: '0.65rem 0.9rem', background: '#f1f5f9', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy)' }}>
                    <BookOpen size={15} /> Interactive Walkthrough
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {availableTabs.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(t.id)
                          setStepIndex(0)
                        }}
                        style={{
                          padding: '0.26rem 0.6rem',
                          borderRadius: 6,
                          border: activeTab === t.id ? '1px solid var(--navy)' : '1px solid #cbd5e1',
                          background: activeTab === t.id ? 'var(--navy)' : 'white',
                          color: activeTab === t.id ? 'white' : '#334155',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ padding: '1rem 1.1rem', background: 'white' }}>
                  <div style={{ display: 'flex', gap: 5, marginBottom: '0.8rem' }}>
                    {steps.map((s, idx) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={() => setStepIndex(idx)}
                        aria-label={`Step ${idx + 1}`}
                        style={{
                          flex: 1,
                          height: 6,
                          borderRadius: 999,
                          border: 'none',
                          cursor: 'pointer',
                          background: idx <= safeStepIdx ? 'var(--gold)' : '#e2e8f0',
                        }}
                      />
                    ))}
                  </div>

                  <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--navy)' }}>
                    {activeStep.title}
                  </div>
                  {activeStep.subtitle && (
                    <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b', marginTop: 2 }}>
                      {activeStep.subtitle}
                    </div>
                  )}
                  <p style={{ fontSize: '0.83rem', color: '#334155', lineHeight: 1.55, marginTop: '0.6rem' }}>
                    {activeStep.body}
                  </p>
                  {activeStep.tip && (
                    <div style={{ marginTop: '0.7rem', padding: '0.55rem 0.75rem', borderRadius: 8, background: '#fef3c7', color: '#92400e', fontSize: '0.75rem', fontWeight: 600 }}>
                      Tip: {activeStep.tip}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.95rem' }}>
                    <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b' }}>
                      Step {safeStepIdx + 1} of {steps.length}
                    </span>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button
                        type="button"
                        disabled={safeStepIdx === 0}
                        onClick={() => setStepIndex(i => Math.max(0, i - 1))}
                        className="btn btn-outline"
                        style={{ fontSize: '0.75rem', padding: '0.28rem 0.6rem' }}
                      >
                        <ChevronLeft size={14} /> Previous
                      </button>
                      <button
                        type="button"
                        disabled={safeStepIdx >= steps.length - 1}
                        onClick={() => setStepIndex(i => Math.min(steps.length - 1, i + 1))}
                        className="btn btn-gold"
                        style={{ fontSize: '0.75rem', padding: '0.28rem 0.7rem', fontWeight: 700 }}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Formula Strip */}
              <div style={{ background: 'var(--navy)', color: 'white', borderRadius: 10, padding: '0.75rem 0.95rem', borderTop: '3px solid var(--gold)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.7rem', fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                  <Calculator size={13} /> Automatic Formulas
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem', fontSize: '0.75rem' }}>
                  <div><strong>Gross Income</strong> = Volume (L) × Price/L</div>
                  <div><strong>Total Costs</strong> = Feeds + Biologics + Labor + Other</div>
                  <div><strong>Net Income</strong> = Gross − Total Costs</div>
                </div>
                <div style={{ fontSize: '0.68rem', color: '#cbd5e1', marginTop: 6 }}>
                  Monthly roll-up uses the latest week’s lactating cow count and weighted average Price/L. Negative net income is allowed.
                </div>
              </div>

              {/* Footer */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                {autoPopupRole && userId ? (
                  <button
                    type="button"
                    onClick={() => {
                      writeSeenFlag(storageKey, false)
                      setWelcomeDismissed(false)
                      setManualOpen(false)
                    }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <RotateCcw size={13} /> Show first-time welcome pop-up again
                  </button>
                ) : <span />}
                <button
                  type="button"
                  onClick={closeBag}
                  className="btn btn-outline"
                  style={{ fontSize: '0.78rem' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

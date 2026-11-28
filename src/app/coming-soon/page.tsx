export const dynamic = 'force-static'

export const metadata = {
  title: 'Yorkstores — Coming soon',
  description: 'Coming soon.',
}

export default function ComingSoonPage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1.5rem',
        background: '#0E0E12',
        color: '#fff',
        fontFamily: 'Poppins, Outfit, system-ui, -apple-system, sans-serif',
        padding: '2rem',
        textAlign: 'center',
      }}
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 44" fill="#FF6B85" width="96" height="106" aria-hidden="true">
        <ellipse cx="20" cy="30" rx="13" ry="9" />
        <ellipse cx="30" cy="16" rx="8" ry="7" />
        <ellipse cx="37" cy="19" rx="4" ry="3" />
        <ellipse cx="24" cy="10" rx="4" ry="5" transform="rotate(-15 24 10)" />
        <ellipse cx="33" cy="9" rx="3.5" ry="5" transform="rotate(15 33 9)" />
        <path d="M7 26 Q2 18 6 14 Q9 11 11 15 Q9 18 11 23" />
        <rect x="26" y="36" width="4" height="8" rx="2" />
        <rect x="20" y="36" width="4" height="8" rx="2" />
        <rect x="13" y="36" width="4" height="8" rx="2" />
        <rect x="7" y="35" width="4" height="9" rx="2" />
      </svg>
      <h1 style={{ fontSize: '1.75rem', fontWeight: 700, margin: 0, letterSpacing: '-0.01em' }}>Coming soon</h1>
    </main>
  )
}

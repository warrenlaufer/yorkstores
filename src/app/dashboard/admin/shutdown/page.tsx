import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import { Role, OrderStatus, WithdrawalStatus } from '@prisma/client'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Admin-only wind-down report: everything the platform still owes, in one place, so nothing is
// missed when pausing operations. Read-only — it changes nothing.
export default async function ShutdownReportPage() {
  const user = await getSession()
  if (!user || user.role !== Role.ADMIN) redirect('/dashboard')

  const [
    activeDrops,
    pendingPurchases,
    unshippedOrders,
    pendingWithdrawals,
    buyerBalances,
    storeBalances,
  ] = await Promise.all([
    // 1. Live drops still taking money
    prisma.drop.findMany({
      where: { isActive: true },
      select: { id: true, name: true, owner: { select: { name: true, email: true } }, _count: { select: { boxes: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    // 2. Undecided pulls — item owed to a buyer (ship or sell-back not yet chosen)
    prisma.purchase.findMany({
      where: { outcome: null, revealedAt: { not: null } },
      select: {
        id: true, revealedAt: true, itemName: true, itemPrice: true,
        buyer: { select: { name: true, email: true } },
        drop: { select: { name: true } },
      },
      orderBy: { revealedAt: 'asc' },
    }),
    // 3. Deliveries chosen but not yet shipped — physical items owed
    prisma.order.findMany({
      where: { status: { in: [OrderStatus.PENDING, OrderStatus.SHIPPED] } },
      select: {
        id: true, status: true, recipientName: true, createdAt: true, trackingNumber: true,
        purchase: { select: { itemName: true, itemPrice: true } },
        drop: { select: { name: true, owner: { select: { name: true } } } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    // 4. Withdrawal requests awaiting payout
    prisma.withdrawal.findMany({
      where: { status: WithdrawalStatus.PENDING },
      select: { id: true, source: true, amount: true, createdAt: true, user: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    // 5. Buyer wallet balances still held (cash is real money owed)
    prisma.user.findMany({
      where: { cashBalance: { gt: 0 } },
      select: { id: true, name: true, email: true, cashBalance: true, promoBalance: true },
      orderBy: { cashBalance: 'desc' },
    }),
    // 6. Store balances (positive = owed to seller; negative = seller owes platform)
    prisma.user.findMany({
      where: { role: Role.STORE_OWNER },
      select: { id: true, name: true, email: true, storeBalance: true },
      orderBy: { storeBalance: 'desc' },
    }),
  ])

  const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0)
  const now = Date.now()
  const mins = (d: Date | null) => d ? Math.round((now - new Date(d).getTime()) / 60000) : 0

  const pendingItemValue = sum(pendingPurchases, p => Number(p.itemPrice ?? 0))
  const buyerCashOwed = sum(buyerBalances, b => Number(b.cashBalance))
  const storeOwed = sum(storeBalances.filter(s => Number(s.storeBalance) > 0), s => Number(s.storeBalance))
  const storeDebt = sum(storeBalances.filter(s => Number(s.storeBalance) < 0), s => Number(s.storeBalance))
  const withdrawalTotal = sum(pendingWithdrawals, w => Number(w.amount))

  const card: React.CSSProperties = { background: 'var(--surface-2)', border: '1px solid #303039', borderRadius: 12, padding: '1rem 1.25rem', marginBottom: '1.25rem' }
  const th: React.CSSProperties = { textAlign: 'left', padding: '7px 10px', fontSize: 11.5, color: 'var(--text3)', fontWeight: 700, borderBottom: '1px solid #303039', textTransform: 'uppercase', letterSpacing: '.03em' }
  const td: React.CSSProperties = { padding: '7px 10px', fontSize: 13, borderBottom: '1px solid #24242e' }
  const good: React.CSSProperties = { color: '#3BD17A', fontWeight: 700 }
  const warn: React.CSSProperties = { color: 'var(--accent)', fontWeight: 700 }

  const Section = ({ n, title, count, children }: { n: number; title: string; count: number; children: React.ReactNode }) => (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: count > 0 ? 12 : 0 }}>
        <span style={{ fontSize: 15, fontWeight: 800 }}>{n}. {title}</span>
        <span style={count > 0 ? warn : good}>{count > 0 ? `${count} outstanding` : 'clear ✓'}</span>
      </div>
      {count > 0 && children}
    </div>
  )

  const allClear = activeDrops.length === 0 && pendingPurchases.length === 0 && unshippedOrders.length === 0 && pendingWithdrawals.length === 0 && buyerCashOwed === 0 && storeOwed === 0

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: '1.5rem 1rem 4rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
        <Link href="/dashboard/admin" style={{ color: 'var(--accent)', fontSize: 13, textDecoration: 'none' }}>← Admin</Link>
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>Shutdown Report</h1>
      </div>
      <p style={{ color: 'var(--text3)', fontSize: 13, margin: '0 0 1.25rem' }}>
        Everything the platform still owes before going quiet. Read-only — settle each section, then stop the services. Snapshot as of {new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })} PT.
      </p>

      {/* Money summary */}
      <div style={{ ...card, background: 'rgba(255,107,133,0.06)', borderColor: 'var(--accent)' }}>
        <div style={{ fontSize: 12, color: 'var(--text3)', fontWeight: 700, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '.03em' }}>Money owed — totals</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <div><div style={{ fontSize: 22, fontWeight: 800 }}>{money(buyerCashOwed)}</div><div style={{ fontSize: 12, color: 'var(--text3)' }}>Buyer cash held</div></div>
          <div><div style={{ fontSize: 22, fontWeight: 800 }}>{money(storeOwed)}</div><div style={{ fontSize: 12, color: 'var(--text3)' }}>Seller balances owed</div></div>
          <div><div style={{ fontSize: 22, fontWeight: 800 }}>{money(withdrawalTotal)}</div><div style={{ fontSize: 12, color: 'var(--text3)' }}>Pending withdrawals</div></div>
          <div><div style={{ fontSize: 22, fontWeight: 800 }}>{money(pendingItemValue)}</div><div style={{ fontSize: 12, color: 'var(--text3)' }}>Undecided item value</div></div>
          {storeDebt < 0 && <div><div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text3)' }}>{money(storeDebt)}</div><div style={{ fontSize: 12, color: 'var(--text3)' }}>Seller debt to platform</div></div>}
        </div>
        <p style={{ fontSize: 11.5, color: 'var(--text3)', margin: '12px 0 0', lineHeight: 1.5 }}>
          Pending withdrawals are a subset already requested out of buyer cash / seller balances, not an additional sum. Undecided item value is the retail value in play, not cash owed — most resolves to a sell-back credit at your buyback %.
        </p>
      </div>

      {allClear && (
        <div style={{ ...card, background: 'rgba(59,209,122,0.08)', borderColor: '#3BD17A' }}>
          <div style={{ fontSize: 15, fontWeight: 800, ...good }}>All obligations clear.</div>
          <div style={{ fontSize: 13, color: 'var(--text)', marginTop: 4 }}>Safe to stop services. Don&rsquo;t delete the database or repo — pause/downgrade so this stays reversible.</div>
        </div>
      )}

      <Section n={1} title="Live drops still taking money" count={activeDrops.length}>
        <p style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 10px' }}>Deactivate these first — every new purchase is a new obligation. Edit each drop and set it inactive.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Drop</th><th style={th}>Seller</th><th style={th}>Boxes</th></tr></thead>
          <tbody>{activeDrops.map(d => (
            <tr key={d.id}><td style={td}>{d.name}</td><td style={{ ...td, color: 'var(--text3)' }}>{d.owner.name} ({d.owner.email})</td><td style={td}>{d._count.boxes}</td></tr>
          ))}</tbody>
        </table>
      </Section>

      <Section n={2} title="Undecided pulls (item owed to buyer)" count={pendingPurchases.length}>
        <p style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 10px' }}>Buyer opened a box but hasn&rsquo;t chosen ship-or-sell. Loading any dashboard auto-resolves ones past the 5-min window; anything lingering here needs a look.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Item</th><th style={th}>Value</th><th style={th}>Buyer</th><th style={th}>Drop</th><th style={th}>Revealed</th></tr></thead>
          <tbody>{pendingPurchases.map(p => (
            <tr key={p.id}>
              <td style={td}>{p.itemName ?? '—'}</td>
              <td style={td}>{money(Number(p.itemPrice ?? 0))}</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{p.buyer.name} ({p.buyer.email})</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{p.drop.name}</td>
              <td style={{ ...td, color: mins(p.revealedAt) > 10 ? 'var(--accent)' : 'var(--text3)' }}>{mins(p.revealedAt)} min ago</td>
            </tr>
          ))}</tbody>
        </table>
      </Section>

      <Section n={3} title="Unshipped deliveries (physical item owed)" count={unshippedOrders.length}>
        <p style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 10px' }}>Buyer chose delivery. These must be shipped — most likely to cause chargebacks if dropped. &ldquo;Shipped&rdquo; without tracking still needs follow-through.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Item</th><th style={th}>Status</th><th style={th}>Recipient</th><th style={th}>Seller</th><th style={th}>Age</th></tr></thead>
          <tbody>{unshippedOrders.map(o => (
            <tr key={o.id}>
              <td style={td}>{o.purchase.itemName ?? '—'}</td>
              <td style={{ ...td, ...(o.status === OrderStatus.PENDING ? warn : {}) }}>{o.status}{o.status === OrderStatus.SHIPPED && !o.trackingNumber ? ' (no tracking)' : ''}</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{o.recipientName}</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{o.drop.owner.name}</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{Math.round((now - new Date(o.createdAt).getTime()) / 86400000)}d</td>
            </tr>
          ))}</tbody>
        </table>
      </Section>

      <Section n={4} title="Pending withdrawal requests" count={pendingWithdrawals.length}>
        <p style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 10px' }}>Approve &amp; pay these via the Withdrawals section (Stripe Connect transfer).</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Who</th><th style={th}>Source</th><th style={th}>Amount</th><th style={th}>Requested</th></tr></thead>
          <tbody>{pendingWithdrawals.map(w => (
            <tr key={w.id}>
              <td style={td}>{w.user.name} ({w.user.email})</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{w.source}</td>
              <td style={td}>{money(Number(w.amount))}</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{Math.round((now - new Date(w.createdAt).getTime()) / 86400000)}d ago</td>
            </tr>
          ))}</tbody>
        </table>
      </Section>

      <Section n={5} title="Buyer wallet balances held" count={buyerBalances.length}>
        <p style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 10px' }}>Cash is real money owed (refundable). Promo is non-withdrawable credit — it expires with the platform, nothing owed.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Buyer</th><th style={th}>Cash (owed)</th><th style={th}>Promo (not owed)</th></tr></thead>
          <tbody>{buyerBalances.map(b => (
            <tr key={b.id}>
              <td style={td}>{b.name} ({b.email})</td>
              <td style={{ ...td, ...warn }}>{money(Number(b.cashBalance))}</td>
              <td style={{ ...td, color: 'var(--text3)' }}>{money(Number(b.promoBalance))}</td>
            </tr>
          ))}</tbody>
        </table>
      </Section>

      <Section n={6} title="Seller store balances" count={storeBalances.filter(s => Number(s.storeBalance) !== 0).length}>
        <p style={{ fontSize: 12, color: 'var(--text3)', margin: '0 0 10px' }}>Positive = owed to the seller (pay out). Negative = seller owes the platform (likely platform-fronted buybacks).</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={th}>Seller</th><th style={th}>Balance</th></tr></thead>
          <tbody>{storeBalances.filter(s => Number(s.storeBalance) !== 0).map(s => {
            const v = Number(s.storeBalance)
            return <tr key={s.id}><td style={td}>{s.name} ({s.email})</td><td style={{ ...td, ...(v < 0 ? { color: 'var(--text3)' } : warn) }}>{money(v)}</td></tr>
          })}</tbody>
        </table>
      </Section>
    </div>
  )
}

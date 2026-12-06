import { useEffect, useState } from 'react'
import { ArrowUpRight, QrCode, Snowflake } from 'lucide-react'
import { Panel } from './ui.tsx'

const classificationSource = 'https://www.wcoomd.org/-/media/wco/public/global/pdf/topics/nomenclature/instruments-and-tools/hs-nomenclature-2022/2022/0103_2022e.pdf?la=en#page=10'
const localOnly = /^(localhost|127\..*|0\.0\.0\.0|\[::1\])$/i
const privateHost = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/i

function shareAddress() {
  try {
    const here = new URL(window.location.href)
    const target = localOnly.test(here.hostname) ? new URL(import.meta.env.VITE_DASHBOARD_SHARE_URL || '') : here
    if (!['http:', 'https:'].includes(target.protocol) || localOnly.test(target.hostname) || target.username || target.password) return null
    target.search = ''
    target.hash = '/overview'
    return target
  } catch {
    return null
  }
}

function PhoneAccess() {
  const [target] = useState(shareAddress)
  const [code, setCode] = useState('')
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!target) return
    let active = true
    void import('qrcode').then(({ toDataURL }) => toDataURL(target.href, {
      width: 336,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#151515', light: '#ffffff' },
    })).then(
      image => { if (active) setCode(image) },
      () => { if (active) setFailed(true) },
    )
    return () => { active = false }
  }, [target])

  return <Panel title="Open on your phone" tools={<QrCode className="context-icon" size={20} aria-hidden="true" />}>
    {target ? <div className="phone-share">
      <div>
        <p className="body-note">Scan the QR code with your phone’s camera.{privateHost.test(target.hostname) && ' Use the same Wi-Fi as this computer.'}</p>
        <a className="button mobile-address" href={target.href}>Open mobile link <ArrowUpRight size={14} aria-hidden="true" /></a>
        <p className="microcopy mobile-host">{target.host}</p>
      </div>
      {code ? <img className="mobile-qr" src={code} width={144} height={144} alt="QR code to open the dashboard on your phone" />
        : <p className="qr-state" role="status">{failed ? 'QR unavailable. Use the mobile link.' : 'Preparing QR code…'}</p>}
    </div> : <p className="body-note">Open the dashboard at its network or published address to display a QR code.</p>}
  </Panel>
}

export function OverviewContext() {
  return <div className="two-grid overview-context">
    <Panel title="Frozen shrimp and prawns" subtitle="Product in this dashboard · HS 030617"
      tools={<Snowflake className="context-icon" size={20} aria-hidden="true" />}>
      <p className="body-note">Shrimp and prawns sold frozen for storage and transport in the cold chain. HS 030617 is the customs category for frozen “other shrimps and prawns.” The tariff lists a separate cold-water category under HS 030616.</p>
      <p className="body-note">The dashboard uses this product code to compare Ecuador’s export destinations and assess price exposure in the Santa Priscila case.</p>
      <a className="source-link product-source" href={classificationSource} target="_blank" rel="noreferrer">World Customs Organization · HS Chapter 3 <ArrowUpRight size={13} aria-hidden="true" /></a>
    </Panel>
    <PhoneAccess />
  </div>
}

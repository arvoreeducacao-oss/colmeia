import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../../api/fetch-json.js'
import { inApp } from '../../phone/app-bridge.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { pageTitle } from '../../shell/page-header.js'
import { Bone } from '../../ui/bone.js'
import { Button, ButtonLink } from '../../ui/button.js'
import { PrinterIcon } from '../../ui/icons.js'
import { useReloadable } from '../time/use-reloadable.js'
import { type Certificate, loadCertificate } from './api.js'
import { CertificateArticle } from './certificate-page.js'
import { messages } from './messages.js'
import { trackRoute } from './my-tracks-page.js'
import { phoneTracksMessages } from './phone-tracks-messages.js'
import './phone-tracks.css'

const text = messages.certificate

export function PhoneCertificate({
  certificate,
  canPrint = true,
}: {
  certificate: Certificate
  canPrint?: boolean
}) {
  return (
    <div className="tk-lesson tk-cert">
      <CertificateArticle certificate={certificate} />
      {canPrint ? (
        <div className="tk-foot">
          <Button variant="primary" onClick={() => window.print()}>
            <PrinterIcon weight="bold" aria-hidden="true" />
            {text.print}
          </Button>
        </div>
      ) : (
        <p className="tk-privacy">{phoneTracksMessages.printElsewhere}</p>
      )}
    </div>
  )
}

export function PhoneCertificatePage() {
  const { trackId = '', personId = null } = useParams()
  const { resource, reload } = useReloadable(() => loadCertificate(trackId, personId))
  const [canPrint] = useState(() => !inApp())
  useEffect(() => {
    document.title = pageTitle(text.title)
  }, [])
  if (resource.status === 'ready') {
    return <PhoneCertificate certificate={resource.data} canPrint={canPrint} />
  }
  if (resource.status === 'loading') {
    return (
      <div role="status" aria-live="polite" aria-busy="true">
        <span className="e-visually-hidden">{phoneTracksMessages.loading.certificate}</span>
        <div className="phn-bones tk-cert-bones" aria-hidden="true">
          <Bone />
        </div>
      </div>
    )
  }
  if (resource.error instanceof ApiError && resource.error.status === 409) {
    return (
      <section className="tk-none">
        <h2>{text.pending.title}</h2>
        <p>{text.pending.text}</p>
        <ButtonLink to={trackRoute(trackId)}>{text.pending.action}</ButtonLink>
      </section>
    )
  }
  return <PhoneTrouble title={text.loadError} {...messages.failure} onRetry={reload} />
}

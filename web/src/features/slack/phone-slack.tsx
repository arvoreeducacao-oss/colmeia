import { Check, SlackLogo, X } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { useResource } from '../../api/use-resource.js'
import { haptic } from '../../phone/app-bridge.js'
import { usePhoneNotice } from '../../phone/frame.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneGroup } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AlertDialog } from '../../ui/alert-dialog.js'
import { TeamIcon } from '../../ui/bar-icons.js'
import { Bone } from '../../ui/bone.js'
import { Button } from '../../ui/button.js'
import { ChatCircleTextIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import { disconnectSlack, loadSlackConnection, type SlackConnection, startSlackConnect } from './api.js'
import { messages as t } from './messages.js'
import { connectedSinceLabel, SlackResultNotice, useSlackResult } from './slack-page.js'

function Facts({
  id,
  title,
  items,
  icon,
}: {
  id: string
  title: string
  items: readonly (string | { title: string; text: string })[]
  icon: (index: number) => ReactNode
}) {
  return (
    <PhoneGroup id={id} title={title}>
      <ul className="phn-rows sl-facts">
        {items.map((item, index) => {
          const fact = typeof item === 'string' ? { title: item, text: null } : item
          return (
            <li key={fact.title}>
              <div className="phn-row">
                {icon(index)}
                <span className="phn-row-text is-whole">
                  <span className="phn-row-title">{fact.title}</span>
                  {fact.text ? <span className="phn-row-detail">{fact.text}</span> : null}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

const outputIcons = [TeamIcon, ChatCircleTextIcon]

export function PhoneSlackReading() {
  const { reads, output, never } = t.reading
  return (
    <>
      <Facts
        id="sl-reads"
        title={reads.title}
        items={reads.items}
        icon={() => <Check className="is-ok" weight="bold" aria-hidden="true" />}
      />
      <Facts
        id="sl-output"
        title={output.title}
        items={output.items}
        icon={(index) => {
          const Icon = outputIcons[index] ?? ChatCircleTextIcon
          return <Icon weight="bold" aria-hidden="true" />
        }}
      />
      <Facts
        id="sl-never"
        title={never.title}
        items={never.items}
        icon={() => <X weight="bold" aria-hidden="true" />}
      />
    </>
  )
}

export function SlackState({ connection, email }: { connection: SlackConnection; email: string }) {
  const c = t.connection
  if (connection.available && connection.connected)
    return (
      <div className="phn-intro">
        <h2 className="sl-email">{email}</h2>
        <p className="sl-since">
          <StatusDot status="ok" />
          {connectedSinceLabel(connection.connectedAt) ?? c.connectedNoDate}
        </p>
      </div>
    )
  return (
    <div className="phn-intro">
      <h2>{connection.available ? c.notConnected : c.unavailable}</h2>
      <p>{connection.available ? c.notConnectedText : c.unavailableText}</p>
    </div>
  )
}

function Disconnect({ onDisconnected }: { onDisconnected: () => void }) {
  const [state, setState] = useState<'idle' | 'asking' | 'busy' | 'failed'>('idle')
  return (
    <>
      <Button sends onClick={() => setState('asking')}>
        {t.connection.disconnect}
      </Button>
      <AlertDialog
        open={state !== 'idle'}
        onOpenChange={(open) => setState(open ? 'asking' : 'idle')}
        title={t.confirm.title}
        text={t.confirm.text}
        confirmLabel={t.connection.disconnect}
        cancelLabel={t.confirm.stay}
        tone="danger"
        busy={state === 'busy'}
        error={state === 'failed' ? t.confirm.failed : null}
        onConfirm={() => {
          setState('busy')
          disconnectSlack().then(onDisconnected, () => setState('failed'))
        }}
      />
    </>
  )
}

export function PhoneSlackView({
  connection,
  email,
  onConnect,
  onDisconnected,
}: {
  connection: SlackConnection
  email: string
  onConnect: () => void
  onDisconnected: () => void
}) {
  return (
    <>
      <SlackState connection={connection} email={email} />
      <PhoneSlackReading />
      {connection.available ? (
        <div className="phn-send sl-send">
          {connection.connected ? (
            <Disconnect onDisconnected={onDisconnected} />
          ) : (
            <Button variant="primary" sends onClick={onConnect}>
              <SlackLogo weight="bold" aria-hidden="true" />
              {t.connection.connect}
            </Button>
          )}
        </div>
      ) : null}
    </>
  )
}

function StateBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-intro">
        <Bone width="58%" height={20} />
        <Bone width="88%" height={13} />
      </div>
    </div>
  )
}

export function PhoneSlackPage() {
  const session = useSession()
  const notify = usePhoneNotice()
  const [result, closeResult] = useSlackResult()
  const resource = useResource(loadSlackConnection)
  const [disconnected, setDisconnected] = useState(false)
  return (
    <>
      <PageHeader title={t.title} />
      <div className="phn-page">
        {result ? <SlackResultNotice result={result} onClose={closeResult} /> : null}
        {resource.status === 'ready' ? (
          <PhoneSlackView
            connection={
              disconnected ? { ...resource.data, connected: false, connectedAt: null } : resource.data
            }
            email={session.person.workEmail}
            onConnect={startSlackConnect}
            onDisconnected={() => {
              haptic('done')
              setDisconnected(true)
              notify({ text: t.confirm.done, tone: 'ok' })
            }}
          />
        ) : (
          <>
            {resource.status === 'error' ? (
              <PhoneTrouble {...t.loadError} onRetry={() => resource.retry?.()} />
            ) : (
              <PhoneLoading label={t.loading}>
                <StateBones />
              </PhoneLoading>
            )}
            <PhoneSlackReading />
          </>
        )}
      </div>
    </>
  )
}

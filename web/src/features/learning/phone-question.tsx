import { Check } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Checkbox } from '../../ui/checkbox.js'
import { CheckCircleIcon, ShieldCheckIcon, ShieldWarningIcon, XCircleIcon } from '../../ui/icons.js'
import { RadioGroup } from '../../ui/radio-group.js'
import type { Answer, Framing, Question } from './api.js'
import { CardView } from './cards.js'
import { toneOf, wordsFor } from './feedback.js'
import { toggleItem, toggleZone } from './lesson-flow.js'
import { messages } from './messages.js'
import { PhoneChat } from './phone-chat.js'
import { eyebrow, itemVerdict, spotInstruction } from './question-view.js'
import { Pin, plainMode, type RichMode } from './rich-text.js'

type Props = {
  question: Question
  selection: Answer
  onSelect: (selection: Answer) => void
  checked: boolean
  framing: Framing
}

function optionLook(right: boolean, picked: boolean, checked: boolean): string {
  if (!checked) return 'tk-option'
  if (right) return 'tk-option is-right'
  return picked ? 'tk-option is-wrong' : 'tk-option is-past'
}

function Options({ question, selection, onSelect, checked }: Omit<Props, 'framing'>) {
  if (question.kind !== 'choice' && question.kind !== 'chat') return null
  return (
    <RadioGroup
      label={messages.lesson.optionsLabel}
      hideLabel
      look="plain"
      className="tk-options"
      name={question.id}
      disabled={checked}
      value={selection.option === null ? null : String(selection.option)}
      onChange={(value) => onSelect({ ...selection, option: Number(value) })}
      options={question.options.map((option, index) => {
        const right = checked && index === question.answer
        const picked = selection.option === index
        return {
          value: String(index),
          className: optionLook(right, picked, checked),
          label: (
            <>
              <span className="tk-dot" aria-hidden="true">
                {right ? (
                  <CheckCircleIcon weight="fill" />
                ) : checked && picked ? (
                  <XCircleIcon weight="fill" />
                ) : null}
              </span>
              <span>{option}</span>
            </>
          ),
        }
      })}
    />
  )
}

function Challenge({ question, selection, onSelect, checked, framing }: Props) {
  if (question.kind !== 'challenge') return null
  return (
    <fieldset className="tk-options">
      <legend className="e-visually-hidden">{messages.lesson.optionsLabel}</legend>
      {question.items.map((item) => {
        const on = selection.items.includes(item.id)
        return (
          <Checkbox
            key={item.id}
            look="plain"
            className={
              checked ? `tk-option tk-item ${item.scam ? 'is-wrong' : 'is-right'}` : 'tk-option tk-item'
            }
            checked={on}
            disabled={checked}
            onChange={() => onSelect(toggleItem(selection, item.id))}
          >
            <span className="tk-box" aria-hidden="true">
              {on ? <Check weight="bold" /> : null}
            </span>
            <span className="tk-item-text">
              <span className="tk-item-from">
                <b>{item.from}</b>
                <span>{messages.lesson.inbox[item.channel]}</span>
              </span>
              {item.detail ? <span className="tk-item-detail">{item.detail}</span> : null}
              <span className="tk-item-preview">
                {item.subject ? `${item.subject}. ` : null}
                {item.preview}
              </span>
              {checked ? (
                <span className="tk-item-verdict">
                  {item.clue === undefined ? null : (
                    <Pin n={item.clue} tone={item.scam ? 'danger' : 'safe'} />
                  )}
                  {itemVerdict(item, on, framing)}
                </span>
              ) : null}
            </span>
          </Checkbox>
        )
      })}
    </fieldset>
  )
}

export function JudgeChoice({
  selection,
  framing,
  onSelect,
}: {
  selection: Answer
  framing: Framing
  onSelect: (selection: Answer) => void
}) {
  const words = wordsFor(framing)
  return (
    <RadioGroup
      label={words.question}
      hideLabel
      look="plain"
      className="tk-judge"
      value={selection.verdict}
      onChange={(verdict) => onSelect({ ...selection, verdict })}
      options={[
        { verdict: 'safe' as const, label: words.safe, Icon: ShieldCheckIcon },
        { verdict: 'risky' as const, label: words.risky, Icon: ShieldWarningIcon },
      ].map(({ verdict, label, Icon }) => ({
        value: verdict,
        className: 'tk-option',
        label: (
          <>
            <Icon weight="fill" aria-hidden="true" />
            {label}
          </>
        ),
      }))}
    />
  )
}

export function LessonHead({
  icon,
  topic,
  title,
  children,
}: {
  icon: ReactNode
  topic: string
  title: string
  children?: ReactNode
}) {
  return (
    <header className="tk-head">
      <p className="tk-topic">
        {icon}
        {topic}
      </p>
      <h2 className="tk-prompt phn-own-title" tabIndex={-1}>
        {title}
      </h2>
      {children}
    </header>
  )
}

export function PhoneQuestion({ question, selection, onSelect, checked, framing }: Props) {
  const { icon: Icon, label } = eyebrow(question, framing)
  const revealed: RichMode = { kind: 'revealed', toneOf: (clue) => toneOf(question, clue) }
  const spot: RichMode = {
    kind: 'spot',
    selected: selection.zones,
    onToggle: (zone) =>
      onSelect(toggleZone(selection, zone, question.kind === 'spot' && (question.picks ?? 1) > 1)),
  }
  const card = 'card' in question ? question.card : undefined
  const mode = checked ? revealed : question.kind === 'spot' ? spot : plainMode
  return (
    <>
      <LessonHead icon={<Icon weight="bold" aria-hidden="true" />} topic={label} title={question.prompt}>
        {question.kind === 'spot' && !checked ? (
          <p className="tk-text-line">{spotInstruction(question.picks)}</p>
        ) : null}
      </LessonHead>
      {card ? (
        <div className="tk-card">
          {card.channel === 'whatsapp' || card.channel === 'sms' ? (
            <PhoneChat card={card} mode={mode} />
          ) : (
            <CardView card={card} mode={mode} />
          )}
        </div>
      ) : null}
      <Options question={question} selection={selection} onSelect={onSelect} checked={checked} />
      <Challenge
        question={question}
        selection={selection}
        onSelect={onSelect}
        checked={checked}
        framing={framing}
      />
    </>
  )
}

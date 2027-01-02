import { CaretRight } from '@phosphor-icons/react'
import { type ReactNode, useCallback } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import { isMissing, useViewScope } from '../../app/team-scope.js'
import { formatCalendarDate, interpolate, plural } from '../../i18n/format.js'
import { useBarTitle } from '../../phone/bar-title.js'
import { PhoneEmpty } from '../../phone/empty.js'
import { HelpSheet } from '../../phone/help-sheet.js'
import { PhoneLoading } from '../../phone/loading.js'
import { PhoneMeter } from '../../phone/meter.js'
import { PhoneNumbers } from '../../phone/numbers.js'
import { PhonePick } from '../../phone/pick.js'
import { PhoneGroup, PhoneRow } from '../../phone/rows.js'
import { PhoneTrouble } from '../../phone/trouble.js'
import { useSession } from '../../session/session-context.js'
import { PageHeader } from '../../shell/page-header.js'
import { AiMark } from '../../ui/ai.js'
import { Bone } from '../../ui/bone.js'
import { ButtonLink } from '../../ui/button.js'
import { localToday } from '../../ui/date.js'
import { ChartBarIcon, LockSimpleIcon } from '../../ui/icons.js'
import { StatusDot } from '../../ui/status-dot.js'
import {
  type GroupQuestion,
  isForbidden,
  loadResults,
  loadSurvey,
  loadSurveys,
  type ResultGroup,
  type SurveyDetail,
  type SurveyResults,
  type SurveySummary,
  teamClimatePath,
} from './climate-api.js'
import {
  audienceLabel,
  groupSurveys,
  listDate,
  listPeriod,
  situationOf,
  surveyDot,
  surveysSummary,
} from './climate-list-page.js'
import { climateMessages } from './climate-messages.js'
import {
  closedEarly,
  dayLabel,
  participationRows,
  planSteps,
  stateLabel,
  statusParts,
} from './climate-progress.js'
import {
  enpsOf,
  favorableOf,
  groupName,
  hasNps,
  oneDecimal,
  orderGroups,
  percent,
  SplitBar,
  signed,
  toneDot,
  topicSections,
} from './climate-results.js'
import './phone-climate.css'

const list = climateMessages.list
const words = climateMessages.survey
const results = climateMessages.results
const own = climateMessages.phone

function SurveyRow({ survey }: { survey: SurveySummary }) {
  const { answered, invited } = survey.counts
  const open = survey.status === 'open'
  const audience = audienceLabel(survey.teamIds)
  const answeredText = interpolate(list.answered, { answered, invited })
  return (
    <Link className="phn-row clm-survey" to={`${teamClimatePath}/surveys/${survey.id}`}>
      <span className="phn-row-text is-whole">
        <span className="clm-survey-head">
          <span className="phn-row-title">{survey.name}</span>
          {open ? <span className="clm-count">{interpolate(own.count, { answered, invited })}</span> : null}
        </span>
        <span className="phn-row-detail">
          {open
            ? interpolate(own.audienceUntil, { audience, date: listDate(survey.closesOn) })
            : interpolate(own.audienceAnswered, { audience, answered: answeredText })}
        </span>
        {open ? <PhoneMeter label={answeredText} done={answered} total={invited} /> : null}
      </span>
      <CaretRight className="phn-row-go" weight="bold" aria-hidden="true" />
    </Link>
  )
}

export function PhoneSurveyList({ surveys }: { surveys: readonly SurveySummary[] }) {
  const opened = surveys.filter(({ status }) => status !== 'draft')
  const groups = groupSurveys(opened)
  if (groups.length === 0) return <PhoneEmpty icon={ChartBarIcon} {...list.leaderEmpty} />
  return (
    <>
      <div className="phn-summary clm-summary">
        <p>{surveysSummary(opened)}</p>
        <HelpSheet label={own.help} text={list.leaderHelp} />
      </div>
      {groups.map(({ status, surveys: shown }) => (
        <PhoneGroup key={status} id={`clm-${status}`} title={list.groups[status]} count={shown.length}>
          <ul className="phn-rows">
            {shown.map((survey) => (
              <li key={survey.id}>
                <SurveyRow survey={survey} />
              </li>
            ))}
          </ul>
        </PhoneGroup>
      ))}
    </>
  )
}

function ListBones() {
  return (
    <PhoneLoading label={list.loading}>
      <div className="phn-bones" aria-hidden="true">
        <p className="phn-summary">
          <Bone width="62%" height={13} />
        </p>
        <div className="phn-group-title">
          <Bone width="84px" height={15} />
        </div>
        {['54%', '48%', '60%'].map((width) => (
          <div key={width} className="phn-row">
            <span className="phn-row-text">
              <Bone width={width} height={15} />
              <Bone width="42%" height={11} />
              <Bone width="100%" height={6} />
            </span>
          </div>
        ))}
      </div>
    </PhoneLoading>
  )
}

export function PhoneClimatePage() {
  const session = useSession()
  const scope = useViewScope()
  const load = useCallback((signal: AbortSignal) => loadSurveys(session, scope)(signal), [session, scope])
  const resource = useResource(load)
  useBarTitle(list.leaderTitle)
  return (
    <>
      <PageHeader title={list.leaderTitle} />
      {resource.status === 'loading' ? <ListBones /> : null}
      {resource.status === 'error' ? (
        <PhoneTrouble {...climateMessages.failure} onRetry={() => resource.retry?.()} />
      ) : null}
      {resource.status === 'ready' ? <PhoneSurveyList surveys={resource.data} /> : null}
    </>
  )
}

function situationLine(survey: SurveyDetail): string {
  const situation = situationOf(survey)
  return closedEarly(survey) === null ? situation : interpolate(own.early, { situation })
}

function Situation({ survey }: { survey: SurveyDetail }) {
  const { answered, invited } = survey.counts
  const line = interpolate(list.answered, { answered, invited })
  const rest = statusParts(survey).filter(({ key }) => key !== 'answered')
  return (
    <section className="phn-intro">
      <p className="clm-state">
        <StatusDot status={surveyDot[survey.status]} />
        {situationLine(survey)}
      </p>
      <h2>{line}</h2>
      <PhoneMeter label={line} done={answered} total={invited} />
      {rest.length > 0 ? <p>{`${rest.map(({ label }) => label).join(', ')}.`}</p> : null}
    </section>
  )
}

function Reading({ group, min }: { group: ResultGroup; min: number }) {
  const notes = [
    [own.rule, interpolate(words.progress.rule, { min })],
    [results.participation, results.participationHelp],
    ...(hasNps(group) ? [[results.enps, results.enpsHelp]] : []),
    [results.favorable, results.favorableHelp],
  ]
  return (
    <HelpSheet label={own.reading}>
      <dl className="phn-help-notes">
        {notes.map(([name, text]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className="phn-sheet-text">{text}</dd>
          </div>
        ))}
      </dl>
    </HelpSheet>
  )
}

function Question({ question, min }: { question: GroupQuestion; min: number }) {
  const { stats } = question
  const nps = question.kind === 'nps'
  return (
    <li className="clm-question">
      <div>
        <p>{question.text}</p>
        {stats ? (
          <SplitBar question={question} stats={stats} />
        ) : (
          <p className="clm-locked">
            <LockSimpleIcon weight="bold" aria-hidden="true" />
            {interpolate(results.tooFew, { min })}
          </p>
        )}
      </div>
      <span className="clm-score">
        <b>{stats ? (nps ? signed(stats.score) : oneDecimal(stats.mean)) : results.noNumber}</b>
        {stats ? <small>{nps ? results.enps : own.ofFive}</small> : null}
      </span>
    </li>
  )
}

function Questions({ group, min }: { group: ResultGroup; min: number }) {
  return (
    <PhoneGroup id="clm-questions" title={own.questions}>
      {topicSections(group.questions).map(({ topic, questions }) => (
        <section key={topic ?? 'none'} className="clm-topic">
          {topic ? <h3>{topic}</h3> : null}
          <ul>
            {questions.map((question) => (
              <Question key={question.key} question={question} min={min} />
            ))}
          </ul>
        </section>
      ))}
    </PhoneGroup>
  )
}

function Written({ group }: { group: ResultGroup }) {
  const written = group.questions.filter(({ kind }) => kind === 'open')
  if (written.length === 0) return null
  return (
    <PhoneGroup id="clm-written" title={results.openTitle}>
      <ul className="phn-rows">
        {written.map(({ key, text, answered }) => (
          <li key={key}>
            <PhoneRow whole title={text} detail={plural(answered, results.written)} />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

function Themes({ group, min, open }: { group: ResultGroup; min: number; open: boolean }) {
  if (!group.questions.some(({ kind }) => kind === 'open')) return null
  const { themes } = group
  const items = themes?.items ?? []
  return (
    <PhoneGroup
      id="clm-themes"
      title={results.themes}
      aside={
        <>
          <AiMark className="clm-ai" />
          <HelpSheet label={results.themes} text={results.themesHelp} />
        </>
      }
    >
      {themes && items.length > 0 ? (
        <>
          <ul className="clm-themes">
            {items.map(({ title, summary, tone, answers }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{summary}</p>
                <span className="clm-tone">
                  <StatusDot status={toneDot[tone]} />
                  {interpolate(own.toneAnswers, {
                    tone: climateMessages.tone[tone],
                    answers: plural(answers, results.themeAnswers),
                  })}
                </span>
              </li>
            ))}
          </ul>
          <p className="clm-note">
            {interpolate(results.themesRead, {
              date: formatCalendarDate(themes.readAt.slice(0, 10)),
              answers: plural(themes.answers, results.written),
            })}
          </p>
        </>
      ) : (
        <p className="mbr-none">
          {themes
            ? results.themesEmpty
            : open
              ? results.themesWaiting
              : interpolate(results.themesNone, { min })}
        </p>
      )}
    </PhoneGroup>
  )
}

function LeftOut({ data }: { data: SurveyResults }) {
  if (data.hiddenGroups === 0) return null
  return (
    <div className="clm-note clm-locked">
      <LockSimpleIcon weight="bold" aria-hidden="true" />
      <p>{plural(data.hiddenGroups, results.hidden)}</p>
      <HelpSheet
        label={results.anonymityLabel}
        text={interpolate(results.anonymity, { min: data.minGroupSize })}
      />
    </div>
  )
}

function ByGroup({ data }: { data: SurveyResults }) {
  const p = words.progress
  const rows = participationRows(data)
  if (rows.length < 2) return null
  const help = rows.some(({ state }) => state === 'left_out')
  return (
    <PhoneGroup
      id="clm-groups"
      title={p.byGroup}
      aside={
        help ? (
          <HelpSheet label={p.resultLabel} text={interpolate(p.resultHelp, { min: data.minGroupSize })} />
        ) : undefined
      }
    >
      <ul className="phn-rows">
        {rows.map((row) => (
          <li key={row.key}>
            <PhoneRow
              whole
              title={groupName(row)}
              detail={interpolate(list.answered, { answered: row.answered, invited: row.invited })}
              aside={
                <span className={row.state === 'shown' ? 'clm-row-state is-on' : 'clm-row-state'}>
                  {stateLabel(row)}
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </PhoneGroup>
  )
}

export function PhoneSurveyResults({ data }: { data: SurveyResults }) {
  const [params, setParams] = useSearchParams()
  const min = data.minGroupSize
  const open = data.survey.status === 'open'
  const groups = orderGroups(data.groups).map(({ group }) => group)
  const chosen = params.get('group')
  const group = groups.find(({ key }) => key === chosen) ?? groups[0]
  if (!group) {
    const missing = Math.max(0, min - data.survey.counts.answered)
    const none = open
      ? {
          title: own.waiting.title,
          text: [
            missing > 0 ? `${plural(missing, words.progress.missing)}.` : null,
            interpolate(own.waiting.text, { min }),
          ]
            .filter(Boolean)
            .join(' '),
        }
      : {
          title: interpolate(results.nothing.title, { min }),
          text: interpolate(results.nothing.closed, { min }),
        }
    return (
      <>
        <PhoneEmpty icon={LockSimpleIcon} {...none} />
        <LeftOut data={data} />
        <ByGroup data={data} />
      </>
    )
  }
  return (
    <>
      <PhoneGroup
        id="clm-outcome"
        title={open ? own.outcome.open : own.outcome.closed}
        aside={<Reading group={group} min={min} />}
      >
        {groups.length > 1 ? (
          <div className="clm-pick">
            <PhonePick
              label={results.group}
              options={groups.map((option) => ({ value: option.key, label: groupName(option) }))}
              value={group.key}
              onChange={(key) =>
                setParams(
                  (current) => {
                    const next = new URLSearchParams(current)
                    next.set('group', key)
                    return next
                  },
                  { replace: true },
                )
              }
            />
          </div>
        ) : null}
        <PhoneNumbers
          label={open ? own.outcome.open : own.outcome.closed}
          numbers={[
            {
              value: percent(group.participation),
              beside: interpolate(own.count, { answered: group.answered, invited: group.invited }),
              label: results.participation.toLowerCase(),
            },
            ...(hasNps(group) ? [{ value: signed(enpsOf(group)), label: results.enps }] : []),
            { value: percent(favorableOf(group)), label: results.favorableShort },
          ]}
        />
        <LeftOut data={data} />
      </PhoneGroup>
      <Questions group={group} min={min} />
      <Written group={group} />
      <Themes group={group} min={min} open={open} />
      <ByGroup data={data} />
    </>
  )
}

export function PhonePlan({
  survey,
  data,
  today = localToday(),
}: {
  survey: SurveyDetail
  data: SurveyResults | null
  today?: string
}) {
  const steps = planSteps(survey, data, today)
  return (
    <PhoneGroup id="clm-plan" title={survey.status === 'open' ? words.plan.open : words.plan.closed}>
      <ul className="phn-rows">
        {steps.map(({ key, state, text, notes = [], day }) => {
          const when = day ? dayLabel(day, today) : null
          return (
            <li key={key}>
              <PhoneRow
                whole
                title={text}
                status={state === 'warn' ? 'warn' : null}
                detail={
                  when || notes.length > 0 ? (
                    <>
                      {when}
                      {notes.map((note) => (
                        <span key={note} className="clm-step-note">
                          {note}
                        </span>
                      ))}
                    </>
                  ) : null
                }
              />
            </li>
          )
        })}
      </ul>
    </PhoneGroup>
  )
}

function About({ survey }: { survey: SurveyDetail }) {
  const c = list.columns
  const facts = [
    [c.kind, climateMessages.kind[survey.kind]],
    [c.audience, audienceLabel(survey.teamIds)],
    [c.period, listPeriod(survey.opensOn, survey.closesOn)],
    [own.questions, String(survey.questions.length)],
  ]
  return (
    <PhoneGroup id="clm-about" title={own.about}>
      <dl className="phn-facts clm-facts">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </PhoneGroup>
  )
}

function ResultBones() {
  return (
    <div className="phn-bones" aria-hidden="true">
      <div className="phn-group-title">
        <Bone width="148px" height={16} />
      </div>
      <ul className="phn-numbers">
        {['40%', '36%', '44%'].map((width) => (
          <li key={width}>
            <Bone width={width} height={20} />
            <Bone width="62%" height={11} />
          </li>
        ))}
      </ul>
      <div className="phn-group-title">
        <Bone width="92px" height={16} />
      </div>
      {['86%', '72%', '80%'].map((width) => (
        <div key={width} className="phn-row">
          <span className="phn-row-text">
            <Bone width={width} height={15} />
            <Bone width="100%" height={10} />
          </span>
        </div>
      ))}
    </div>
  )
}

function Locked() {
  return <PhoneEmpty icon={LockSimpleIcon} {...results.forbidden} />
}

function Survey({ survey }: { survey: SurveyDetail }) {
  const session = useSession()
  const scope = useViewScope()
  const load = useCallback(
    (signal: AbortSignal) => loadResults(survey.id, session, scope)(signal),
    [survey.id, session, scope],
  )
  const resource = useResource(load)
  const data = resource.status === 'ready' ? resource.data : null
  return (
    <>
      <Situation survey={survey} />
      {resource.status === 'loading' ? (
        <PhoneLoading label={results.loading}>
          <ResultBones />
        </PhoneLoading>
      ) : null}
      {resource.status === 'error' ? (
        isForbidden(resource.error) ? (
          <Locked />
        ) : (
          <PhoneTrouble {...climateMessages.failure} onRetry={() => resource.retry?.()} />
        )
      ) : null}
      {data ? <PhoneSurveyResults data={data} /> : null}
      {resource.status === 'loading' ? null : (
        <>
          <PhonePlan survey={survey} data={data} />
          <About survey={survey} />
        </>
      )}
    </>
  )
}

function SurveyBones() {
  return (
    <PhoneLoading label={words.loading}>
      <div className="phn-bones" aria-hidden="true">
        <div className="phn-intro">
          <Bone width="152px" height={13} />
          <Bone width="204px" height={20} />
          <Bone width="100%" height={6} />
          <Bone width="82%" height={12} />
        </div>
      </div>
      <ResultBones />
    </PhoneLoading>
  )
}

export function PhoneClimateSurveyPage() {
  const { surveyId = '' } = useParams()
  const session = useSession()
  const scope = useViewScope()
  const load = useCallback(
    (signal: AbortSignal) => loadSurvey(surveyId, session, scope)(signal),
    [surveyId, session, scope],
  )
  const resource = useResource(load)
  const page = (title: string, children: ReactNode) => (
    <>
      <PageHeader title={title} />
      {children}
    </>
  )
  if (resource.status === 'loading') return page(list.leaderTitle, <SurveyBones />)
  if (resource.status === 'ready') return page(resource.data.name, <Survey survey={resource.data} />)
  if (isForbidden(resource.error)) return page(list.leaderTitle, <Locked />)
  if (isMissing(resource))
    return page(
      list.leaderTitle,
      <PhoneEmpty
        icon={ChartBarIcon}
        title={own.missing.title}
        text={own.missing.text}
        action={<ButtonLink to={teamClimatePath}>{own.missing.back}</ButtonLink>}
      />,
    )
  return page(
    list.leaderTitle,
    <PhoneTrouble {...climateMessages.failure} onRetry={() => resource.retry?.()} />,
  )
}

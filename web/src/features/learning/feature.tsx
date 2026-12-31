import { Navigate } from 'react-router'
import { useResource } from '../../api/use-resource.js'
import type { Feature, RouteHandle } from '../../app/feature.js'
import { usePhone } from '../../phone/use-phone.js'
import { loadMine } from './api.js'
import { AssistantPage } from './assistant-page.js'
import { BuildPage } from './build-page.js'
import { CertificatePage } from './certificate-page.js'
import { ContentPage } from './content-page.js'
import { EmailBoardPage } from './email-board-page.js'
import { LessonPage } from './lesson-page.js'
import { MyTracksPage, trackRoute } from './my-tracks-page.js'
import { PhoneAssistantPage } from './phone-assistant.js'
import { PhoneCertificatePage } from './phone-certificate.js'
import { PhoneLessonPage } from './phone-lesson.js'
import { PhoneTracksPage } from './phone-tracks.js'
import { PhoneTrainingPage } from './phone-training.js'
import { PhoneViewsPage } from './phone-views.js'
import { PreviewLessonPage, PreviewPage } from './preview-page.js'
import { SecurityQuestionsPage } from './security-questions-page.js'
import { SurveyPage } from './survey-page.js'
import { tracksToday } from './today.js'
import { TrackEditorPage } from './track-editor-page.js'
import { canManageTracks, TrackPage, TracksPage } from './tracks-page.js'
import { TrainingPage, teamRoute } from './training-page.js'
import { PersonViewsPage } from './views-page.js'
import './learning.css'

function useWaitingTracksBadge(): number | undefined {
  const resource = useResource(loadMine)
  return resource.status === 'ready' ? resource.data.waiting : undefined
}

const OwnTracks = () => (usePhone() ? <PhoneTracksPage /> : <MyTracksPage />)
const OwnLesson = () => (usePhone() ? <PhoneLessonPage /> : <LessonPage />)
const OwnAssistant = () => (usePhone() ? <PhoneAssistantPage /> : <AssistantPage />)
const OwnTime = () => (usePhone() ? <PhoneViewsPage /> : <PersonViewsPage own />)
const OwnCertificate = () => (usePhone() ? <PhoneCertificatePage /> : <CertificatePage />)
const OwnTeam = () => (usePhone() ? <PhoneTrainingPage /> : <TrainingPage scope="team" />)
const OwnTeamCertificate = () => (usePhone() ? <PhoneCertificatePage /> : <CertificatePage scope="team" />)

const inTrack: RouteHandle = { parentOf: ({ trackId = '' }) => trackRoute(trackId) }
const inTeam: RouteHandle = { parentOf: ({ trackId = '' }) => teamRoute(trackId) }

export const feature: Feature = {
  id: 'learning',
  routes: [
    { path: 'tracks', element: <TracksPage /> },
    { path: 'tracks/new', element: <TrackEditorPage /> },
    { path: 'tracks/:trackId', element: <TrackPage /> },
    { path: 'tracks/:trackId/edit', element: <TrackEditorPage /> },
    { path: 'tracks/:trackId/build', element: <BuildPage /> },
    { path: 'tracks/:trackId/preview', element: <PreviewPage /> },
    { path: 'tracks/:trackId/preview/lessons/:lessonId', element: <PreviewLessonPage /> },
    { path: 'tracks/:trackId/surveys/:lessonId', element: <SurveyPage /> },
    { path: 'tracks/:trackId/questions', element: <SecurityQuestionsPage /> },
    { path: 'tracks/:trackId/emails', element: <EmailBoardPage /> },
    { path: 'tracks/:trackId/baits', element: <Navigate to="../emails" relative="path" replace /> },
    { path: 'tracks/:trackId/content', element: <ContentPage /> },
    { path: 'tracks/:trackId/people', element: <TrainingPage /> },
    { path: 'tracks/:trackId/people/:personId', element: <PersonViewsPage /> },
    { path: 'tracks/:trackId/people/:personId/certificate', element: <CertificatePage /> },
    { path: 'me/tracks/:trackId/team', element: <OwnTeam /> },
    {
      path: 'me/tracks/:trackId/team/:personId/certificate',
      element: <OwnTeamCertificate />,
      handle: inTeam,
    },
    { path: 'me/tracks', element: <OwnTracks /> },
    {
      path: 'me/tracks/:trackId/lessons/:lessonId',
      element: <OwnLesson />,
      handle: { ...inTrack, closes: true } satisfies RouteHandle,
    },
    { path: 'me/tracks/:trackId/assistant', element: <OwnAssistant />, handle: inTrack },
    { path: 'me/tracks/:trackId/time', element: <OwnTime />, handle: inTrack },
    { path: 'me/tracks/:trackId/certificate', element: <OwnCertificate />, handle: inTrack },
  ],
  today: [tracksToday],
  nav: [
    { slot: 'tracks', to: '/tracks', visible: canManageTracks },
    { slot: 'my_tracks', to: '/me/tracks', useBadge: useWaitingTracksBadge, opens: 'track' },
  ],
}

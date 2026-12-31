import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { exampleOrg, examplePeopleIds } from '../../../../src/org/fixtures.js'
import { buildOfficeMap, type MapFloor, type OfficeMap, type Room } from '../../../../src/org/office.js'
import {
  exampleAssignments,
  exampleDeskId,
  exampleFloors,
  exampleRoomId,
} from '../../../../src/org/office-fixtures.js'
import type { RoomBooking, RoomHolder, RoomSlot } from '../../../../src/org/room-booking.js'
import { features } from '../../app/features.js'
import { renderSignedIn } from '../../app/test-render.js'
import { fixtureSession } from '../../session/fixture-session.js'
import type { DeskPicking } from './floor-plan.js'
import { findDeskPlace, type OfficeViewer } from './my-desk.js'
import { DayColumnView, dayName, PhoneBookingForm } from './phone-booking-page.js'
import { BookingSheet, OwnBookings, ReleaseQuestion } from './phone-bookings.js'
import { DeskSheet } from './phone-desk-sheet.js'
import { FloorRooms, FreeDesks, Legend, PhoneOfficeScreen, targetOf } from './phone-office.js'
import { SearchResults } from './phone-office-search.js'
import { PhonePlan } from './phone-plan.js'
import { RoomSheet, roomTitle } from './phone-room-sheet.js'
import { roomStates } from './room-agenda.js'
import type { Rooms } from './use-rooms.js'

vi.mock('../../phone/use-phone.js', () => ({ usePhone: () => true }))

const map = buildOfficeMap({
  floors: exampleFloors,
  assignments: exampleAssignments,
  people: exampleOrg.people,
  teams: exampleOrg.teams,
  today: '2026-12-15',
})
const floor = map.floors[1] as MapFloor
const [favo, alveolo, nectar] = floor.rooms as [Room, Room, Room]
const zone = 'America/Sao_Paulo'
const personId = (key: string) => examplePeopleIds[key] as string
const viewer: OfficeViewer = {
  person: { id: personId('marta'), name: 'Marta Quintela', teamName: null },
  present: true,
}
const early: OfficeViewer = { ...viewer, present: false }
const homeless: OfficeViewer = { ...viewer, person: { ...viewer.person, id: personId('murilo') } }

const now = new Date('2026-12-15T10:00:00-03:00')
const slot = (from: string, to: string): RoomSlot => ({
  startsAt: new Date(`2026-12-15T${from}:00-03:00`).toISOString(),
  endsAt: new Date(`2026-12-15T${to}:00-03:00`).toISOString(),
})
const running = slot('09:30', '10:30')
const later = slot('14:00', '15:00')
const mine = (at: RoomSlot, patch: Partial<RoomBooking> = {}): RoomBooking => ({
  ...at,
  id: 'abc',
  roomId: favo.id,
  roomName: favo.name,
  title: 'Planejamento',
  answer: 'accepted',
  url: null,
  ...patch,
})
const nina: RoomHolder['person'] = { id: personId('nina'), name: 'Nina Duarte' }

type Agenda = { room?: Room; busy: RoomSlot[] | null; holders?: RoomHolder[] }

function roomsWith(list: Agenda[], extra: Partial<Rooms> = {}): Rooms {
  const agendas = {
    date: '2026-12-15',
    timeZone: zone,
    rooms: list.map(({ room = favo, busy, holders = [] }) => ({
      roomId: room.id,
      busy,
      holders,
      calendarUrl: 'https://calendar.example.com/room',
    })),
  }
  const failed = async () => ({ status: 'failed' as const })
  return {
    status: 'ready',
    agendas,
    states: roomStates(agendas, now),
    mine: [],
    now,
    busy: false,
    notice: null,
    loadDay: async () => agendas,
    book: failed,
    change: failed,
    extend: () => undefined,
    release: async () => false,
    announce: () => undefined,
    retry: () => undefined,
    dismiss: () => undefined,
    ...extra,
  }
}
const without: Partial<Rooms> = { agendas: null, states: new Map() }

const nothing = () => undefined
const show = (node: ReactNode, path = '/me/office') =>
  renderToStaticMarkup(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>)
const read = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('the plan on the phone', () => {
  const plan = (rooms: Rooms, picking: Partial<DeskPicking> = {}) =>
    show(
      <PhonePlan
        floor={floor}
        selection={null}
        picking={{ viewerId: viewer.person.id, onPick: nothing, rooms: rooms.states, ...picking }}
        timeZone={zone}
      />,
    )

  it('names every room with its state, in letters and to a screen reader', () => {
    const html = plan(
      roomsWith([{ busy: [running] }, { room: nectar, busy: [] }, { room: alveolo, busy: null }]),
    )
    expect(html).toContain('aria-label="Sala Favo, 7 lugares, ocupada até 10:30"')
    expect(html).toMatch(/class="fp-room is-busy"[^>]*><b>Favo<\/b><span>até 10:30<\/span>/)
    expect(html).toContain('<b>Néctar</b><span>livre</span>')
    expect(html).toContain('<b>Alvéolo</b><span>sem resposta</span>')
  })

  it('says nothing about a room when the agendas did not load', () => {
    expect(plan(roomsWith([], without))).toMatch(/<b>Favo<\/b><\/button>/)
  })

  it('marks the desk of the person among the others', () => {
    const html = plan(roomsWith([]))
    expect(html).toContain('aria-label="Você está na mesa 25. Abrir a sua mesa"')
    expect(html.match(/class="fp-desk is-mine"/g)).toHaveLength(1)
    expect(html.match(/class="fp-desk is-taken"/g)).toHaveLength(16)
    expect(html).toContain('class="fp-desk is-reserved"')
    expect(plan(roomsWith([]), { viewerId: homeless.person.id })).not.toContain('fp-you')
  })

  it('sums the floor up for a screen reader', () => {
    expect(plan(roomsWith([]))).toContain('Planta do 4º andar. 4 salas e 17 de 48 mesas ocupadas')
  })
})

describe('the sheet of a room', () => {
  const sheet = (rooms: Rooms, room = favo, who = viewer) =>
    show(
      <RoomSheet
        floor={floor}
        room={room}
        rooms={rooms}
        viewerId={who.person.id}
        present={who.present}
        onRelease={nothing}
        onDone={nothing}
      />,
    )

  it('offers a free room for what fits before the next booking', () => {
    const html = sheet(roomsWith([{ busy: [slot('11:35', '12:00')] }]))
    expect(read(html)).toContain('livre até 11:35')
    expect(read(html)).toContain(
      '15 min até 10:15 30 min até 10:30 1 hora até 11:00 Até 11:35 a próxima reserva',
    )
    expect(html).toContain(`href="/me/office/rooms/${favo.id}/new"`)
    expect(html).toContain('href="https://calendar.example.com/room" target="_blank" rel="noreferrer"')
  })

  it('says who is in a busy room and who comes next, and offers no use now', () => {
    const holders = [
      { ...later, person: viewer.person },
      { ...running, person: nina },
    ]
    const html = sheet(roomsWith([{ busy: [running, later], holders }]))
    expect(read(html)).toContain('ocupada até 10:30')
    expect(read(html)).toMatch(/Nina Duarte agora, até 10:30 .*Você das 14:00 às 15:00/)
    expect(html).toContain(`href="/people/${nina.id}"`)
    expect(html).not.toContain(`href="/people/${viewer.person.id}"`)
    expect(html).not.toContain('Usar agora')
  })

  it('lets the person in the room stay longer or leave', () => {
    const own = mine(running)
    const stay = sheet(roomsWith([{ busy: [running] }], { mine: [own] }))
    expect(read(stay)).toContain('sua reserva, até 10:30')
    expect(stay).toContain('>Mais 15 min<')
    expect(stay).toContain('>Liberar sala<')
    expect(stay).not.toContain('Convidar')
    const next = slot('10:30', '11:00')
    const leave = sheet(roomsWith([{ busy: [running, next] }], { mine: [own] }))
    expect(leave).not.toContain('Mais 15 min')
    const invite = sheet(
      roomsWith([{ busy: [running] }], { mine: [{ ...own, url: 'https://calendar.example.com/event' }] }),
    )
    expect(invite).toContain('href="https://calendar.example.com/event"')
  })

  it('says why a room cannot be booked here', () => {
    expect(sheet(roomsWith([{ busy: [] }]), alveolo)).toContain(
      'Esta sala ainda não aceita reserva por aqui.',
    )
    expect(sheet(roomsWith([], { ...without, status: 'loading' }))).toContain('Vendo a agenda da sala…')
    expect(sheet(roomsWith([], { ...without, status: 'off' }), favo, early)).not.toContain('Tentar de novo')
    const failed = sheet(roomsWith([], { ...without, status: 'failed' }))
    expect(failed).toContain('Não conseguimos ver a agenda desta sala agora.')
    expect(failed).toContain('Tentar de novo')
  })

  it('has one name, with or without the word in the plan', () => {
    expect([roomTitle('Favo'), roomTitle('Sala Favo')]).toEqual(['Sala Favo', 'Sala Favo'])
  })
})

describe('the sheet of a desk', () => {
  const sheet = (number: number, who = viewer, data: OfficeMap = map) => {
    const place = findDeskPlace(data, exampleDeskId(4, number))
    if (!place) throw new Error(`no desk ${number}`)
    return show(
      <DeskSheet
        place={place}
        viewer={who}
        desk={{ map: data, pending: null, notice: null, choose: nothing, dismiss: nothing }}
        onShow={nothing}
        onDone={nothing}
      />,
    )
  }

  it('offers a free desk and says which one the person leaves', () => {
    expect(read(sheet(5))).toContain('Livre, em Novos Negócios, no 4º andar. Você sai da mesa 25.')
    expect(sheet(5)).toContain('>Sentar aqui<')
    expect(read(sheet(5, homeless))).not.toContain('Você sai da mesa')
  })

  it('offers no desk before the first day', () => {
    expect(read(sheet(5, early))).toContain('Você escolhe a sua mesa a partir do seu primeiro dia.')
    expect(sheet(5, early)).not.toContain('Sentar aqui')
  })

  it('leads to who sits there, without a way to take the desk', () => {
    const html = sheet(26)
    expect(read(html)).toContain('Joana Prates')
    expect(html).toContain(`href="/people/${personId('joana')}"`)
    expect(html).toContain('Só o time de Gente muda a mesa de outra pessoa.')
    expect(html).not.toContain('Sentar aqui')
  })

  it('lets the person leave their own desk, and explains one that is kept', () => {
    expect(read(sheet(25))).toContain('Esta é a sua mesa, em Gente e DP, no 4º andar.')
    expect(sheet(25)).toContain('>Sair desta mesa<')
    expect(read(sheet(30))).toContain('Reservada: Visitantes, em Gente e DP, no 4º andar.')
    expect(read(sheet(18))).toContain('Guardada para quem está chegando, em Dados, no 4º andar.')
    expect(sheet(30)).not.toContain('Sentar aqui')
  })
})

describe('the bookings of the person', () => {
  const list = (bookings: RoomBooking[], agendas: Agenda[] = [{ busy: [running] }]) =>
    show(<OwnBookings rooms={roomsWith(agendas, { mine: bookings })} onOpen={nothing} onRelease={nothing} />)

  it('puts the actions of the room in use in sight, and the others one touch away', () => {
    const html = list([mine(running), mine(later, { id: 'later' })])
    expect(read(html)).toContain('Suas reservas 2')
    expect(read(html)).toContain('Favo Agora, até 10:30')
    expect(html).toContain('>Mais 15 min<')
    expect(html).toContain('>Liberar sala<')
    expect(html).toContain(
      'aria-label="Ver o que dá para fazer com a reserva da sala Favo, hoje, das 14:00 às 15:00"',
    )
  })

  it('says when the room did not confirm or refused', () => {
    expect(list([mine(later, { answer: 'pending' })])).toContain('Esperando a sala confirmar')
    expect(list([mine(later, { answer: 'declined' })])).toContain(
      'A sala recusou este horário. Escolha outro.',
    )
  })

  it('says how to book when there is none', () => {
    expect(list([])).toContain('Nenhuma reserva sua por enquanto. Escolha uma sala para reservar.')
  })

  it('opens on what can be done, with the subject only when it has one', () => {
    const sheet = (booking: RoomBooking) =>
      show(
        <BookingSheet
          booking={booking}
          rooms={roomsWith([{ busy: [] }])}
          onShow={nothing}
          onRelease={nothing}
        />,
      )
    const html = sheet(mine(later, { url: 'https://calendar.example.com/event' }))
    expect(read(html)).toContain('Planejamento Hoje, das 14:00 às 15:00 Mudar Convidar')
    expect(read(html)).toContain('Mostrar na planta Cancelar')
    expect(sheet(mine(later, { title: 'Reunião' }))).not.toContain('pho-subject')
    expect(sheet(mine(running))).toContain('Liberar sala')
  })

  it('asks before it cancels a booking or frees the room', () => {
    const ask = (booking: RoomBooking) =>
      read(
        show(<ReleaseQuestion booking={booking} rooms={roomsWith([])} onKeep={nothing} onDone={nothing} />),
      )
    expect(ask(mine(later))).toContain('Quem foi convidado recebe um aviso. Cancelar reserva Manter')
    expect(ask(mine(running))).toContain('a sala fica livre. Liberar sala Continuar usando')
  })
})

describe('the rooms and the desks of the floor', () => {
  const agendas = [
    { busy: [running], holders: [{ ...running, person: nina }] },
    { room: nectar, busy: [] },
  ]

  it('puts the rooms that can be used now first, and offers them', () => {
    const list = (present: boolean) =>
      read(show(<FloorRooms floor={floor} rooms={roomsWith(agendas)} present={present} onOpen={nothing} />))
    expect(list(true)).toMatch(
      /Salas deste andar 4 Alvéolo 4 lugares Néctar livre o resto do dia, 5 lugares Usar agora Jardim .* Favo ocupada até 10:30, Nina Duarte/,
    )
    expect(list(false)).not.toContain('Usar agora')
  })

  it('says which room is with the person', () => {
    const rooms = roomsWith([{ busy: [running] }], { mine: [mine(running)] })
    const html = show(<FloorRooms floor={floor} rooms={rooms} present onOpen={nothing} />)
    expect(read(html)).toContain('Favo sua reserva, até 10:30 com você')
  })

  it('lists the free desks by team, each with a name of its own', () => {
    const html = show(<FreeDesks floor={floor} onOpen={nothing} />)
    expect(read(html)).toContain('Mesas livres neste andar 29')
    expect(html).toContain(
      '<legend>Novos Negócios</legend><button type="button" aria-label="Mesa 5, livre, Novos Negócios">5</button>',
    )
    expect(show(<FreeDesks floor={{ ...floor, islands: [] }} onOpen={nothing} />)).toBe('')
  })

  it('explains only the colors that are on the floor', () => {
    const legend = (drawn: MapFloor, who = viewer, note?: string) =>
      read(show(<Legend floor={drawn} viewerId={who.person.id} note={note} />))
    expect(legend(floor)).toContain('livre ocupada reservada sua mesa 17 de 48 ocupadas')
    expect(legend(floor, homeless)).not.toContain('sua mesa')
    expect(legend(floor, viewer, 'arraste para girar')).toContain('arraste para girar')
    expect(show(<Legend floor={{ ...floor, islands: [] }} viewerId="x" note={undefined} />)).toBe('')
  })
})

describe('the screen', () => {
  const screen = (path = '/me/office', who = viewer, rooms = roomsWith([{ busy: [] }]), data = map) =>
    show(
      <PhoneOfficeScreen
        map={data}
        viewer={who}
        desk={{ map: data, pending: null, notice: null, choose: nothing, dismiss: nothing }}
        rooms={rooms}
        memory={{
          personId: who.person.id,
          at: 0,
          map: null,
          rooms: { data: null, moves: [] },
          floorId: null,
        }}
      />,
      path,
    )

  it('opens on the floor of the person, or on the floor of what the address asks for', () => {
    expect(screen()).toContain('Planta do 4º andar')
    expect(screen('/me/office', homeless)).toContain('Planta do 3º andar')
    const apiario = `/me/office?room=${exampleRoomId(3, 1)}`
    expect(screen(apiario)).toContain('Planta do 3º andar')
    expect(screen(apiario)).toMatch(/class="fp-room[^"]*is-picked"[^>]*aria-label="Sala Apiário/)
    expect(screen('/me/office?room=gone')).toContain('Planta do 4º andar')
  })

  it('follows a booking to its room and a desk to its place', () => {
    const bookings = [mine(later, { id: 'later', roomId: nectar.id })]
    expect(targetOf(map, { kind: 'booking', id: 'later' }, bookings)?.selection.id).toBe(nectar.id)
    expect(targetOf(map, { kind: 'booking', id: 'gone' }, bookings)).toBeNull()
    expect(targetOf(map, { kind: 'desk', id: exampleDeskId(3, 1) }, [])?.floorId).toBe(map.floors[0]?.id)
  })

  it('keeps the plan and the rooms when the agendas fail, with a way to try again', () => {
    const html = screen('/me/office', viewer, roomsWith([], { ...without, status: 'failed' }))
    expect(html).toContain('A agenda das salas não abriu.')
    expect(html).toContain('Planta do 4º andar')
    expect(read(html)).toContain('Favo 7 lugares')
    expect(html).not.toContain('Nenhuma reserva sua')
  })

  it('tells a person without a desk how to pick one', () => {
    expect(read(screen('/me/office', homeless))).toContain(
      'Você ainda não tem mesa. Escolha uma mesa livre na planta e toque em Sentar aqui.',
    )
    expect(screen()).not.toContain('Você ainda não tem mesa')
  })

  it('says so when there is no floor yet', () => {
    expect(screen('/me/office', viewer, roomsWith([]), { floors: [], seated: 0, headcount: 0 })).toContain(
      'Nenhum andar cadastrado ainda',
    )
  })
})

describe('booking and changing on the phone', () => {
  const form = (rooms: Rooms, booking?: RoomBooking) =>
    show(<PhoneBookingForm roomId={favo.id} booking={booking} rooms={rooms} onDone={nothing} />)

  it('suggests the next free time and the days ahead', () => {
    const html = form(roomsWith([{ busy: [running] }]))
    expect(read(html)).toMatch(/Hoje Amanhã Qui, 17 Sex, 18 Outro dia/)
    expect(html).toMatch(/aria-pressed="true"[^>]*>Hoje</)
    expect(read(html)).toContain('10:30')
    expect(read(html)).toContain('11:00')
    expect(html).toContain('>Reservar<')
  })

  it('opens a change on what was booked', () => {
    const html = form(roomsWith([{ busy: [later] }]), mine(later))
    expect(html).toContain('value="Planejamento"')
    expect(read(html)).toContain('14:00')
    expect(html).toContain('>Salvar<')
  })

  it('names the days by how far they are', () => {
    const days = ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']
    expect([...days, '2027-01-04'].map((day) => dayName(day, days))).toEqual([
      'Hoje',
      'Amanhã',
      'Qui, 17',
      'Sex, 18',
      'Seg, 4/01',
    ])
  })

  it('shows the chosen time in the day, and marks it when it runs into another booking', () => {
    const column = (chosen: RoomSlot, conflict = false) =>
      show(
        <DayColumnView
          busy={[running]}
          chosen={chosen}
          conflict={conflict}
          date="2026-12-15"
          timeZone={zone}
        />,
      )
    expect(column(later)).toContain('Sua reserva, das 14:00 às 15:00')
    expect(column(later)).toContain('>Ocupada<')
    expect(column(slot('14:00', '14:30'))).toContain('>Sua reserva<')
    expect(column(slot('10:00', '11:00'), true)).toContain('is-conflict')
    expect(column(slot('10:00', '11:00'), true)).not.toContain('Sua reserva')
  })
})

describe('finding someone or a room on the phone', () => {
  const find = (query: string) =>
    show(<SearchResults map={map} states={roomsWith([{ busy: [running] }]).states} query={query} />)

  it('leads to the desk of a person and to the sheet of a room', () => {
    expect(find('joana')).toContain(`href="/me/office?desk=${exampleDeskId(4, 26)}"`)
    expect(read(find('joana'))).toContain('Joana Prates')
    expect(find('favo')).toContain(`href="/me/office?room=${favo.id}"`)
    expect(read(find('favo'))).toContain('Favo ocupada até 10:30, 4º andar')
  })

  it('starts empty and says when it found nothing', () => {
    expect(find('  ')).toBe('')
    expect(read(find('zzz'))).toContain('Nada com “zzz”')
  })
})

describe('the addresses of the office on the phone', () => {
  const open = (path: string) => renderSignedIn(path, fixtureSession, features)

  it('has the search beside the title, and no other page has it', () => {
    expect(open('/me/office')).toContain(
      '<a class="phn-find" aria-label="Achar alguém ou uma sala" href="/me/office/search"',
    )
    expect(open('/me/time-off')).not.toContain('phn-find')
  })

  it('closes what is a task and goes back from what is a page', () => {
    const booking = open(`/me/office/rooms/${favo.id}/new`)
    expect(booking).toContain('class="phn-glass" aria-label="Fechar"')
    expect(open('/me/office/bookings/abc/edit')).toContain('class="phn-glass" aria-label="Fechar"')
    expect(open('/me/office/search')).toContain('class="phn-glass" aria-label="Voltar"')
    expect(booking).not.toContain('aria-label="Menu principal"')
  })
})

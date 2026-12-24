// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminService } from '../admin/service'
import App from '../App'
import type { Group, GroupsService } from '../groups/service'
import { localData } from '../engine/localData'
import type { AuthService, Profile, Role } from './service'

const profile = (role: Role): Profile => ({ id: '1', email: 'ana@ejemplo.com', fullName: 'Ana', role })

const fakeGroups = (over: Partial<GroupsService> = {}): GroupsService => ({
  extensions: vi.fn(async () => [{ id: 'cangrejos', name: 'Cangrejos' }]),
  myAccess: vi.fn(async () => []),
  redeem: vi.fn(async () => {}),
  myGroups: vi.fn(async () => []),
  setMember: vi.fn(async () => {}),
  resetMembers: vi.fn(async () => {}),
  regenerateCode: vi.fn(async () => {}),
  createGroup: vi.fn(async () => 'ABC123'),
  updateGroup: vi.fn(async () => {}),
  renewGroup: vi.fn(async () => {}),
  ...over,
})

const fakeAdmin = (over: Partial<AdminService> = {}): AdminService => ({
  accounts: vi.fn(async () => []),
  setRole: vi.fn(async () => {}),
  grant: vi.fn(async () => {}),
  revokeGrant: vi.fn(async () => {}),
  content: vi.fn(async () => localData),
  publish: vi.fn(async () => 2),
  versions: vi.fn(async () => []),
  restore: vi.fn(async () => 3),
  log: vi.fn(async () => []),
  ...over,
})

const fakeAuth = (over: Partial<AuthService> = {}): AuthService => ({
  currentProfile: vi.fn(async () => null),
  signIn: vi.fn(async () => profile('usuario')),
  signUp: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
  resendConfirmation: vi.fn(async () => {}),
  sendPasswordReset: vi.fn(async () => {}),
  updatePassword: vi.fn(async () => {}),
  touchSession: vi.fn(async () => true),
  loadContent: vi.fn(async () => localData),
  groups: fakeGroups(),
  admin: fakeAdmin(),
  ...over,
})

const open = (path: string, auth: AuthService) => {
  window.history.pushState({}, '', path)
  render(<App auth={auth} />)
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('cuentas', () => {
  it('sin sesión, el identificador manda a iniciar sesión y después regresa', async () => {
    const user = userEvent.setup()
    const auth = fakeAuth()
    open('/identificar', auth)
    await user.type(await screen.findByLabelText('Correo'), 'ana@ejemplo.com')
    await user.type(screen.getByLabelText('Contraseña'), 'secreta123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('Identifica tu cangrejo')).toBeTruthy()
    expect(auth.signIn).toHaveBeenCalledWith('ana@ejemplo.com', 'secreta123')
  })

  it('sin licencia no se muestra la clave', async () => {
    open('/identificar', fakeAuth({ currentProfile: async () => profile('usuario'), loadContent: async () => null }))
    expect(await screen.findByText(/no tiene una licencia activa/)).toBeTruthy()
    expect(screen.queryByText('Identifica tu cangrejo')).toBeNull()
  })

  it('muestra el error al fallar el inicio de sesión', async () => {
    const user = userEvent.setup()
    open('/entrar', fakeAuth({ signIn: async () => Promise.reject(new Error('Correo o contraseña incorrectos.')) }))
    await user.type(await screen.findByLabelText('Correo'), 'ana@ejemplo.com')
    await user.type(screen.getByLabelText('Contraseña'), 'mala')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Correo o contraseña incorrectos.')
  })

  it('permite registrarse como profesor', async () => {
    const user = userEvent.setup()
    const auth = fakeAuth()
    open('/registro', auth)
    await user.click(screen.getByLabelText('Profesor o representante'))
    await user.type(screen.getByLabelText('Nombre'), 'Ana')
    await user.type(screen.getByLabelText('Correo'), 'ana@ejemplo.com')
    await user.type(screen.getByLabelText(/Contraseña/), 'secreta123')
    await user.click(screen.getByRole('button', { name: 'Registrarme' }))
    expect((await screen.findByRole('status')).textContent).toMatch(/confirmar tu cuenta/)
    expect(auth.signUp).toHaveBeenCalledWith({
      fullName: 'Ana',
      email: 'ana@ejemplo.com',
      password: 'secreta123',
      role: 'profesor',
    })
  })

  it('tras registrarse se puede volver a corregir los datos, que se conservan', async () => {
    const user = userEvent.setup()
    open('/registro', fakeAuth())
    await user.click(screen.getByLabelText('Profesor o representante'))
    await user.type(screen.getByLabelText('Nombre'), 'Ana')
    await user.type(screen.getByLabelText('Correo'), 'ana@ejemplo.com')
    await user.type(screen.getByLabelText(/Contraseña/), 'secreta123')
    await user.click(screen.getByRole('button', { name: 'Registrarme' }))
    // el reenvío queda en espera un minuto
    const resend = await screen.findByRole('button', { name: /Volver a enviar \(/ })
    expect((resend as HTMLButtonElement).disabled).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Volver y cambiar mis datos' }))
    expect((screen.getByLabelText('Correo') as HTMLInputElement).value).toBe('ana@ejemplo.com')
    expect((screen.getByLabelText('Nombre') as HTMLInputElement).value).toBe('Ana')
    expect((screen.getByLabelText('Profesor o representante') as HTMLInputElement).checked).toBe(true)
  })

  it.each([
    ['admin', 'Panel de administración'],
    ['profesor', 'Panel de profesor'],
    ['usuario', 'Mi cuenta'],
  ] as const)('el rol %s ve su propio panel', async (role, title) => {
    open('/cuenta', fakeAuth({ currentProfile: async () => profile(role) }))
    expect(await screen.findByRole('heading', { name: title })).toBeTruthy()
  })

  it('una sesión desplazada por una cuarta se cierra y lo avisa', async () => {
    const auth = fakeAuth({ currentProfile: async () => profile('usuario'), touchSession: async () => false })
    open('/identificar', auth)
    expect(await screen.findByText(/se abrió en otro dispositivo/)).toBeTruthy()
    await waitFor(() => expect(auth.signOut).toHaveBeenCalled())
  })
})

describe('grupos', () => {
  const group: Group = {
    id: 1,
    name: 'Biología',
    origin: 'externo',
    seats: 20,
    code: 'A1B2C3D4E5',
    expiresAt: new Date(Date.now() + 90 * 86_400_000).toISOString(),
    teacherEmail: 'ana@ejemplo.com',
    extensions: ['cangrejos'],
    members: [{ id: 'u2', name: 'Beto', email: 'beto@ejemplo.com', status: 'activo' }],
    accountLimit: 24,
    accountsUsed: 1,
    groupDiscount: 30,
    extraDiscount: 20,
    extraAccounts: 0,
    amount: 1400,
  }
  const openAccount = (role: Role, groups: GroupsService) =>
    open('/cuenta', fakeAuth({ currentProfile: async () => profile(role), groups }))

  it('el profesor ve su código y puede quitar a un alumno; no ve controles de administrador', async () => {
    const user = userEvent.setup()
    const groups = fakeGroups({ myGroups: async () => [group] })
    openAccount('profesor', groups)
    expect(await screen.findByText('A1B2C3D4E5')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Quitar' }))
    expect(groups.setMember).toHaveBeenCalledWith(1, 'u2', false)
    expect(screen.queryByRole('button', { name: 'Renovar 6 meses' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Crear grupo' })).toBeNull()
  })

  it('el administrador crea un grupo', async () => {
    const user = userEvent.setup()
    const groups = fakeGroups()
    openAccount('admin', groups)
    await user.type(await screen.findByLabelText('Nombre del grupo'), 'Prepa 3')
    await user.type(screen.getByLabelText(/Correo del profesor/), 'profe@ejemplo.com')
    await user.click(screen.getByLabelText('Cangrejos'))
    await user.click(screen.getByRole('button', { name: 'Crear grupo' }))
    expect(groups.createGroup).toHaveBeenCalledWith({
      name: 'Prepa 3',
      teacherEmail: 'profe@ejemplo.com',
      seats: 20,
      extensions: ['cangrejos'],
      kind: 'externo',
    })
  })

  it('al canjear un código con error se muestra el motivo', async () => {
    const user = userEvent.setup()
    openAccount('usuario', fakeGroups({ redeem: async () => Promise.reject(new Error('El código no existe.')) }))
    await user.type(await screen.findByLabelText('Código de grupo'), 'mal')
    await user.click(screen.getByRole('button', { name: 'Canjear código' }))
    expect((await screen.findByRole('alert')).textContent).toBe('El código no existe.')
  })
})

describe('administración', () => {
  const openAdmin = (admin: AdminService) =>
    open('/cuenta', fakeAuth({ currentProfile: async () => profile('admin'), admin }))
  const file = (content: unknown) => {
    const text = JSON.stringify(content)
    // jsdom no implementa File.text(); los navegadores sí.
    return Object.assign(new File([text], 'c.json', { type: 'application/json' }), { text: async () => text })
  }

  it('solo publica un archivo que pasa la revisión', async () => {
    const user = userEvent.setup()
    const admin = fakeAdmin()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    openAdmin(admin)
    const input = await screen.findByLabelText('Publicar archivo corregido')
    await screen.findByRole('option', { name: 'Cangrejos' })

    await user.upload(input, file({ keys: [], taxa: [] }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/clave inicial/)
    expect(admin.publish).not.toHaveBeenCalled()

    await user.upload(input, file(localData))
    expect(await screen.findByText('Versión 2 publicada.')).toBeTruthy()
    expect(admin.publish).toHaveBeenCalledWith('cangrejos', expect.objectContaining({ keys: expect.any(Array) }))
    vi.restoreAllMocks()
  })

  it('un profesor no ve las herramientas de administración', async () => {
    open('/cuenta', fakeAuth({ currentProfile: async () => profile('profesor') }))
    await screen.findByText('Mis licencias')
    expect(screen.queryByText('Cuentas y licencias')).toBeNull()
  })
})

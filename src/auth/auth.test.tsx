// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { localData } from '../engine/localData'
import type { AuthService, Profile, Role } from './service'

const profile = (role: Role): Profile => ({ id: '1', email: 'ana@ejemplo.com', fullName: 'Ana', role })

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

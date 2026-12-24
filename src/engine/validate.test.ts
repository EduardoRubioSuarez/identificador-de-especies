import { describe, expect, it } from 'vitest'
import { localData } from './localData'
import { validateDataset } from './validate'

const copy = () => structuredClone(localData)

describe('validación antes de publicar', () => {
  it('los datos actuales de cangrejos son válidos', () => {
    expect(validateDataset(localData)).toEqual([])
  })

  it('detecta un destino inexistente, un ciclo y un archivo equivocado', () => {
    const missing = copy()
    missing.keys[0].nodes[0].options[0].target = 'Nadiae'
    expect(validateDataset(missing).join()).toMatch(/Nadiae/)

    const cycle = copy()
    cycle.keys[0].nodes[1].options[0].target = '1'
    expect(validateDataset(cycle).join()).toMatch(/destino "1"/)

    expect(validateDataset({ hola: 1 })).toHaveLength(1)
    expect(validateDataset({ keys: [null], taxa: [] })).toHaveLength(1)
  })
})

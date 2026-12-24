import { ROOT_KEY, type Dataset } from './engine'

/** Problemas que impedirían publicar un contenido; lista vacía si se puede publicar. */
export function validateDataset(data: unknown): string[] {
  const { keys, taxa } = (data ?? {}) as Partial<Dataset>
  if (!Array.isArray(keys) || !Array.isArray(taxa)) return ['El archivo debe tener las listas "keys" y "taxa".']
  try {
    return check(keys, taxa)
  } catch {
    return ['El archivo no tiene el formato esperado.']
  }
}

function check(keys: Dataset['keys'], taxa: Dataset['taxa']): string[] {
  const errors: string[] = []
  const names = new Set<string>()
  for (const t of taxa) {
    if (names.has(t.scientificName)) errors.push(`Taxón repetido: ${t.scientificName}`)
    names.add(t.scientificName)
  }
  const keyIds = new Set(keys.map((k) => k.id))
  if (keyIds.size !== keys.length) errors.push('Hay claves con el mismo identificador.')
  if (!keyIds.has(ROOT_KEY)) errors.push(`Falta la clave inicial "${ROOT_KEY}".`)

  for (const t of taxa) {
    if (t.keyId && !keyIds.has(t.keyId)) errors.push(`${t.scientificName}: la clave ${t.keyId} no existe.`)
    for (const child of t.children) if (!names.has(child)) errors.push(`${t.scientificName}: falta el taxón ${child}.`)
    if (t.parent && !names.has(t.parent)) errors.push(`${t.scientificName}: falta el taxón ${t.parent}.`)
  }

  for (const k of keys) {
    const steps = new Set(k.nodes.map((n) => n.step))
    if (!steps.has(1)) errors.push(`Clave ${k.id}: falta el paso 1.`)
    const reached = new Set([1])
    for (const node of [...k.nodes].sort((a, b) => a.step - b.step)) {
      if (!reached.has(node.step)) errors.push(`Clave ${k.id}: no se llega al paso ${node.step}.`)
      if (node.options.length < 2) errors.push(`Clave ${k.id}, paso ${node.step}: faltan opciones.`)
      for (const o of node.options) {
        if (!o.label || !o.text) errors.push(`Clave ${k.id}, paso ${node.step}: opción sin etiqueta o texto.`)
        const next = /^\d+$/.test(o.target) ? Number(o.target) : null
        // Los pasos solo avanzan: así no puede haber ciclos.
        if (next !== null && steps.has(next) && next > node.step) reached.add(next)
        else if (next !== null || !names.has(o.target))
          errors.push(`Clave ${k.id}, ${o.label}: el destino "${o.target}" no es válido.`)
      }
    }
  }
  return errors
}

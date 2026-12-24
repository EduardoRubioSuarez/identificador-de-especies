/** Datos del repositorio, para las pruebas y el desarrollo sin Supabase. No entran en la versión publicada. */
import keys from '../../data/keys.json'
import taxa from '../../data/taxa.json'
import type { Dataset } from './engine'
import type { Key, Taxon } from './types'

export const localData: Dataset = { keys: keys as unknown as Key[], taxa: taxa as unknown as Taxon[] }

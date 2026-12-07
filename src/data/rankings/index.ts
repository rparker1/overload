import type { RankTable } from '../../domain/rank'

// Every JSON file here is an array of RankTable with a verified source (see docs/sources.md).
const files = import.meta.glob<RankTable[]>('./*.json', { eager: true, import: 'default' })
export const RANK_TABLES: RankTable[] = Object.values(files).flat()

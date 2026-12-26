export interface CollectionCoverToken {
  id: string
  label: string
  /** 低饱和暖色/自然色色值,用于色卡与轻量描边 */
  swatch: string
}

export const COLLECTION_COVERS: CollectionCoverToken[] = [
  { id: 'sand', label: '暖沙', swatch: '#CDBB9B' },
  { id: 'clay', label: '陶土', swatch: '#C7967C' },
  { id: 'olive', label: '橄榄', swatch: '#9CA788' },
  { id: 'stone', label: '石灰', swatch: '#B8B3A8' },
  { id: 'ash', label: '雾灰', swatch: '#AEB4B6' },
  { id: 'amber', label: '浅琥珀', swatch: '#CDAE78' },
]

export function getCollectionCover(token?: string): CollectionCoverToken {
  return (
    COLLECTION_COVERS.find((cover) => cover.id === token) ??
    COLLECTION_COVERS[0]
  )
}

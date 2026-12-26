import type { Theme, ThemeCssVar } from 'mind-elixir'

export const MIND_MAP_THEME_STORAGE_KEY = 'mindmap_preferred_theme'

export type MindMapThemeId =
  | 'warm-paper'
  | 'sage-moss'
  | 'desert-sand'
  | 'ink-minimal'
  | 'charcoal-night'

type MindMapCssVariables = Partial<ThemeCssVar> & Record<string, string>

export interface MindMapThemePreset {
  id: MindMapThemeId
  name: string
  previewColor: string
  canvasColor: string
  rootColor: string
  nodeColor: string
  nodeBorderColor: string
  branchBackground: string
  theme: Omit<Theme, 'cssVar'> & { cssVar: MindMapCssVariables }
}

const COMMON_LAYOUT = {
  '--node-gap-x': '18px',
  '--node-gap-y': '12px',
  '--main-gap-x': '30px',
  '--main-gap-y': '20px',
  '--root-radius': '999px',
  '--main-radius': '13px',
  '--topic-padding': '8px 14px',
  '--map-padding': '48px 72px',
} as const

function makeTheme(
  preset: Omit<MindMapThemePreset, 'theme'>,
  colors: {
    palette: string[]
    mainBackground: string
    mainColor: string
    selected: string
    accent: string
    panelBackground: string
    panelColor: string
    panelBorder: string
    line: string
    type: 'light' | 'dark'
    rootTextColor?: string
  }
): MindMapThemePreset {
  return {
    ...preset,
    theme: {
      name: preset.id,
      type: colors.type,
      palette: colors.palette,
      cssVar: {
        ...COMMON_LAYOUT,
        '--bgcolor': preset.canvasColor,
        '--root-bgcolor': preset.rootColor,
        '--root-color': colors.rootTextColor ?? '#FFFDF8',
        '--root-border-color': 'transparent',
        '--main-bgcolor': colors.mainBackground,
        '--main-bgcolor-transparent': `${colors.mainBackground}CC`,
        '--main-color': colors.mainColor,
        '--main-border': `1px solid ${preset.nodeBorderColor}`,
        '--color': preset.nodeColor,
        '--selected': colors.selected,
        '--accent-color': colors.accent,
        '--panel-bgcolor': colors.panelBackground,
        '--panel-color': colors.panelColor,
        '--panel-border-color': colors.panelBorder,
        '--pw-canvas': preset.canvasColor,
        '--pw-node-fg': preset.nodeColor,
        '--pw-node-border': preset.nodeBorderColor,
        '--pw-root-bg': preset.rootColor,
        '--pw-root-fg': colors.rootTextColor ?? '#FFFDF8',
        '--pw-branch-bg': colors.mainBackground,
        '--pw-branch-fg': colors.mainColor,
        '--pw-selected': colors.selected,
        '--pw-accent': colors.accent,
        '--pw-line': colors.line,
        '--pw-shadow':
          colors.type === 'dark'
            ? '0 4px 14px rgb(0 0 0 / 18%)'
            : '0 4px 14px rgb(73 64 48 / 8%)',
      },
    },
  }
}

export const MIND_MAP_THEMES: MindMapThemePreset[] = [
  makeTheme(
    {
      id: 'warm-paper',
      name: '晨光米白',
      previewColor: '#FAF9F6',
      canvasColor: '#FAF9F6',
      rootColor: '#2D3748',
      nodeColor: '#45443E',
      nodeBorderColor: '#E4DED2',
      branchBackground: '#F1EEE6',
    },
    {
      palette: [
        '#82917C',
        '#B28D68',
        '#789A91',
        '#BD8170',
        '#9E91A3',
        '#A79C6A',
      ],
      mainBackground: '#F1EEE6',
      mainColor: '#41423C',
      selected: '#A68C65',
      accent: '#819477',
      panelBackground: '#F6F3EC',
      panelColor: '#45443E',
      panelBorder: '#E4DED2',
      line: '#B9B2A5',
      type: 'light',
    }
  ),
  makeTheme(
    {
      id: 'sage-moss',
      name: '苔原森绿',
      previewColor: '#F4F7F4',
      canvasColor: '#F4F7F4',
      rootColor: '#1E3A2F',
      nodeColor: '#34443B',
      nodeBorderColor: '#D8E1D8',
      branchBackground: '#E9F0E9',
    },
    {
      palette: [
        '#829985',
        '#9D9870',
        '#789A99',
        '#B38C6B',
        '#85917B',
        '#A58D83',
      ],
      mainBackground: '#E9F0E9',
      mainColor: '#34443B',
      selected: '#758E78',
      accent: '#748C78',
      panelBackground: '#EFF4EF',
      panelColor: '#34443B',
      panelBorder: '#D8E1D8',
      line: '#AAB9AB',
      type: 'light',
    }
  ),
  makeTheme(
    {
      id: 'desert-sand',
      name: '暖砂陶土',
      previewColor: '#FBF7F2',
      canvasColor: '#FBF7F2',
      rootColor: '#4A2E2B',
      nodeColor: '#4E4039',
      nodeBorderColor: '#E7DCD1',
      branchBackground: '#F4EAE0',
    },
    {
      palette: [
        '#B97863',
        '#BA8A5E',
        '#B29A65',
        '#997D70',
        '#9C8D83',
        '#C08B7A',
      ],
      mainBackground: '#F4EAE0',
      mainColor: '#4E4039',
      selected: '#AE7C5E',
      accent: '#B17D63',
      panelBackground: '#F8F1EA',
      panelColor: '#4E4039',
      panelBorder: '#E7DCD1',
      line: '#C4B2A3',
      type: 'light',
    }
  ),
  makeTheme(
    {
      id: 'ink-minimal',
      name: '宣纸墨韵',
      previewColor: '#F7F7F5',
      canvasColor: '#F7F7F5',
      rootColor: '#18181B',
      nodeColor: '#343431',
      nodeBorderColor: '#DDDCD6',
      branchBackground: '#F0F0EC',
    },
    {
      palette: [
        '#8B8881',
        '#9C968B',
        '#858B88',
        '#A39588',
        '#929087',
        '#AAA49A',
      ],
      mainBackground: '#F0F0EC',
      mainColor: '#343431',
      selected: '#958D80',
      accent: '#928E84',
      panelBackground: '#F3F3EF',
      panelColor: '#343431',
      panelBorder: '#DDDCD6',
      line: '#C9C6BE',
      type: 'light',
    }
  ),
  makeTheme(
    {
      id: 'charcoal-night',
      name: '暗夜松烟',
      previewColor: '#191A19',
      canvasColor: '#191A19',
      rootColor: '#E9E3D5',
      nodeColor: '#E1DED5',
      nodeBorderColor: '#3A3C38',
      branchBackground: '#292B27',
    },
    {
      palette: [
        '#687A65',
        '#81745A',
        '#607873',
        '#82675C',
        '#716B78',
        '#817C58',
      ],
      mainBackground: '#2D302B',
      mainColor: '#E1DED5',
      selected: '#B59B72',
      accent: '#91A08C',
      panelBackground: '#242623',
      panelColor: '#E1DED5',
      panelBorder: '#3A3C38',
      line: '#62675E',
      type: 'dark',
      rootTextColor: '#3F403B',
    }
  ),
]

export const DEFAULT_THEME_CSS_VARIABLES: Record<string, string> = {
  '--pw-canvas': '#FAF9F6',
  '--pw-node-fg': '#41423C',
  '--pw-node-border': '#E7E2D8',
  '--pw-root-bg': '#2D3748',
  '--pw-root-fg': '#FFFDF8',
  '--pw-branch-bg': '#F1EEE6',
  '--pw-branch-fg': '#41423C',
  '--pw-selected': '#A68C65',
  '--pw-accent': '#819477',
  '--pw-line': '#B9B2A5',
  '--pw-shadow': '0 4px 14px rgb(73 64 48 / 8%)',
}

export function isMindMapThemeId(
  value: string | null | undefined
): value is MindMapThemeId {
  return MIND_MAP_THEMES.some((theme) => theme.id === value)
}

export function getMindMapTheme(id: MindMapThemeId): MindMapThemePreset {
  return MIND_MAP_THEMES.find((theme) => theme.id === id) ?? MIND_MAP_THEMES[0]
}

export function readPreferredMindMapTheme(): MindMapThemeId | null {
  try {
    const stored = window.localStorage.getItem(MIND_MAP_THEME_STORAGE_KEY)
    return isMindMapThemeId(stored) ? stored : null
  } catch {
    return null
  }
}

export function persistPreferredMindMapTheme(id: MindMapThemeId) {
  try {
    window.localStorage.setItem(MIND_MAP_THEME_STORAGE_KEY, id)
  } catch {
    // Theme changes still apply for the current session when storage is unavailable.
  }
}

export type { ThemeCssVar }

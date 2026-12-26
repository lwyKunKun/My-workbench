import { DevToolSheet } from './dev-tool-sheet'
import { KbToolSheet } from './kb-tool-sheet'
import { PromptToolSheet } from './prompt-tool-sheet'

/** 工作台三个轻量工具抽屉,由侧栏/快捷入口通过 workspace store 唤起 */
export function WorkspaceTools() {
  return (
    <>
      <KbToolSheet />
      <PromptToolSheet />
      <DevToolSheet />
    </>
  )
}

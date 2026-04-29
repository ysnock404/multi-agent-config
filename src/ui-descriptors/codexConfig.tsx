import { CodexConfig, emptyCodexConfig } from '@/ontology'
import { Field, ProseEditor } from '@/ui-primitives'
import type { UiDescriptor } from './types'

export const codexConfigDescriptor: UiDescriptor<CodexConfig> = {
  kind: 'codexConfig',
  newLabel: 'Codex Config',
  newPromptLabel: 'config.toml',
  newDefault: () => emptyCodexConfig(),
  listLabel: (v) => v.name,
  listSublabel: () => 'config.toml',
  headerTitle: (v) => v.name,
  Editor: ({ value, onChange }) => (
    <Field
      label="TOML"
      hint="Raw Codex config.toml. MCP servers and plugins also have structured views."
    >
      <ProseEditor
        value={value.body}
        onChange={(body) => onChange({ ...value, body })}
        minHeight="520px"
      />
    </Field>
  ),
}

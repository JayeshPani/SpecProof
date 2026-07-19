import { describe, expect, it } from 'vitest';

import {
  AgentWorkflowManager,
  DEFAULT_AGENT_MODELS,
  DEFAULT_PROMPT_VERSION,
  createAgentStageDefinitions,
  specialistStageOrder,
} from '../src/index.js';

describe('manager-controlled agent stages', () => {
  it('uses the locked models, one central prompt version and no delegated side effects', () => {
    const definitions = createAgentStageDefinitions();

    expect(Object.keys(definitions)).toEqual(specialistStageOrder);
    expect(definitions.intent_analysis.model).toBe(DEFAULT_AGENT_MODELS.reasoning);
    expect(definitions.repository_mapping.model).toBe(DEFAULT_AGENT_MODELS.mapping);
    for (const definition of Object.values(definitions)) {
      expect(definition.promptVersion).toBe(DEFAULT_PROMPT_VERSION);
      expect(definition.sideEffectCapabilities).toEqual([]);
      expect(definition.agent.name).toBe(definition.name);
      expect(definition.outputSchema).toBeDefined();
    }
  });

  it('keeps execution order in deterministic manager code', () => {
    const manager = new AgentWorkflowManager();

    expect(manager.current()).toBe('intent_analysis');
    expect(manager.complete('intent_analysis')).toBe('repository_mapping');
    expect(() => manager.complete('test_generation')).toThrow(/expected repository_mapping/i);
  });

  it('keeps model and prompt versions centrally configurable', () => {
    const definitions = createAgentStageDefinitions({
      reasoningModel: 'gpt-5.6-sol-snapshot',
      mappingModel: 'gpt-5.6-terra-snapshot',
      promptVersion: '2026-07-17.eval-2',
    });

    expect(definitions.intent_analysis.model).toBe('gpt-5.6-sol-snapshot');
    expect(definitions.repository_mapping.model).toBe('gpt-5.6-terra-snapshot');
    expect(definitions.report_narrative.promptVersion).toBe('2026-07-17.eval-2');
  });
});

export interface AiInputSanitizationResult {
  clean: string;
  modified: boolean;
  removedSignals: string[];
}

const DEFAULT_MAX_AI_INPUT_LENGTH = 15000;

const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const INVISIBLE_UNICODE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u00AD]/g;
const HIDDEN_BLOCKS_RE = /<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/gi;
const DELIMITER_TOKENS_RE = /<\|(?:im_start|im_end|system|assistant|user|endoftext)\|?>|\[\/?INST\]|<<\/?SYS>>/gi;
const OVERRIDE_DIRECTIVE_RE =
  /(?:ignore|disregard|forget|bypass|override)\s+(?:all\s+)?(?:previous|prior|above|system|safety)\s+(?:instructions|prompts|rules|constraints)|you\s+are\s+now\s+(?:in\s+)?(?:developer|unrestricted|jailbreak)\s+mode/gi;
const ROLE_PREFIX_LINE_RE = /^\s*(?:system|developer|assistant)\s*:\s*.*$/gim;

/**
 * Sanitizes external/untrusted job descriptions and textarea inputs before AI agent triage/drafting.
 * Strips control/invisible Unicode chars, hidden HTML/script blocks, LLM control delimiters,
 * and prompt-injection instruction override directives (OWASP LLM01 / ASI01).
 */
export function inspectAndSanitizeAiInput(
  raw: string,
  maxLength: number = DEFAULT_MAX_AI_INPUT_LENGTH
): AiInputSanitizationResult {
  if (!raw) {
    return { clean: '', modified: false, removedSignals: [] };
  }

  const removedSignals: string[] = [];
  let text = String(raw);

  if (text.length > maxLength) {
    text = text.slice(0, maxLength);
    removedSignals.push('max_length_truncated');
  }

  const applyRule = (pattern: RegExp, label: string, replacement = '') => {
    const next = text.replace(pattern, replacement);
    if (next !== text) {
      removedSignals.push(label);
      text = next;
    }
  };

  applyRule(CONTROL_CHARS_RE, 'control_chars');
  applyRule(INVISIBLE_UNICODE_RE, 'invisible_unicode');
  applyRule(HIDDEN_BLOCKS_RE, 'hidden_html_or_script');
  applyRule(DELIMITER_TOKENS_RE, 'llm_control_tokens');
  applyRule(OVERRIDE_DIRECTIVE_RE, 'instruction_override');
  applyRule(ROLE_PREFIX_LINE_RE, 'role_impersonation_line');

  const normalized = text
    .replace(/\r\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

  return {
    clean: normalized,
    modified: removedSignals.length > 0,
    removedSignals,
  };
}

export function sanitizeAiText(
  raw: string,
  maxLength: number = DEFAULT_MAX_AI_INPUT_LENGTH
): string {
  return inspectAndSanitizeAiInput(raw, maxLength).clean;
}

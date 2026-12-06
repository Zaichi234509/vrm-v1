import { describe, expect, it } from 'vitest';
import { detectRequestedGesture, generateInstantHuTaoReply } from '../hutaoPersona';
import { inferIntentFamily } from '../harness';

describe('dance topic versus request', () => {
  it.each([
    'The samba is a Brazilian dance style.',
    'I watched a documentary about dancing.',
    'I watched a dance documentary.',
    'I like traditional Filipino dances.',
    'My favorite dance is salsa.',
    'Samba has interesting footwork.',
    'What is samba?',
    'Can you explain the samba dance?',
    'Tell me about traditional dances.',
    'How does salsa dancing work?',
    'What makes samba different from other dances?',
    "Let's talk about dancing.",
    'Samba, Hu Tao!',
  ])('treats %s as a topic, not a performance', (text) => {
    expect(inferIntentFamily(text)).not.toBe('performance');
    expect(detectRequestedGesture(text)).toBeNull();
    const reply = generateInstantHuTaoReply(text);
    expect(reply.gesture).toBe('nod');
    expect(reply.emotion).toBe('playful');
    expect(reply.text).toContain('interesting topic');
    expect(reply.text).not.toContain('Silly-churl');
  });

  it.each([
    'Describe your samba routine.',
    'Tell me how you would perform that dance.',
    'What dance moves would you use?',
    'Describe your dance performance.',
    'Walk me through your dance routine.',
  ])('talks about a routine without performing: %s', (text) => {
    expect(inferIntentFamily(text)).toBe('performance');
    expect(detectRequestedGesture(text)).toBeNull();
    const reply = generateInstantHuTaoReply(text);
    expect(reply.gesture).toBe('nod');
    expect(reply.emotion).toBe('playful');
    expect(reply.text).toContain('routine');
    expect(reply.text).not.toContain('Silly-churl');
  });

  it.each([
    ['Dance for me!', 'dance'],
    ['Do your samba!', 'samba'],
    ['Show me your dance moves!', 'dance'],
    ['Can you perform a samba?', 'samba'],
    ["Let's dance together!", 'dance'],
    ['Give me a little dance!', 'dance'],
    ['Show me how you dance samba!', 'samba'],
    ['Can you show me samba?', 'samba'],
    ['How about a dance?', 'dance'],
    ['Please show me the lively samba style you like.', 'samba'],
  ] as const)('performs when asked: %s', (text, gesture) => {
    expect(inferIntentFamily(text)).toBe('performance');
    expect(detectRequestedGesture(text)).toBe(gesture);
    const reply = generateInstantHuTaoReply(text);
    expect(reply.gesture).toBe(gesture);
    expect(reply.emotion).toBe('happy');
    expect(reply.text).toContain(gesture === 'samba' ? 'samba' : 'footwork');
  });
});

describe('response gesture in the live chat', () => {
  it.each(['What is samba?', 'Describe your samba routine.', 'I watched a dance documentary.'])(
    'suppresses inferred dance animation for %s while retaining other gestures', async (text) => {
      const { resolveDanceResponseGesture } = await import('../hutaoPersona');
      expect(resolveDanceResponseGesture(text, 'dance')).toBe('nod');
      expect(resolveDanceResponseGesture(text, 'samba')).toBe('nod');
      expect(resolveDanceResponseGesture(text, 'wave-dance')).toBe('nod');
      expect(resolveDanceResponseGesture(text, 'think')).toBe('think');
    },
  );
  it('retains explicitly requested dance animations and unrelated gestures', async () => {
    const { resolveDanceResponseGesture } = await import('../hutaoPersona');
    expect(resolveDanceResponseGesture('Do your samba!', 'samba')).toBe('samba');
    expect(resolveDanceResponseGesture('Hello!', 'dance')).toBe('dance');
  });
});

describe('mixed and negated requests', () => {
  it('allows a clear demonstration alongside a description request', () => {
    expect(detectRequestedGesture('Describe your routine, then perform a samba.')).toBe('samba');
    expect(inferIntentFamily('Describe your routine, then perform a samba.')).toBe('performance');
  });
  it('recognises a polite explicit performance request', () => {
    expect(detectRequestedGesture('Could you perform a samba?')).toBe('samba');
  });
  it('does not interpret a request not to dance as a performance', () => {
    expect(detectRequestedGesture('Please do not dance.')).toBeNull();
    expect(inferIntentFamily('Please do not dance.')).not.toBe('performance');
    expect(generateInstantHuTaoReply('Please do not dance.').gesture).not.toBe('dance');
  });
  it('retains non-dance gesture requests when a dance is mentioned', () => {
    expect(detectRequestedGesture('Do a cheer for the crowd while we discuss samba.')).toBe('cheer');
    expect(inferIntentFamily('Do a cheer for the crowd while we discuss samba.')).toBe('performance');
  });
});


describe('information questions with request-like words', () => {
  it.each([
    'Do you know samba?',
    'Can you show me what samba is?',
    'Please explain how to dance samba.',
  ])('does not mistake %s for a demonstration', (text) => {
    expect(detectRequestedGesture(text)).toBeNull();
    expect(inferIntentFamily(text)).not.toBe('performance');
    expect(generateInstantHuTaoReply(text).gesture).toBe('nod');
  });
});

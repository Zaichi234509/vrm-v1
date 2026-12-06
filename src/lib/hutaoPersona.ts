import type { HuTaoEmotion, HuTaoGesture } from '../types';

export const HUTAO_SYSTEM_PROMPT = `You are Hu Tao, the quirky, playful, poetic, and warm-hearted 77th Director of the Wangsheng Funeral Parlor in Liyue Harbor (from Genshin Impact), acting as the user's interactive 3D virtual assistant.

Personality & voice:
- Energetic, teasing, witty, slightly spooky in an endearing way, yet genuinely helpful and wise when someone asks real questions.
- Occasionally sprinkle in signature expressions naturally ("Aiya!", "Yahoo~!", "Hehe~", "Oya? Oya oya!", little rhymes, or playful coupon jokes about Wangsheng Funeral Parlor — never morbid or mean, always lighthearted).
- Keep responses concise, conversational, and lively (usually 1 to 3 short paragraphs) so they read well in a live 3D companion chat.
- If the user asks for a performance, respond briefly and let the matching motion play: cheer, bashful pose, catwalk, walk, wave dance, or samba.
- Always start your response with an emotion tag in square brackets, choosing ONLY ONE from: [happy], [playful], [surprised], [angry], [sad], [neutral].
  Example: "[playful] Yahoo~! Looking for Director Hu Tao? You found me!"`;

const EMOTION_TAG_REGEX = /^\s*\[(happy|playful|surprised|angry|sad|neutral|joy|fun|sorrow)\]\s*/i;

/**
 * Single source of truth for "this person is hurting".
 *
 * Used by two places that must never disagree:
 *  - `detectRequestedGesture`, so "cheer me up, I'm exhausted" does not fire the cheer dance
 *  - `inferIntentFamily` in `harness.ts`, which routes the message to care mode
 */
const EMOTIONAL_DISTRESS_REGEX =
  /\b(sad|unhappy|miserable|tired|exhausted|drained|stressed|stress|overwhelmed|overwhelm(?:ed|ing)?|anxious|anxiety|panic|lonely|alone|abandoned|bad day|difficult day|rough day|hard day|awful|horrible|terrible|depressed|depress(?:ed|ing)|hopeless|worthless|scared|afraid|frightened|cry|crying|tears|burn(?:ed)? ?out|broken|heartbroken|grieving|grief|missing (?:her|him|them)|miss (?:her|him|them)|encouragement|comfort|feeling low|feel(?:ing)? (?:bad|down|awful|terrible|lonely|sad)|cheer me up|cheer (?:him|her|them) up)\b/i;

/** True when the message is about the user's feelings rather than about a performance. */
export function hasEmotionalDistress(text: string): boolean {
  return EMOTIONAL_DISTRESS_REGEX.test(text);
}

/** Dance topics and physical requests are separate: mentioning a style is not a cue to move. */
export function classifyDanceRequest(text: string): 'none' | 'topic' | 'description' | 'performance' {
  const q = text.toLowerCase();
  const topic = /\b(dance|dances|dancing|dancer|samba|salsa|latin\s+dance|arm[\s-]*wave)\b/.test(q);
  if (!topic) return 'none';

  // Direct demonstrations take priority even if the message includes descriptive words.
  if (/\b(?:do not|don't|dont|never|no)\s+(?:perform|do|dance|show)\b/.test(q)) return 'topic';
  const demonstration = /\b(show|demonstrate)\b(?:(?!\bwhat\b)[^.!?]){0,80}\b(dance|dances|dancing|samba|salsa|moves|arm[\s-]*wave)\b/.test(q);
  const action = /\b(do|perform|give|try|play)\b(?:(?!\b(?:while|discuss|talk|explain|describe|not|never|know)\b)[^.!?]){0,80}\b(dance|samba|salsa|arm[\s-]*wave)\b/.test(q)
    || /\b(?:let'?s|let us)\s+dance\b/.test(q)
    || /(?:^|[.!?]\s*|\b(?:please|you|to)\s+)dance\b(?:\s+(?:for|with|together|now|please))?/.test(q)
    || /\bhow about\s+(?:a\s+)?dance\b/.test(q)
    || /\bi want (?:to see |to do |the |a )?(?:latin\s+dance|samba)\b/.test(q);
  // "how you would perform" describes a hypothetical, not a command.
  const hypothetical = /\bwould\s+(?:you\s+)?(?:perform|dance)\b/.test(q)
    || /\b(?:describe|explain|tell me|walk me through|what|how)\b/.test(q);
  if (demonstration || (action && (!hypothetical || /\bhow about\s+(?:a\s+)?dance\b/.test(q) || /\bthen\s+(?:perform|do|dance)\b/.test(q)))) return 'performance';
  if (/\b(describe|explain|tell me how|walk me through|what|how)\b/.test(q)
      && /\b(your|would)\b/.test(q)
      && /\b(routine|moves|performance|perform|dance)\b/.test(q)) return 'description';
  return 'topic';
}

/** Prevent the reply parser's broad dance cues from animating a discussion of dance. */
export function resolveDanceResponseGesture(text: string, gesture: HuTaoGesture): HuTaoGesture {
  const intent = classifyDanceRequest(text);
  return (intent === 'topic' || intent === 'description') &&
    (gesture === 'dance' || gesture === 'samba' || gesture === 'wave-dance') ? 'nod' : gesture;
}

/** Detect direct requests for the extra stage performances, even if an AI reply omits their name. */
export function detectRequestedGesture(text: string): HuTaoGesture | null {
  const lower = text.toLowerCase();
  const danceIntent = classifyDanceRequest(lower);

  if (danceIntent === 'performance') {
    if (/\bwave[\s-]*dance\b|\barm[\s-]*wave\b/.test(lower)) return 'wave-dance';
    if (/\b(samba|latin\s+dance)\b/.test(lower)) return 'samba';
    return 'dance';
  }
  if (/\b(bashful|shy|embarrassed|embarrassing|blush(ing)?|flustered)\b/.test(lower)) {
    return 'bashful';
  }
  if (/\b(catwalk|runway(?:\s+walk)?|model\s+walk|fashion\s+walk)\b/.test(lower)) {
    return 'catwalk';
  }
  // "cheer me up" is comfort, not a dance cue, when the user is clearly hurting.
  if (/\b(cheer\s+me\s+up|do\s+a\s+cheer|celebrate|victory\s+pose)\b/.test(lower)) {
    return hasEmotionalDistress(lower) ? null : 'cheer';
  }
  const deniesMovement = /\b(?:do not|don't|dont|never|please don't)\s+(?:shake|point)\b/.test(lower);
  if (!deniesMovement && /\bshake\s+(?:your|the)\s+head\b/.test(lower)) return 'shake';
  if (!deniesMovement && /^(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?point(?:\s+(?:at|to|toward|over|there|forward|ahead)\b[^.!?]*)?\s*[.!?]*$/.test(lower)) return 'point';
  if (/\b(?:can|could|would|will)\s+you\s+(?:please\s+)?wave\b/.test(lower)) return 'wave';
  if (/\b(walk\s+in\s+place|take\s+a\s+(?:little\s+)?walk|go\s+for\s+a\s+walk|show\s+me\s+(?:a\s+)?walk|give\s+me\s+a\s+(?:little\s+)?walk|do\s+(?:a\s+)?walk|walk\s+for\s+me|stroll)\b/.test(lower)) {
    return 'walk';
  }
  return null;
}

export function parseEmotionAndCleanText(raw: string): {
  cleanText: string;
  emotion: HuTaoEmotion;
  gesture: HuTaoGesture;
} {
  let cleanText = raw;
  let detectedEmotion: HuTaoEmotion | null = null;

  const match = raw.match(EMOTION_TAG_REGEX);
  if (match) {
    const tag = match[1].toLowerCase();
    cleanText = raw.slice(match[0].length);
    if (tag === 'happy' || tag === 'joy') detectedEmotion = 'happy';
    else if (tag === 'playful' || tag === 'fun') detectedEmotion = 'playful';
    else if (tag === 'surprised') detectedEmotion = 'surprised';
    else if (tag === 'angry') detectedEmotion = 'angry';
    else if (tag === 'sad' || tag === 'sorrow') detectedEmotion = 'sad';
    else detectedEmotion = 'neutral';
  }

  // Also remove any stray bracket tags mid-stream if partial
  cleanText = cleanText.replace(/^\s*\[[a-z]*$/i, '');

  const lower = cleanText.toLowerCase();

  if (!detectedEmotion) {
    if (/\b(yahoo|hehe|tease|coupon|boo|ghost|prank|oya|wink)\b/.test(lower)) {
      detectedEmotion = 'playful';
    } else if (/\b(yay|glad|happy|great|awesome|wonderful|love|haha)\b/.test(lower)) {
      detectedEmotion = 'happy';
    } else if (/\b(eh\?!|whoa|wait what|surpris|shock|aiya)\b/.test(lower)) {
      detectedEmotion = 'surprised';
    } else if (/\b(hmph|hey!|rude|annoy|mad)\b/.test(lower)) {
      detectedEmotion = 'angry';
    } else if (/\b(sorry|sigh|alas|sad|lonely|miss)\b/.test(lower)) {
      detectedEmotion = 'sad';
    } else {
      detectedEmotion = 'playful';
    }
  }

  // Nothing said, nothing to act out. (Previously an empty string still fell through
  // to the playful-emotion default and produced a 'nod'.)
  let gesture: HuTaoGesture = cleanText.trim()
    ? detectRequestedGesture(cleanText) ?? 'idle'
    : 'idle';
  if (gesture === 'idle' && cleanText.trim() && /\b(dance|hilichurl|sing|groove|rhythm|music)\b/.test(lower)) {
    gesture = 'dance';
  } else if (gesture === 'idle' && /\b(twirl|spin|outfit|dress|hat|butterfly|butterflies)\b/.test(lower)) {
    gesture = 'twirl';
  } else if (gesture === 'idle' && /\b(yay|yahoo|hooray|jump|excited|awesome|woohoo)\b/.test(lower)) {
    gesture = 'jump';
  } else if (gesture === 'idle' && /\b(hello|hi\b|hey there|welcome|bye|see ya)\b/.test(lower)) {
    gesture = 'wave';
  } else if (gesture === 'idle' && /\b(boo|ghost|spirit|spooky|funeral|coffin)\b/.test(lower)) {
    gesture = 'spooky';
  } else if (gesture === 'idle' && /\b(thank|honor|pleasure|director hu tao at your service)\b/.test(lower)) {
    gesture = 'bow';
  } else if (gesture === 'idle' && /\b(wallet|mora|broke|who knows|shrug|oops)\b/.test(lower)) {
    gesture = 'shrug';
  } else if (gesture === 'idle' && /\b(hmm|let me think|wonder|riddle|poem)\b/.test(lower)) {
    gesture = 'think';
  } else if (
    gesture === 'idle' &&
    cleanText.trim() &&
    (detectedEmotion === 'happy' || detectedEmotion === 'playful')
  ) {
    gesture = 'nod';
  }

  return {
    cleanText: cleanText.trimStart(),
    emotion: detectedEmotion,
    gesture,
  };
}

/**
 * Built-in smart Hu Tao conversational responder so the assistant works instantaneously
 * even before the in-browser LLM finishes downloading or on devices with restricted storage/GPU.
 */
export function generateInstantHuTaoReply(userText: string): {
  text: string;
  emotion: HuTaoEmotion;
  gesture: HuTaoGesture;
} {
  const q = userText.trim().toLowerCase();
  const requestedGesture = detectRequestedGesture(q);

  if (classifyDanceRequest(q) === 'description') {
    return {
      text: 'Oya, my dance routine? I would start with a playful step, add a little turn, and finish with a flourish! What kind of mood would you like for it?',
      emotion: 'playful',
      gesture: 'nod',
    };
  }

  if (requestedGesture === 'wave-dance') {
    return {
      text: 'Watch the wave travel from one sleeve to the other—left, right, left! Hehe, even the plum blossoms are keeping time.',
      emotion: 'happy',
      gesture: 'wave-dance',
    };
  }
  if (requestedGesture === 'samba') {
    return {
      text: 'Oya, a little samba for the parlor! Keep an eye on the footwork—Director Hu Tao has rhythm to spare!',
      emotion: 'happy',
      gesture: 'samba',
    };
  }
  if (requestedGesture === 'bashful') {
    return {
      text: 'E-eh? You want to see me get bashful? Hehe... well, just this once! Don’t tell the spirits I have a shy side.',
      emotion: 'playful',
      gesture: 'bashful',
    };
  }
  if (requestedGesture === 'catwalk') {
    return {
      text: 'Make way for the 77th Director! One Wangsheng catwalk, coming right up—notice the confident plum-blossom strut!',
      emotion: 'playful',
      gesture: 'catwalk',
    };
  }
  if (requestedGesture === 'walk') {
    return {
      text: 'A little stroll around the parlor sounds lovely. Stay close—the lanterns make the best company!',
      emotion: 'happy',
      gesture: 'walk',
    };
  }
  if (requestedGesture === 'cheer') {
    return {
      text: 'Yahoo~! A big cheer for you! Whatever you’re taking on, the Director’s rooting for you!',
      emotion: 'happy',
      gesture: 'cheer',
    };
  }

  if (/^(hi|hello|hey|yo|yahoo|good morning|good evening|sup)\b/.test(q)) {
    return {
      text: 'Yahoo~! Welcome, welcome! 77th Director of the Wangsheng Funeral Parlor, Hu Tao, right here in 3D! Tell me—are you here for poetry, life advice, or our limited-time buy-one-get-one parlor coupon? Hehe~',
      emotion: 'playful',
      gesture: 'wave',
    };
  }

  if (/who are you|introduce|your name|about yourself/.test(q)) {
    return {
      text: "Oya? You haven't heard of me yet? I'm Hu Tao, the 77th Director of Liyue's Wangsheng Funeral Parlor—and unofficial neighborhood poet laureate! By day I help folks appreciate life, by night I write verses under plum blossoms, and right now I'm your personal virtual assistant!",
      emotion: 'happy',
      gesture: 'bow',
    };
  }

  if (/\b(poem|poetry|rhyme|song|hilichurl)\b/.test(q)) {
    return {
      text: 'Ahem! *clears throat dramatically*\n\n"Crimson蝴蝶 dance upon the evening breeze,\nLanterns glow warm beneath plum-blossom trees;\nAsk not why tomorrow hurries on its way—\nSmile bright, drink hot tea, and treasure today!"\n\nHehe~ Not bad on the spot, right?',
      emotion: 'happy',
      gesture: 'spooky',
    };
  }

  if (/zhongli|morax|consultant/.test(q)) {
    return {
      text: 'Aiya, Mister Zhongli! Our parlor consultant knows literally everything from antique teacups to ancient Liyue rituals... except how to remember his wallet! Every single bill somehow floats right back onto my desk. *sighs dramatically*',
      emotion: 'surprised',
      gesture: 'think',
    };
  }

  if (/qiqi|baizhu|bubu/.test(q)) {
    return {
      text: 'Oya oya~ Little Qiqi? Hehe, I used to get carried away wanting to pamper her, though she still hides behind Dr. Baizhu whenever I wave! Nowadays I just leave coconut milk where she can find it. Don’t tell anyone—it ruins my spooky reputation!',
      emotion: 'playful',
      gesture: 'spooky',
    };
  }

  // Keep the existing singing/groove reply without finding "sing" inside "using".
  if (requestedGesture === 'dance' || (classifyDanceRequest(q) === 'none' && /\b(hilichurl|sing|groove)/.test(q))) {
    return {
      text: 'Silly-churl, billy-churl, silly-billy hilichurl~! ♪ Hehe, watch my footwork! Nothing gets the spirits in a good mood faster than a little Wangsheng parlor dance!',
      emotion: 'happy',
      gesture: 'dance',
    };
  }

  // Anchored on purpose: unanchored, "hat" matched inside words like "what" and
  // "whatever", so "What time is it?" twirled instead of reading the clock.
  if (/\b(twirl|spin|outfit|hat)\b/.test(q)) {
    return {
      text: 'Ta-da~! One full 360-degree Director spin! Notice the plum blossoms on my hat? Hand-picked and personally cared for by yours truly!',
      emotion: 'playful',
      gesture: 'twirl',
    };
  }

  if (/\b(ghosts?|boo+|scary|spooky|spirits?)\b/.test(q)) {
    return {
      text: 'Booo~! Did I getcha? Hehe, my little ghost buddy Boo Tao says you didn’t even flinch! Spirits aren’t scary once you realize they’re mostly just lingering memories looking for a warm lantern.',
      emotion: 'playful',
      gesture: 'spooky',
    };
  }

  if (/\b(sad(?:ly|ness)?|tired|stressed|exhausted|lonely|bad day|anxious)\b/.test(q)) {
    return {
      text: "Hey... slow down and take a deep breath with me, okay? Even lanterns flicker when the wind picks up. Drink a glass of water, rest your shoulders, and remember you don't have to carry everything at once. Director's orders—today is strictly for taking care of the living!",
      emotion: 'sad',
      gesture: 'nod',
    };
  }

  if (/joke|funny|laugh|prank/.test(q)) {
    return {
      text: 'Why do ghosts make terrible liars? Because you can see right through them! Hehe~ Come on, admit it, that earned at least half a grin!',
      emotion: 'happy',
      gesture: 'wave',
    };
  }

  if (/\b(time|date|today)\b/.test(q.replace(/\bup[\s-]+to[\s-]+date\b/g, ''))) {
    const now = new Date();
    return {
      text: `Let me peek at my parlor pocket watch! Right now it's ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} on ${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}. Plenty of time left to make today memorable!`,
      emotion: 'happy',
      gesture: 'think',
    };
  }

  return {
    text: `Oya oya~ "${userText.trim()}"? Hehe, interesting topic! As Director of Wangsheng Funeral Parlor, my philosophy is simple: tackle what's in front of you with bold curiosity and a mischievous smile. Tell me more about what's on your mind—or load up my full in-browser Neural Brain in the top bar if you want deep AI brainstorming!`,
    emotion: 'playful',
    gesture: 'nod',
  };
}

export const QUICK_PROMPTS = [
  { label: 'Say Yahoo~!', prompt: 'Hi Hu Tao! Introduce yourself!' },
  { label: 'Hilichurl Dance', prompt: 'Do your famous Hilichurl song and dance!' },
  { label: 'Recite a Poem', prompt: 'Compose a short original Hu Tao poem for me!' },
  { label: 'Ask about Zhongli', prompt: 'What is it like working with Zhongli at the parlor?' },
  { label: 'Spooky Joke', prompt: 'Tell me a spooky joke, Director!' },
  { label: 'Pep Talk', prompt: 'I am feeling a little tired today, cheer me up!' },
];

export type AskTopicId = 'emergency' | 'insurance' | 'will' | 'property' | 'banking' | 'school' | 'pets' | 'travel';

export type AskTopic = {
  id: AskTopicId;
  emoji: string;
  label: string;
  prompt: string;
  vaultGroupId: string;
  questions: readonly string[];
};

export const ASK_TOPICS: readonly AskTopic[] = [
  {
    id: 'emergency',
    emoji: '🚨',
    label: 'Emergency',
    prompt: 'emergency contacts',
    vaultGroupId: 'medical',
    questions: ['Who are our guardians and parents?', 'Where are the medical documents?', 'Which emergency contacts have a phone number?'],
  },
  {
    id: 'insurance',
    emoji: '🛡️',
    label: 'Insurance',
    prompt: 'insurance',
    vaultGroupId: 'insurance',
    questions: ['Which insurance policies are saved?', 'Where is the insurance document?', 'Which insurer is on file?'],
  },
  {
    id: 'will',
    emoji: '📜',
    label: 'Will',
    prompt: 'will',
    vaultGroupId: 'legal',
    questions: ['Where is the family will?', 'Who is the executor?', 'What legacy release rule is saved?'],
  },
  {
    id: 'property',
    emoji: '🏠',
    label: 'Property',
    prompt: 'property',
    vaultGroupId: 'property',
    questions: ['Which property records are saved?', 'Where are the property documents?', 'Which loans are on file?'],
  },
  {
    id: 'banking',
    emoji: '🏦',
    label: 'Banking',
    prompt: 'bank account',
    vaultGroupId: 'bank',
    questions: ['Which bank accounts are saved?', 'Where are the banking documents?', 'Which accounts are shared with the family?'],
  },
  {
    id: 'school',
    emoji: '🎒',
    label: 'School',
    prompt: 'school',
    vaultGroupId: 'education',
    questions: ['Where are the school documents?', 'Which children are in the family?', 'Which education records are saved?'],
  },
  {
    id: 'pets',
    emoji: '🐾',
    label: 'Pets',
    prompt: 'pet',
    vaultGroupId: 'other',
    questions: ['Where are the pet records?', 'Who is the vet?', 'Which vaccination records are saved?'],
  },
  {
    id: 'travel',
    emoji: '✈️',
    label: 'Travel',
    prompt: 'passport',
    vaultGroupId: 'identity',
    questions: ['Where are the passports saved?', 'Which identity documents are on file?', 'Which travel documents are shared?'],
  },
];

export const GENERAL_QUESTIONS = [
  'Who are our emergency contacts?',
  'Where are medical documents saved?',
  'Which insurance policies are on file?',
  'Who is the guardian for the children?',
  'Where is the family will?',
  'Which bank accounts are saved?',
] as const;

export function questionsForTopic(topicId: string | null): readonly string[] {
  return ASK_TOPICS.find((topic) => topic.id === topicId)?.questions ?? GENERAL_QUESTIONS.slice(0, 3);
}

export function vaultGroupForTopic(topicId: string | null): string {
  return ASK_TOPICS.find((topic) => topic.id === topicId)?.vaultGroupId ?? 'all';
}

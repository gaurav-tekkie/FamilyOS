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
    questions: [
      'Who are our guardians and parents?',
      'Where are the medical documents?',
      'Which emergency contacts have a phone number?',
      'Who are our emergency contacts?',
      'What is the family emergency profile?',
      'Who is marked as an emergency contact?',
      'Which family members have a phone number?',
      'Where are the emergency instructions?',
      'Who is the spouse in the family?',
      'Where are medical documents saved?',
    ],
  },
  {
    id: 'insurance',
    emoji: '🛡️',
    label: 'Insurance',
    prompt: 'insurance',
    vaultGroupId: 'insurance',
    questions: [
      'Which insurance policies are saved?',
      'Where is the insurance document?',
      'Which insurer is on file?',
      'Which insurance policies are on file?',
      'Which insurance documents are saved?',
      'Which insurance records are shared?',
      'Where are the insurance instructions?',
      'Which insurance policies have a company name?',
      'Which insurance records can the family see?',
      'Which health insurance is on file?',
    ],
  },
  {
    id: 'will',
    emoji: '📜',
    label: 'Will',
    prompt: 'will',
    vaultGroupId: 'legal',
    questions: [
      'Where is the family will?',
      'Who is the executor?',
      'What legacy release rule is saved?',
      'Where are the legal documents?',
      'Which legal instructions are saved?',
      'Who is the trusted helper?',
      'Which legacy instructions are saved?',
      'Where is the testament saved?',
      'Which will documents are on file?',
      'What is the status of the legacy plan?',
    ],
  },
  {
    id: 'property',
    emoji: '🏠',
    label: 'Property',
    prompt: 'property',
    vaultGroupId: 'property',
    questions: [
      'Which property records are saved?',
      'Where are the property documents?',
      'Which loans are on file?',
      'Which mortgages are on file?',
      'Which property records are shared?',
      'Where are the property instructions?',
      'Which home records are saved?',
      'Which property assets are saved?',
      'Which deeds are on file?',
      'Which loan records are saved?',
    ],
  },
  {
    id: 'banking',
    emoji: '🏦',
    label: 'Banking',
    prompt: 'bank account',
    vaultGroupId: 'bank',
    questions: [
      'Which bank accounts are saved?',
      'Where are the banking documents?',
      'Which accounts are shared with the family?',
      'Which banks are on file?',
      'Where are the banking instructions?',
      'Which investments are saved?',
      'Which accounts have a bank name?',
      'Which banking records are saved?',
      'Which shared bank documents are saved?',
      'Which gold records are saved?',
    ],
  },
  {
    id: 'school',
    emoji: '🎒',
    label: 'School',
    prompt: 'school',
    vaultGroupId: 'education',
    questions: [
      'Where are the school documents?',
      'Which children are in the family?',
      'Which education records are saved?',
      'Which minors are in the family?',
      'Which kids are in the family?',
      'Where are the education documents?',
      'Which school records are shared?',
      'Who are the children in the household?',
      'Which student records are saved?',
      'Which education documents are shared?',
    ],
  },
  {
    id: 'pets',
    emoji: '🐾',
    label: 'Pets',
    prompt: 'pet',
    vaultGroupId: 'other',
    questions: [
      'Where are the pet records?',
      'Who is the vet?',
      'Which vaccination records are saved?',
      'Where are the pet documents?',
      'Which pet instructions are saved?',
      'Who is the veterinarian?',
      'Which pet care records are saved?',
      'Are there any pet records?',
      'Which vaccination documents are saved?',
      'Where are the pet care notes?',
    ],
  },
  {
    id: 'travel',
    emoji: '✈️',
    label: 'Travel',
    prompt: 'passport',
    vaultGroupId: 'identity',
    questions: [
      'Where are the passports saved?',
      'Which identity documents are on file?',
      'Which travel documents are shared?',
      'Where are the visa documents?',
      'Which passports are shared?',
      'Where are the identity documents saved?',
      'Which travel records are saved?',
      'Where is the passport document?',
      'Which travel documents are on file?',
      'Which identity documents are shared?',
    ],
  },
];

export const GENERAL_QUESTIONS = [
  'Who are our emergency contacts?',
  'Where are medical documents saved?',
  'Which insurance policies are on file?',
  'Who is the guardian for the children?',
  'Where is the family will?',
  'Which bank accounts are saved?',
  'Who is in our family?',
  'Where are the vehicle documents?',
  'Which investments are saved?',
  'What is our family readiness score?',
] as const;

export function questionsForTopic(topicId: string | null): readonly string[] {
  return ASK_TOPICS.find((topic) => topic.id === topicId)?.questions ?? GENERAL_QUESTIONS;
}

export function vaultGroupForTopic(topicId: string | null): string {
  return ASK_TOPICS.find((topic) => topic.id === topicId)?.vaultGroupId ?? 'all';
}

import type { ExpenseCategory } from '@/types';
import type {
  PersonaDefinition,
  PersonaId,
  RecapData,
  RecapPersona,
} from './types';

/** Central copy registry for all 14 financial personas. */
export const PERSONAS: Record<PersonaId, PersonaDefinition> = {
  gourmet: {
    id: 'gourmet',
    title: 'Гурме',
    subtitle: 'Добрите вкусове и любимите места са твоята слабост.',
    category: 'Eating out',
  },
  traveler: {
    id: 'traveler',
    title: 'Пътешественик',
    subtitle: 'Най-добрите ти инвестиции са в нови хоризонти и спомени.',
    category: 'Пътуване',
  },
  driver: {
    id: 'driver',
    title: 'Пилот на пътя',
    subtitle: 'Винаги в движение — километрите не те плашат.',
    category: 'Гориво',
  },
  commuter: {
    id: 'commuter',
    title: 'Градски номад',
    subtitle: 'Познаваш ритъма на града и се движиш умно.',
    category: 'Градски транспорт',
  },
  homebuilder: {
    id: 'homebuilder',
    title: 'Архитект на уюта',
    subtitle: 'Превръщаш дома в любимото си място на света.',
    category: 'Home',
  },
  grocer: {
    id: 'grocer',
    title: 'Майстор на кошницата',
    subtitle: 'Умееш да пълниш хладилника и да пазаруваш разумно.',
    category: 'Магазини (Храна/Вода)',
  },
  hunter: {
    id: 'hunter',
    title: 'Ловец на находки',
    subtitle: 'Имаш око за правилните неща в правилния момент.',
    category: 'Shopping',
  },
  aesthete: {
    id: 'aesthete',
    title: 'Естет',
    subtitle: 'Цениш стила, детайла и грижата за себе си.',
    category: 'Beauty',
  },
  entertainer: {
    id: 'entertainer',
    title: 'Душата на купона',
    subtitle: 'Живееш за моментите, които си заслужават.',
    category: 'Entertainment',
  },
  caretaker: {
    id: 'caretaker',
    title: 'Грижовен',
    subtitle: 'Здравето и спокойствието винаги са на първо място.',
    category: 'Health/Аптека',
  },
  pillar: {
    id: 'pillar',
    title: 'Стълбът на дома',
    subtitle: 'Държиш всичко под контрол и сметките винаги наред.',
    category: 'Сметки/Разходи',
  },
  entrepreneur: {
    id: 'entrepreneur',
    title: 'Предприемач',
    subtitle: 'Влагаш смело в идеите и проектите си.',
    category: 'Фирмени разходи',
  },
  generous: {
    id: 'generous',
    title: 'Щедрата душа',
    subtitle: 'Най-голямата ти радост е да радваш близките си.',
    category: 'Подаръци',
  },
  balanced: {
    id: 'balanced',
    title: 'Балансиран',
    subtitle: 'Разпределяш разходите си спокойно и без крайности.',
    category: 'Други',
  },
};

/** Exhaustive mapping from each ExpenseCategory to its PersonaId. */
export const CATEGORY_TO_PERSONA_ID: Record<ExpenseCategory, PersonaId> = {
  'Eating out': 'gourmet',
  'Пътуване': 'traveler',
  'Гориво': 'driver',
  'Градски транспорт': 'commuter',
  'Home': 'homebuilder',
  'Магазини (Храна/Вода)': 'grocer',
  'Shopping': 'hunter',
  'Beauty': 'aesthete',
  'Entertainment': 'entertainer',
  'Health/Аптека': 'caretaker',
  'Сметки/Разходи': 'pillar',
  'Фирмени разходи': 'entrepreneur',
  'Подаръци': 'generous',
  'Други': 'balanced',
};

const SAVER_RATE_THRESHOLD = 0.3;

/**
 * Deterministically select a financial persona from computed recap metrics.
 */
export const pickPersona = (recap: Omit<RecapData, 'persona'>): RecapPersona => {
  const topCategory = recap.topCategory?.category;
  const personaId: PersonaId =
    (topCategory ? CATEGORY_TO_PERSONA_ID[topCategory] : undefined) ??
    'balanced';
  const definition = PERSONAS[personaId];
  const isSaver =
    recap.totals.savingsRate >= SAVER_RATE_THRESHOLD && recap.totals.income > 0;

  return {
    id: definition.id,
    title: definition.title,
    subtitle: definition.subtitle,
    isSaver,
    ...(topCategory ? { category: topCategory } : {}),
  };
};

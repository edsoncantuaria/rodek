import { type RegionId } from '../domain/city';

/** Fictional demo people and places (nobody here exists). Minutes are relative to "now". */
export type StoreName =
  | 'Padaria Vila Nova'
  | 'Farmácia Beira-Rio'
  | 'Mercado do Largo'
  | 'Floricultura Jasmim'
  | 'Ferragens Souza';

export interface DemoCourier {
  key: string;
  name: string;
  vehicle: 'bike' | 'moto';
  battery: number;
  paused?: boolean;
}

export const DEMO_COURIERS: DemoCourier[] = [
  { key: 'marta', name: 'Marta Quintela', vehicle: 'bike', battery: 71 },
  { key: 'davi', name: 'Davi Arantes', vehicle: 'moto', battery: 48 },
  { key: 'iara', name: 'Iara Monteclaro', vehicle: 'bike', battery: 33 },
  { key: 'tiago', name: 'Tiago Bellini', vehicle: 'moto', battery: 90, paused: true },
];

export interface DemoOrder {
  customer: string;
  store: StoreName;
  address: string;
  region: RegionId;
  note: string;
  courier: string | null;
  state: 'pending' | 'assigned' | 'picked_up' | 'delivered';
  /** Minutes before now the order was created. */
  createdAgo: number;
  /** Minutes before now the order was delivered (delivered only). */
  deliveredAgo?: number;
  /** Share of the route already covered (picked_up only). */
  progress?: number;
}

export const OPEN_ORDERS: DemoOrder[] = [
  {
    customer: 'Helena Moura',
    store: 'Padaria Vila Nova',
    address: 'R. das Acácias, 120',
    region: 'centro',
    note: 'Deixar com o porteiro.',
    courier: 'marta',
    state: 'picked_up',
    createdAgo: 18,
    progress: 0.75,
  },
  {
    customer: 'Otávio Brandão',
    store: 'Farmácia Beira-Rio',
    address: 'Av. Horizonte, 880',
    region: 'largo',
    note: 'Medicamento refrigerado.',
    courier: 'davi',
    state: 'assigned',
    createdAgo: 4,
  },
  {
    customer: 'Luciana Ferraz',
    store: 'Mercado do Largo',
    address: 'R. do Largo, 45, bloco B',
    region: 'centro',
    note: '',
    courier: 'iara',
    state: 'picked_up',
    createdAgo: 40,
    progress: 0.93,
  },
  {
    customer: 'Caio Resende',
    store: 'Floricultura Jasmim',
    address: 'R. Beira-Rio, 310',
    region: 'beira',
    note: 'Arranjo frágil, levar em pé.',
    courier: null,
    state: 'pending',
    createdAgo: 2,
  },
  {
    customer: 'Maria Aparecida de Albuquerque Nascimento',
    store: 'Ferragens Souza',
    address: 'Rua Professor Doutor Francisco Xavier de Sousa Lima, 1.204, apto 302',
    region: 'estacao',
    note: 'Duas caixas pesadas.',
    courier: null,
    state: 'pending',
    createdAgo: 1,
  },
];

/** Delivered earlier today (minutes ago) and on previous days (days ago + hour of the day). */
export const DELIVERED_TODAY: DemoOrder[] = [
  {
    customer: 'Bruna Tavares',
    store: 'Padaria Vila Nova',
    address: 'R. dos Ipês, 77',
    region: 'vila',
    note: '',
    courier: 'marta',
    state: 'delivered',
    createdAgo: 45,
    deliveredAgo: 28,
  },
  {
    customer: 'Samuel Pacheco',
    store: 'Mercado do Largo',
    address: 'Av. Horizonte, 12',
    region: 'estacao',
    note: '',
    courier: 'davi',
    state: 'delivered',
    createdAgo: 68,
    deliveredAgo: 49,
  },
  {
    customer: 'Rafael Guedes',
    store: 'Farmácia Beira-Rio',
    address: 'R. do Mercado, 590',
    region: 'centro',
    note: '',
    courier: 'iara',
    state: 'delivered',
    createdAgo: 92,
    deliveredAgo: 70,
  },
  {
    customer: 'Antônia Prado',
    store: 'Floricultura Jasmim',
    address: 'R. Jasmim, 18',
    region: 'vila',
    note: '',
    courier: 'marta',
    state: 'delivered',
    createdAgo: 108,
    deliveredAgo: 94,
  },
  {
    customer: 'Vinícius Lopes',
    store: 'Ferragens Souza',
    address: 'Av. Horizonte, 301',
    region: 'largo',
    note: '',
    courier: 'davi',
    state: 'delivered',
    createdAgo: 130,
    deliveredAgo: 104,
  },
  {
    customer: 'Débora Sampaio',
    store: 'Mercado do Largo',
    address: 'R. do Largo, 210',
    region: 'centro',
    note: '',
    courier: 'iara',
    state: 'delivered',
    createdAgo: 150,
    deliveredAgo: 132,
  },
  {
    customer: 'Eduardo Nunes',
    store: 'Padaria Vila Nova',
    address: 'R. das Acácias, 402',
    region: 'vila',
    note: '',
    courier: 'tiago',
    state: 'delivered',
    createdAgo: 162,
    deliveredAgo: 150,
  },
  {
    customer: 'Joana Carvalhal',
    store: 'Farmácia Beira-Rio',
    address: 'R. Beira-Rio, 95',
    region: 'beira',
    note: '',
    courier: 'tiago',
    state: 'delivered',
    createdAgo: 180,
    deliveredAgo: 160,
  },
];

export interface DemoPast {
  customer: string;
  store: StoreName;
  address: string;
  region: RegionId;
  courier: string;
  daysAgo: number;
  hour: number;
  minute: number;
  durationMin: number;
}

export const DELIVERED_PAST: DemoPast[] = [
  {
    customer: 'Tereza Lacerda',
    store: 'Mercado do Largo',
    address: 'R. do Pomar, 77',
    region: 'centro',
    courier: 'marta',
    daysAgo: 1,
    hour: 17,
    minute: 42,
    durationMin: 21,
  },
  {
    customer: 'Ivo Camargo',
    store: 'Ferragens Souza',
    address: 'R. do Largo, 530',
    region: 'beira',
    courier: 'davi',
    daysAgo: 1,
    hour: 16,
    minute: 15,
    durationMin: 25,
  },
  {
    customer: 'Nair Ribeiro',
    store: 'Padaria Vila Nova',
    address: 'R. Souza, 9',
    region: 'vila',
    courier: 'tiago',
    daysAgo: 1,
    hour: 12,
    minute: 50,
    durationMin: 15,
  },
  {
    customer: 'Cláudio Tavares',
    store: 'Farmácia Beira-Rio',
    address: 'R. Tamoio, 402',
    region: 'largo',
    courier: 'iara',
    daysAgo: 2,
    hour: 18,
    minute: 5,
    durationMin: 19,
  },
  {
    customer: 'Rita Bastos',
    store: 'Floricultura Jasmim',
    address: 'R. Aurora, 61',
    region: 'centro',
    courier: 'marta',
    daysAgo: 2,
    hour: 11,
    minute: 33,
    durationMin: 17,
  },
  {
    customer: 'Orlando Meireles',
    store: 'Mercado do Largo',
    address: 'R. do Cais, 18',
    region: 'estacao',
    courier: 'davi',
    daysAgo: 5,
    hour: 15,
    minute: 20,
    durationMin: 23,
  },
];

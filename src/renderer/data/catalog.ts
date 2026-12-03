import aetherHero from '../assets/art/aether-run-hero.svg';
import aetherCover from '../assets/art/aether-run-cover.svg';
import hollowCover from '../assets/art/hollow-crown-cover.svg';
import signalCover from '../assets/art/signal-lost-cover.svg';
import mossCover from '../assets/art/moss-machine-cover.svg';
import ironCover from '../assets/art/iron-tide-cover.svg';
import paperCover from '../assets/art/paper-kingdom-cover.svg';
import glassCover from '../assets/art/glass-harbor-cover.svg';
import wardenCover from '../assets/art/wardens-wake-cover.svg';

export type StoreCategory =
  | 'Carreras'
  | 'Rol'
  | 'Misterio'
  | 'Puzles'
  | 'Acción'
  | 'Plataformas'
  | 'Construcción'
  | 'Aventura';

export interface Game {
  id: string;
  title: string;
  tagline: string;
  description: string;
  cover: string;
  hero?: string;
  category: StoreCategory;
  genres: string[];
  rating: string;
  price: string;
  gamePass: boolean;
  publisher: string;
  released: string;
  size: string;
  installed: boolean;
  lastPlayed?: string;
  updateAvailable?: boolean;
  updateLabel?: string;
  features: string[];
  accent: string;
}

export const CATEGORIES: StoreCategory[] = [
  'Carreras',
  'Rol',
  'Misterio',
  'Puzles',
  'Acción',
  'Plataformas',
  'Construcción',
  'Aventura'
];

export const GAMES: Game[] = [
  {
    id: 'aether-run',
    title: 'Aether Run',
    tagline: 'Las regatas se ganan en el filo del cristal.',
    description:
      'Cada regata es una apuesta. Ajusta las velas, aprovecha la estela del sol y cruza los cañones de Veyra antes de que el cristal se cierre. Un juego de carreras donde la línea más rápida casi nunca es la más segura.',
    cover: aetherCover,
    hero: aetherHero,
    category: 'Carreras',
    genres: ['Carreras', 'Aventura'],
    rating: '12',
    price: 'Incluido con Game Pass',
    gamePass: true,
    publisher: 'Vela Nova',
    released: '14 nov 2026',
    size: '52,4 GB',
    installed: true,
    lastPlayed: 'Hace 2 días',
    features: ['HDR', '120 fps', 'Mando', 'Un jugador'],
    accent: '#e1a46e'
  },
  {
    id: 'hollow-crown',
    title: 'Hollow Crown',
    tagline: 'El bosque recuerda a cada rey.',
    description:
      'Una corona hueca espera en la catedral inundada. Explora un reino que se reordena con tus decisiones y descubre qué versión de la historia estás dispuesto a dejar atrás.',
    cover: hollowCover,
    category: 'Rol',
    genres: ['Rol', 'Fantasía oscura'],
    rating: '18',
    price: '29,99 €',
    gamePass: false,
    publisher: 'Mirefall Studio',
    released: '3 oct 2026',
    size: '68,1 GB',
    installed: true,
    lastPlayed: 'Hace 5 días',
    updateAvailable: true,
    updateLabel: 'Actualización 1.4.2',
    features: ['HDR', 'Un jugador', 'Decisiones persistentes', 'Mando'],
    accent: '#c7b98f'
  },
  {
    id: 'signal-lost',
    title: 'Signal Lost',
    tagline: 'La última transmisión no era una petición de ayuda.',
    description:
      'Una estación de escucha en el borde del sistema deja de responder. Sigue la última señal, reconstruye las horas previas de su tripulación y decide qué hacer con lo que encuentres al otro lado.',
    cover: signalCover,
    category: 'Misterio',
    genres: ['Misterio', 'Ciencia ficción'],
    rating: '16',
    price: 'Incluido con Game Pass',
    gamePass: true,
    publisher: 'Black Kite',
    released: '22 nov 2026',
    size: '31,7 GB',
    installed: false,
    features: ['HDR', 'Un jugador', 'Audio 3D', 'Mando'],
    accent: '#d06a58'
  },
  {
    id: 'moss-machine',
    title: 'Moss & Machine',
    tagline: 'Un jardín no se riega solo. Todavía.',
    description:
      'Un pequeño robot jardinero despierta en un invernadero abandonado. Repara las bombas, despierta a los insectos de papel y vuelve a encender la vida de un lugar que llevaba décadas esperando.',
    cover: mossCover,
    category: 'Puzles',
    genres: ['Puzles', 'Relajante'],
    rating: '3',
    price: '14,99 €',
    gamePass: false,
    publisher: 'Tiny Orchard',
    released: '9 may 2026',
    size: '8,7 GB',
    installed: true,
    lastPlayed: 'Hace 1 semana',
    features: ['Un jugador', 'Mando', 'Modo foto', 'Accesible'],
    accent: '#b8cb83'
  },
  {
    id: 'iron-tide',
    title: 'Iron Tide',
    tagline: 'La marea también es un arma.',
    description:
      'Pilota un coloso anfibio en una guerra de mareas. Cada oleada redibuja el campo de batalla, y cada pecio que recuperes cambia el siguiente asalto de tu flota.',
    cover: ironCover,
    category: 'Acción',
    genres: ['Acción', 'Mechs'],
    rating: '16',
    price: '39,99 €',
    gamePass: false,
    publisher: 'Breakwater',
    released: '18 sep 2026',
    size: '74,8 GB',
    installed: false,
    features: ['HDR', '60 fps', 'Cooperativo', 'Mando'],
    accent: '#c77650'
  },
  {
    id: 'paper-kingdom',
    title: 'Paper Kingdom',
    tagline: 'Un reino que se dobla, no se rompe.',
    description:
      'Un zorro de origami debe plegar un reino entero para salvar su hogar. Salta entre montañas de papel, reescribe los pliegues del mundo y descubre que las arrugas también forman parte del mapa.',
    cover: paperCover,
    category: 'Plataformas',
    genres: ['Plataformas', 'Aventura'],
    rating: '7',
    price: 'Incluido con Game Pass',
    gamePass: true,
    publisher: 'Folded Sky',
    released: '2 jun 2026',
    size: '14,3 GB',
    installed: true,
    lastPlayed: 'Ayer',
    features: ['Un jugador', 'Mando', 'Modo foto', 'Cooperativo local'],
    accent: '#e0a07e'
  },
  {
    id: 'glass-harbor',
    title: 'Glass Harbor',
    tagline: 'Construye donde rompe la luz.',
    description:
      'Levanta una ciudad flotante sobre un mar de cristal. Diseña muelles, mercados y jardines que crezcan con la marea, y mantén a flote una comunidad que vive un centímetro por encima del agua.',
    cover: glassCover,
    category: 'Construcción',
    genres: ['Construcción', 'Gestión'],
    rating: '3',
    price: '24,99 €',
    gamePass: false,
    publisher: 'Lumen Works',
    released: '27 oct 2026',
    size: '23,5 GB',
    installed: false,
    features: ['Un jugador', 'Mando', 'Modo creativo', 'Mods'],
    accent: '#e6b28f'
  },
  {
    id: 'wardens-wake',
    title: "Warden's Wake",
    tagline: 'La deuda se paga en polvo.',
    description:
      'La última guardiana de una luna minera persigue a la tripulación que traicionó a su colonia. Polvo, plasma y deudas impagables en un western que no necesita caballos para ser frontera.',
    cover: wardenCover,
    category: 'Aventura',
    genres: ['Aventura', 'Western espacial'],
    rating: '18',
    price: '19,99 €',
    gamePass: false,
    publisher: 'Red Mesa',
    released: '12 nov 2026',
    size: '61,2 GB',
    installed: false,
    features: ['HDR', 'Un jugador', 'Decisiones persistentes', 'Mando'],
    accent: '#c97a54'
  }
];

export const FEATURED_GAME = GAMES[0];
export const CONTINUE_GAMES = GAMES.filter((game) => game.installed).slice(0, 3);
export const DISCOVER_GAMES = [
  GAMES[1],
  GAMES[2],
  GAMES[3],
  GAMES[5],
  GAMES[6]
];

export interface DownloadDemo {
  id: string;
  gameId: string;
  title: string;
  cover: string;
  phase: string;
  reason: string;
  progress: number;
  downloaded: string;
  total: string;
  speed: string;
}

export const ACTIVE_DOWNLOAD: DownloadDemo = {
  id: 'hollow-crown-1.4.2',
  gameId: 'hollow-crown',
  title: 'Hollow Crown',
  cover: hollowCover,
  phase: 'Verificando archivos',
  reason: 'Actualización 1.4.2',
  progress: 68,
  downloaded: '12,4 GB',
  total: '18,1 GB',
  speed: '42,8 MB/s'
};

export const QUEUED_DOWNLOAD: DownloadDemo = {
  id: 'moss-machine-install',
  gameId: 'moss-machine',
  title: 'Moss & Machine',
  cover: mossCover,
  phase: 'En cola',
  reason: 'Instalación',
  progress: 0,
  downloaded: '0 GB',
  total: '8,7 GB',
  speed: '—'
};

export const COMPLETED_DOWNLOAD: DownloadDemo = {
  id: 'paper-kingdom-install',
  gameId: 'paper-kingdom',
  title: 'Paper Kingdom',
  cover: paperCover,
  phase: 'Instalado',
  reason: 'Instalación',
  progress: 100,
  downloaded: '14,3 GB',
  total: '14,3 GB',
  speed: '—'
};

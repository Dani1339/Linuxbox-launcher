import type { Language } from '../../shared/i18n';
import type { Game } from './catalog';

const EN: Record<string, Partial<Game>> = {
  'hollow-crown': {
    tagline: 'The forest remembers every king.',
    description:
      'A hollow crown waits in the flooded cathedral. Explore a kingdom that rearranges itself around your choices and discover which version of the story you are willing to leave behind.',
    genres: ['RPG', 'Dark fantasy'],
    price: '€29.99',
    released: 'Oct 3, 2026',
    size: '68.1 GB',
    features: ['HDR', 'Single player', 'Persistent choices', 'Controller'],
    updateLabel: 'Update 1.4.2'
  },
  'signal-lost': {
    tagline: 'The last transmission was not a request for help.',
    description:
      "A listening station at the edge of the system stops responding. Follow the last signal, reconstruct the crew's final hours, and decide what to do with what you find on the other side.",
    genres: ['Mystery', 'Science fiction'],
    price: 'Included with Game Pass',
    released: 'Nov 22, 2026',
    size: '31.7 GB',
    features: ['HDR', 'Single player', '3D audio', 'Controller']
  },
  'moss-machine': {
    tagline: 'A garden does not water itself. Yet.',
    description:
      'A small gardener robot wakes in an abandoned greenhouse. Repair the pumps, wake the paper insects, and bring life back to a place that has waited decades.',
    genres: ['Puzzle', 'Relaxing'],
    price: '€14.99',
    released: 'May 9, 2026',
    size: '8.7 GB',
    features: ['Single player', 'Controller', 'Photo mode', 'Accessible']
  },
  'paper-kingdom': {
    tagline: 'A kingdom that folds, not breaks.',
    description:
      "An origami fox must fold an entire kingdom to save its home. Leap across paper mountains, rewrite the world's creases, and discover that wrinkles are part of the map too.",
    genres: ['Platformer', 'Adventure'],
    price: 'Included with Game Pass',
    released: 'Jun 2, 2026',
    size: '14.3 GB',
    features: ['Single player', 'Controller', 'Photo mode', 'Local co-op']
  },
  'glass-harbor': {
    tagline: 'Build where the light breaks.',
    description:
      'Raise a floating city on a sea of glass. Design docks, markets and gardens that grow with the tide, and keep a community afloat one centimeter above the water.',
    genres: ['Building', 'Management'],
    price: '€24.99',
    released: 'Oct 27, 2026',
    size: '23.5 GB',
    features: ['Single player', 'Controller', 'Creative mode', 'Mods']
  }
};

export function localizeDemoGame(game: Game, language: Language): Game {
  if (language !== 'en') {
    return game;
  }
  const override = EN[game.id];
  return override ? { ...game, ...override } : game;
}

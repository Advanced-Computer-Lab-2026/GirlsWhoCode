import topDownHotChocolate from '../../assets/guc-futures/topdown-hot-chocolate.png';
import topDownMatcha from '../../assets/guc-futures/topdown-matcha.png';
import topDownIcedMatcha from '../../assets/guc-futures/topdown-iced-matcha.png';
import topDownIcedCoffee from '../../assets/guc-futures/topdown-iced-coffee.png';
import topDownTea from '../../assets/guc-futures/topdown-tea.png';

export const PATHWAY_TABLE_CATEGORIES = [
  {
    key: 'CAREER',
    label: 'Careers',
    tagline: 'AI, Software, Security, UI/UX, IoT & Launch',
    bannerSubtitle: 'Explore 6 specific tech and industry career tracks, check your skill readiness, and save multiple directions.',
    drinkName: 'Hot Chocolate',
    topDownSrc: topDownHotChocolate,
    origin: '20% 28%',
    row: 'top',
  },
  {
    key: 'ENTREPRENEURSHIP',
    label: 'Startup & Entrepreneurship',
    tagline: 'Ventures, Product, FinTech, Impact & Indie',
    bannerSubtitle: 'Build MVPs, pitch to incubators, launch impact or indie ventures, and explore startup roles.',
    drinkName: 'Hot Matcha Latte',
    topDownSrc: topDownMatcha,
    origin: '50% 28%',
    row: 'top',
  },
  {
    key: 'EXPLORATION',
    label: 'Germany & Exchange',
    tagline: 'Berlin, Ulm, Stuttgart, Erasmus+ & Career Prep',
    bannerSubtitle: 'Prepare for GUC Berlin & Ulm winter workshops, full semesters abroad, patron exchanges, and EU mobility.',
    drinkName: 'Iced Matcha',
    topDownSrc: topDownIcedMatcha,
    origin: '80% 28%',
    row: 'top',
  },
  {
    key: 'RESEARCH',
    label: 'Research & Thesis',
    tagline: 'Germany Thesis, AI Labs, Fraunhofer & RISE',
    bannerSubtitle: 'Explore GUC research labs, bachelor thesis placements in Germany, Fraunhofer R&D, and undergraduate publishing.',
    drinkName: 'Iced Coffee',
    topDownSrc: topDownIcedCoffee,
    origin: '34% 72%',
    row: 'bottom',
  },
  {
    key: 'POSTGRADUATE',
    label: 'Postgraduate & Scholarships',
    tagline: 'DAAD, Erasmus Mundus, GUC MSc, EU Grants & MBA',
    bannerSubtitle: 'Plan toward German public Master’s, DAAD & Erasmus Mundus scholarships, GUC MSc/TA, and management degrees.',
    drinkName: 'Herbal Tea',
    topDownSrc: topDownTea,
    origin: '66% 72%',
    row: 'bottom',
  },
];

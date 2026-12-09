import topDownHotChocolate from '../../assets/guc-futures/topdown-hot-chocolate.png';
import topDownMatcha from '../../assets/guc-futures/topdown-matcha.png';
import topDownIcedMatcha from '../../assets/guc-futures/topdown-iced-matcha.png';
import topDownIcedCoffee from '../../assets/guc-futures/topdown-iced-coffee.png';
import topDownTea from '../../assets/guc-futures/topdown-tea.png';

export const PATHWAY_TABLE_CATEGORIES = [
  {
    key: 'CAREER',
    label: 'Careers',
    tagline: 'AI, Software, Security, UI/UX & Career Launch',
    bannerSubtitle: 'Explore specific tech and industry career tracks, check your skill readiness, and save multiple directions.',
    drinkName: 'Hot Chocolate',
    topDownSrc: topDownHotChocolate,
    origin: '20% 28%',
    row: 'top',
  },
  {
    key: 'ENTREPRENEURSHIP',
    label: 'Startup & Entrepreneurship',
    tagline: 'Ventures, Product Building & FinTech',
    bannerSubtitle: 'Build MVPs, join startup fairs and hackathons, and explore product and venture roles.',
    drinkName: 'Hot Matcha Latte',
    topDownSrc: topDownMatcha,
    origin: '50% 28%',
    row: 'top',
  },
  {
    key: 'EXPLORATION',
    label: 'Germany & Exchange',
    tagline: 'Berlin, Ulm Workshops & EU Mobility',
    bannerSubtitle: 'Prepare for GUC Germany winter workshops, semester abroad, and European career mobility.',
    drinkName: 'Iced Matcha',
    topDownSrc: topDownIcedMatcha,
    origin: '80% 28%',
    row: 'top',
  },
  {
    key: 'RESEARCH',
    label: 'Research & Thesis',
    tagline: 'Germany Thesis, AI Labs & Publishing',
    bannerSubtitle: 'Explore GUC research labs, bachelor thesis placements in Germany, and undergraduate publishing.',
    drinkName: 'Iced Coffee',
    topDownSrc: topDownIcedCoffee,
    origin: '34% 72%',
    row: 'bottom',
  },
  {
    key: 'POSTGRADUATE',
    label: 'Postgraduate & Scholarships',
    tagline: 'DAAD, German MSc, Erasmus & PhD',
    bannerSubtitle: 'Plan toward Master’s, PhD fellowships, DAAD scholarships, and Erasmus Mundus routes.',
    drinkName: 'Herbal Tea',
    topDownSrc: topDownTea,
    origin: '66% 72%',
    row: 'bottom',
  },
];

import { SectorId } from '../types/prospect';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_vtc_chauffeur_1797979084876.jpg';

export const SECTOR_IMAGES: Record<SectorId, string> = {
  hotels: '/src/assets/images/sector_hotels_concierge_1797979085551.jpg',
  conciergeries: '/src/assets/images/sector_hotels_concierge_1797979085551.jpg',
  entreprises: '/src/assets/images/sector_corporate_hq_1797979084938.jpg',
  evenementiel: '/src/assets/images/sector_events_gala_1797979085830.jpg',
  seminaires: '/src/assets/images/sector_events_gala_1797979085830.jpg',
  restaurants: '/src/assets/images/sector_dining_travel_1797979087384.jpg',
  agences_voyages: '/src/assets/images/sector_dining_travel_1797979087384.jpg',
  sante: '/src/assets/images/sector_corporate_hq_1797979084938.jpg',
};

export interface FeaturedSectorCard {
  sector: SectorId;
  title: string;
  subtitle: string;
  image: string;
}

export const FEATURED_SECTOR_CARDS: FeaturedSectorCard[] = [
  {
    sector: 'hotels',
    title: 'Hôtels & conciergeries',
    subtitle: 'Transferts gares et aéroports',
    image: '/src/assets/images/sector_hotels_concierge_1797979085551.jpg',
  },
  {
    sector: 'entreprises',
    title: 'Entreprises & sièges',
    subtitle: 'Direction et facturation mensuelle',
    image: '/src/assets/images/sector_corporate_hq_1797979084938.jpg',
  },
  {
    sector: 'evenementiel',
    title: 'Événements & séminaires',
    subtitle: 'Navettes et coordination congrès',
    image: '/src/assets/images/sector_events_gala_1797979085830.jpg',
  },
  {
    sector: 'restaurants',
    title: 'Restaurants & agences',
    subtitle: 'Retour convives et voyages VIP',
    image: '/src/assets/images/sector_dining_travel_1797979087384.jpg',
  },
];

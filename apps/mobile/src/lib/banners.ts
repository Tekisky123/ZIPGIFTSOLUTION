import type { ImageSourcePropType } from 'react-native';

export const GS_BRAND_LOGO = require('../../assets/gs-logo.png') as ImageSourcePropType;

export const HERO_BANNER_IMAGES = {
  megaSale: require('../../assets/banners/mega-sale-banner.jpg') as ImageSourcePropType,
  customHamper: require('../../assets/banners/custom-hamper-card.jpg') as ImageSourcePropType,
  partySetup: require('../../assets/banners/party-decor-setup.jpg') as ImageSourcePropType,
  surpriseGifts: require('../../assets/banners/surprise-gifts-slide.jpg') as ImageSourcePropType,
} as const;

export const DELIVERED_SAMPLE_IMAGES = {
  resinArt: require('../../assets/banners/resin-art-sample.jpg') as ImageSourcePropType,
  handmadeCard: require('../../assets/banners/handmade-card-sample.jpg') as ImageSourcePropType,
  customHamper: require('../../assets/banners/custom-hamper-card.jpg') as ImageSourcePropType,
  surpriseGifts: require('../../assets/banners/surprise-gifts-slide.jpg') as ImageSourcePropType,
  weddingHamper: require('../../assets/banners/wedding-culture-traditions.jpg') as ImageSourcePropType,
  partySetup: require('../../assets/banners/party-decor-setup.jpg') as ImageSourcePropType,
} as const;

export const DEPARTMENT_IMAGES: Record<string, ImageSourcePropType> = {
  'wedding-culture-traditions': require('../../assets/banners/wedding-culture-traditions.jpg') as ImageSourcePropType,
  'mr-doctor-gifting': require('../../assets/banners/mr-doctor-gifting.jpg') as ImageSourcePropType,
  'teddy-bears': require('../../assets/banners/teddy-bears.jpg') as ImageSourcePropType,
  watches: require('../../assets/banners/watches.jpg') as ImageSourcePropType,
  'crockery-kitchenware': require('../../assets/banners/crockery-kitchenware.jpg') as ImageSourcePropType,
  'decorative-items': require('../../assets/banners/decorative-items.jpg') as ImageSourcePropType,
  'artificial-plants-planters': require('../../assets/banners/artificial-plants-planters.jpg') as ImageSourcePropType,
  'home-decor': require('../../assets/banners/home-decor.jpg') as ImageSourcePropType,
  'stationery-school-supplies': require('../../assets/banners/stationery-school-supplies.jpg') as ImageSourcePropType,
};
